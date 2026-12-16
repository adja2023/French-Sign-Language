/* ============================================================
   perso.js — reconnaissance PERSONNELLE par DTW (Dynamic Time Warping)
   ------------------------------------------------------------
   Compare le mouvement récent de la main (séquence de features MediaPipe)
   aux prises que VOUS avez enregistrées sur la page Collecte (déchiffrées
   localement). C'est du « few-shot template matching » : pas d'entraînement
   lourd, mais il ne reconnaît que les signes enregistrés, par le même signeur
   et dans des conditions proches. Il faut ≥ 3 prises par signe.
   ============================================================ */
(function (g) {
  'use strict';
  var N = 24, BANDE = 6, MIN_PRISES = 3, FENETRES = [1200, 2000, 3000];
  var reglages = { sensibilite: 1.5, moteur: 'dtw', seuilReseau: 0.80 };   /* moteur : 'dtw' (par défaut) ou 'reseau' (le réseau entraîné décide) */
  var nnModele = null;   /* seuil = distance interne max des prises × sensibilité */
  var toutes = [];   /* toutes les prises (séquences ré-échantillonnées) : sert à l'évaluation */
  var modeles = {}, actifs = [], pret = false, buffer = [], dernier = { t: 0, res: null };

  function resample(seq, n) {
    if (seq.length === 1) { return Array.apply(null, Array(n)).map(function () { return seq[0]; }); }
    var out = [];
    for (var i = 0; i < n; i++) {
      var x = i * (seq.length - 1) / (n - 1), a = Math.floor(x), b = Math.min(seq.length - 1, a + 1), w = x - a;
      out.push(seq[a].map(function (v, k) { return v * (1 - w) + seq[b][k] * w; }));
    }
    return out;
  }
  function dist(a, b) { var s = 0; for (var i = 0; i < a.length; i++) { var d = a[i] - b[i]; s += d * d; } return Math.sqrt(s); }
  function dtw(A, B) {
    var n = A.length, m = B.length, INF = 1e9, D = [], i, j;
    for (i = 0; i <= n; i++) { D.push(new Array(m + 1).fill(INF)); }
    D[0][0] = 0;
    for (i = 1; i <= n; i++) {
      for (j = Math.max(1, i - BANDE); j <= Math.min(m, i + BANDE); j++) {
        D[i][j] = dist(A[i - 1], B[j - 1]) + Math.min(D[i - 1][j], D[i][j - 1], D[i - 1][j - 1]);
      }
    }
    return D[n][m] / (n + m);
  }

  /* Garde seulement la partie où la main bouge (retire le début/la fin immobiles de la prise). */
  function rogner(seq) {
    if (seq.length < 10) { return seq; }
    var mv = [0], i;
    for (i = 1; i < seq.length; i++) { mv.push(dist(seq[i], seq[i - 1])); }
    var sm = mv.map(function (v, k) { return (mv[Math.max(0, k - 1)] + v + mv[Math.min(mv.length - 1, k + 1)]) / 3; });
    var mx = Math.max.apply(null, sm); if (mx <= 0) { return seq; }
    var th = 0.25 * mx, a = 0, b = seq.length - 1;
    while (a < b && sm[a] < th) { a++; }
    while (b > a && sm[b] < th) { b--; }
    a = Math.max(0, a - 2); b = Math.min(seq.length - 1, b + 2);
    return (b - a + 1 >= 8) ? seq.slice(a, b + 1) : seq;
  }

  /* Prises « intégrées » : fichier data/prises-integrees.json (même format que l'export en clair de Collecte). */
  var nbIntegrees = 0;
  async function prisesIntegrees() {
    try {
      var r = await fetch('data/prises-integrees.json', { cache: 'no-store' });
      if (!r.ok) { return []; }
      var j = await r.json();
      return (j.prises || []).map(function (p) { return { signeId: p.signe, mot: p.mot, donnees: { aspect: p.aspect, trames: p.trames, signeur: p.signeur } }; });
    } catch (e) { return []; }
  }

  async function charger() {
    pret = false; modeles = {}; actifs = []; toutes = [];
    var S = g.LSFSecure, A = g.LSF_ALPHABET;
    if (!A) { return; }
    var locales = (S && S.disponible()) ? await S.lirePrises() : [], integrees = await prisesIntegrees();
    nbIntegrees = integrees.length;
    var prises = locales.concat(integrees), par = {};
    prises.forEach(function (p) {
      var d = p.donnees;
      var seq = d.trames.map(function (t) {
        var main = []; for (var i = 0; i < 21; i++) { main.push({ x: t.p[i * 3], y: t.p[i * 3 + 1], z: t.p[i * 3 + 2] }); }
        return A.features(main, d.aspect, false);
      });
      if (seq.length < 8) { return; }
      var rs = resample(seq, N);
      toutes.push({ signeId: p.signeId, mot: p.mot, signeur: d.signeur || 'signeur-1', seq: rs });
      (par[p.signeId] = par[p.signeId] || { mot: p.mot, seqs: [] }).seqs.push(rs);
    });
    Object.keys(par).forEach(function (id) {
      var m = par[id]; if (m.seqs.length < MIN_PRISES) { return; }
      var intra = m.seqs.map(function (s, i) {          // distance MOYENNE de chaque prise aux autres prises du même signe (robuste aux doublons)
        var somme = 0, n = 0; m.seqs.forEach(function (u, j) { if (i !== j) { somme += dtw(s, u); n++; } }); return somme / n;
      });
      m.base = Math.max.apply(null, intra); modeles[id] = m; actifs.push(id);
    });
    pret = actifs.length > 0;
  }

  function pousser(features, t) {
    if (buffer.length && t - buffer[buffer.length - 1].t > 700) { buffer = []; }   // la main a disparu
    buffer.push({ t: t, f: features });
    while (buffer.length && t - buffer[0].t > 3200) { buffer.shift(); }
  }


  /* Réseau de neurones : charge le modèle enregistré par la page Apprentissage (localStorage). */
  function chargerReseau() {
    nnModele = null;
    try { var t = localStorage.getItem('lsf_nn_model'); if (t && g.LSFNN) { nnModele = g.LSFNN.deserialiser(t); } } catch (e) { nnModele = null; }
    return !!nnModele;
  }
  /* Décision par le réseau : meilleure fenêtre temporelle, probabilité >= seuil et marge sur le 2e. */
  function decisionReseau() {
    if (!nnModele || buffer.length < 8) { return null; }
    var t = buffer[buffer.length - 1].t, meilleur = null;
    FENETRES.forEach(function (w) {
      var fen = buffer.filter(function (b) { return t - b.t <= w; }).map(function (b) { return b.f; });
      if (fen.length < 8) { return; }
      var R = resample(fen, N), pr = g.LSFNN.predire(nnModele, g.LSFNN.aplatir(R)), o = Array.prototype.map.call(pr.probs, function (p, i) { return [p, i]; }).sort(function (a, b) { return b[0] - a[0]; });
      var c = { p: o[0][0], i: o[0][1], p2: o.length > 1 ? o[1][0] : 0, live: R };
      if (!meilleur || c.p > meilleur.p) { meilleur = c; }
    });
    if (!meilleur) { return null; }
    var id = nnModele.labels[meilleur.i], mot = (nnModele.mots && nnModele.mots[id]) || id;
    g.LSFPerso.dbgReseau = { mot: mot, p: meilleur.p, p2: meilleur.p2 };
    if (meilleur.p >= reglages.seuilReseau && meilleur.p - meilleur.p2 >= 0.15) {
      return { signeId: id, mot: mot, dist: 1 - meilleur.p, seuil: 1 - reglages.seuilReseau, confiance: Math.max(60, Math.min(95, Math.round(meilleur.p * 100))), moteur: 'reseau' };
    }
    return null;
  }

  function comparer() {
    if ((!pret && !(reglages.moteur === 'reseau' && nnModele)) || buffer.length < 8) { return null; }
    var t = buffer[buffer.length - 1].t;
    if (t - dernier.t < 120) { return dernier.res; }          // économise le CPU
    var best = {}, meil = {}, i;
    FENETRES.forEach(function (w) {
      var fen = buffer.filter(function (b) { return t - b.t <= w; }).map(function (b) { return b.f; });
      if (fen.length < 8) { return; }
      var R = resample(fen, N);
      actifs.forEach(function (id) {
        modeles[id].seqs.forEach(function (s) { var d = dtw(R, s); if (best[id] === undefined || d < best[id]) { best[id] = d; meil[id] = { live: R, modele: s }; } });
      });
    });
    g.LSFPerso.dbg = { best: best, seuils: actifs.reduce(function (o, id) { o[id] = modeles[id].base * reglages.sensibilite; return o; }, {}), tampon: buffer.length };
    var ids = Object.keys(best).sort(function (a, b) { return best[a] - best[b]; }), res = null;
    g.LSFPerso.expl = ids.length ? { classement: ids.slice(0, 3).map(function (id) { return { id: id, mot: modeles[id].mot, dist: best[id], seuil: modeles[id].base * reglages.sensibilite }; }), live: meil[ids[0]].live, modele: meil[ids[0]].modele } : null;
    if (reglages.moteur === 'reseau') {
      if (!nnModele) { chargerReseau(); }
      var rn = decisionReseau();
      if (!rn && dernier.res && dernier.res.moteur === 'reseau' && t - dernier.tMatch < 800) { rn = dernier.res; }
      dernier = { t: t, res: rn, tMatch: (rn && dernier.res !== rn) ? t : (dernier.tMatch || t) };
      return rn;
    }
    if (ids.length) {
      var id = ids[0], d1 = best[id], d2 = ids.length > 1 ? best[ids[1]] : Infinity, seuil = modeles[id].base * reglages.sensibilite;
      if (d1 <= seuil && d2 >= d1 * 1.15) {
        res = { signeId: id, mot: modeles[id].mot, dist: d1, seuil: seuil, confiance: Math.max(60, Math.min(95, Math.round(60 + 35 * (1 - d1 / seuil)))) };
      }
    }
    if (!res && dernier.res && t - dernier.tMatch < 800) { res = dernier.res; }      // maintien 0,8 s : évite le scintillement
    dernier = { t: t, res: res, tMatch: (res && dernier.res !== res) ? t : (dernier.tMatch || t) };
    return res;
  }

  /* Assistant qualité (Collecte) : compare une nouvelle prise aux prises DÉJÀ enregistrées du même signe. */
  function qualite(donnees, signeId) {
    var A = g.LSF_ALPHABET, seq = donnees.trames.map(function (t) { var main = []; for (var i = 0; i < 21; i++) { main.push({ x: t.p[i * 3], y: t.p[i * 3 + 1], z: t.p[i * 3 + 2] }); } return A.features(main, donnees.aspect, false); });
    var rs = resample(seq, N), memes = toutes.filter(function (t) { return t.signeId === signeId; });
    var r = { precedentes: memes.length, distance: null, reference: null, inhabituelle: false };
    if (memes.length >= 1) { r.distance = memes.reduce(function (s, t) { return s + dtw(rs, t.seq); }, 0) / memes.length; }
    if (memes.length >= 3) {
      var tot = 0, n = 0; memes.forEach(function (a, i) { memes.forEach(function (b, j) { if (i < j) { tot += dtw(a.seq, b.seq); n++; } }); });
      r.reference = tot / n; r.inhabituelle = r.distance > 2 * r.reference;
    }
    return r;
  }
  /* Courbe d'apprentissage : précision (prise par prise) selon le nombre de prises de référence par signe (k). */
  function courbe() {
    var T = toutes, n = T.length; if (n < 4) { return null; }
    var D = []; for (var i = 0; i < n; i++) { D.push(new Array(n).fill(Infinity)); }
    for (i = 0; i < n; i++) { for (var j = i + 1; j < n; j++) { D[i][j] = D[j][i] = dtw(T[i].seq, T[j].seq); } }
    var parSigne = {}; T.forEach(function (t, i) { (parSigne[t.signeId] = parSigne[t.signeId] || []).push(i); });
    var maxN = Math.max.apply(null, Object.keys(parSigne).map(function (s) { return parSigne[s].length; })), pts = [];
    for (var k = 1; k < maxN; k++) {
      var ok = 0, tot = 0;
      T.forEach(function (t, i) {
        if (parSigne[t.signeId].length < 2) { return; }
        var best = null, bestD = Infinity;
        Object.keys(parSigne).forEach(function (s) {
          var refs = parSigne[s].filter(function (x) { return x !== i; }).slice(0, k); if (!refs.length) { return; }
          var d = Math.min.apply(null, refs.map(function (x) { return D[i][x]; })); if (d < bestD) { bestD = d; best = s; }
        });
        tot++; if (best === t.signeId) { ok++; }
      });
      pts.push({ k: k, exactitude: tot ? ok / tot : null, n: tot });
    }
    return pts;
  }

  /* Évaluation hors ligne : « leave-one-take-out » et, s'il y a ≥ 2 signeurs, « leave-one-signer-out ». */
  function evaluer() {
    var T = toutes, i;
    if (T.length < 2) { return null; }
    var parSigne = {}; T.forEach(function (t) { parSigne[t.signeId] = (parSigne[t.signeId] || 0) + 1; });
    function passe(parSigneur) {
      var labels = Object.keys(parSigne).sort(), conf = {}, ok = 0, tot = 0;
      labels.forEach(function (l) { conf[l] = {}; labels.forEach(function (m) { conf[l][m] = 0; }); });
      for (i = 0; i < T.length; i++) {
        var t = T[i], best = {};
        T.forEach(function (u, j) {
          if (j === i || (parSigneur && u.signeur === t.signeur)) { return; }
          var d = dtw(t.seq, u.seq); if (best[u.signeId] === undefined || d < best[u.signeId]) { best[u.signeId] = d; }
        });
        var ids = Object.keys(best); if (best[t.signeId] === undefined) { continue; }   /* pas d'autre prise de ce signe à comparer */
        ids.sort(function (a, b) { return best[a] - best[b]; });
        conf[t.signeId][ids[0]]++; tot++; if (ids[0] === t.signeId) { ok++; }
      }
      return { labels: labels, matrice: conf, evaluees: tot, justes: ok, exactitude: tot ? ok / tot : null };
    }
    var signeurs = {}; T.forEach(function (t) { signeurs[t.signeur] = 1; });
    var motDe = {}; T.forEach(function (t) { motDe[t.signeId] = t.mot; });
    return { prises: T.length, signes: parSigne, mots: motDe, signeurs: Object.keys(signeurs), priseParPrise: passe(false), parSigneur: Object.keys(signeurs).length >= 2 ? passe(true) : null };
  }

  document.addEventListener('DOMContentLoaded', function () { charger().catch(function () { /* stockage indisponible */ }); });
  g.LSFPerso = { dtw: dtw, resample: resample, prises: function () { return toutes; }, qualite: qualite, courbe: courbe, evaluer: evaluer, reglages: reglages, charger: charger, pousser: pousser, comparer: comparer, prete: function () { return pret || (reglages.moteur === 'reseau' && !!nnModele); },
    chargerReseau: chargerReseau, reseauPret: function () { return !!nnModele; },
    integrees: function () { return nbIntegrees; }, signesActifs: function () { return actifs.map(function (id) { return modeles[id].mot; }); }, minPrises: MIN_PRISES };
})(window);
