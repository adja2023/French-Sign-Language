/* Page Apprentissage : (1) réseau de neurones entraîné dans le navigateur, (2) apprentissage fédéré SIMULÉ
   avec accord de clés ECDH (masquage des mises à jour) et signatures ECDSA. Tout reste sur l'appareil. */
(function () {
  'use strict';
  var NN = window.LSFNN, P = window.LSFPerso, S = window.crypto && window.crypto.subtle;
  var $ = function (id) { return document.getElementById(id); };
  var unique = function (a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); };
  var model = null;

  function tracer(canvas, series, opts) {
    var c = canvas.getContext('2d'), W = canvas.width, H = canvas.height, pad = 30; c.clearRect(0, 0, W, H);
    c.strokeStyle = '#D6E2FA'; c.fillStyle = '#4A5578'; c.font = '11px sans-serif'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(pad, 8); c.lineTo(pad, H - pad); c.lineTo(W - 8, H - pad); c.stroke();
    var ymax = opts.ymax, n = Math.max.apply(null, series.map(function (s) { return s.pts.length; }));
    c.fillText(String(ymax), 2, 14); c.fillText('0', 12, H - pad + 4); c.fillText(opts.xlabel || '', W / 2 - 20, H - 8);
    series.forEach(function (s, si) {
      c.strokeStyle = s.couleur; c.lineWidth = s.fin ? 1 : 2; c.setLineDash(s.fin ? [5, 4] : []); c.beginPath();
      s.pts.forEach(function (v, i) { var x = pad + (n <= 1 ? 0 : i * (W - pad - 12) / (n - 1)), y = H - pad - Math.min(v, ymax) / ymax * (H - pad - 14); if (i === 0) { c.moveTo(x, y); } else { c.lineTo(x, y); } });
      if (s.pts.length === 1) { c.lineTo(W - 12, H - pad - Math.min(s.pts[0], ymax) / ymax * (H - pad - 14)); }
      c.stroke(); c.setLineDash([]); c.fillStyle = s.couleur; c.fillText(s.nom, pad + 8 + si * 130, 12);
    });
  }

  async function charger() { await P.charger(); return P.prises(); }
  function decouper(prises) {
    var sg = unique(prises.map(function (p) { return p.signeur; })).sort();
    if (sg.length >= 2) { var test = sg[sg.length - 1]; return { train: prises.filter(function (p) { return p.signeur !== test; }), test: prises.filter(function (p) { return p.signeur === test; }), mode: 'par signeur (test sur « ' + test + ' », jamais vu à l\u2019entraînement)' }; }
    var vus = {}, train = [], testS = []; prises.forEach(function (p) { vus[p.signeId] = (vus[p.signeId] || 0) + 1; });
    var compte = {}; prises.forEach(function (p) { compte[p.signeId] = (compte[p.signeId] || 0) + 1; var seuil = Math.ceil(vus[p.signeId] * 0.75); (compte[p.signeId] > seuil ? testS : train).push(p); });
    return { train: train, test: testS, mode: 'prise par prise (les 25 % dernières prises de chaque signe servent de test)' };
  }

  /* ---------- 0. Enregistrer un mot directement ici ---------- */
  var DUREE = 3000, MIN_TRAMES = 15, flux = null, landmarker = null, dernierId = null, dernierSigne = null, enPrise = false;
  var video = $('nw-video'), cnv = $('nw-canvas'), statut = $('nw-statut'), cMot = $('nw-mot'), cSig = $('nw-signeur'), bPrise = $('nw-prise'), bAnn = $('nw-annuler'), cConsent = $('nw-consent');
  var norm = function (s) { return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim(); };
  var attendre = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  (function () { var dl = $('nw-liste'); ((window.LSF_LEXIQUE && window.LSF_LEXIQUE.entrees) || []).forEach(function (e) { var o = document.createElement('option'); o.value = e.mot; dl.appendChild(o); }); })();
  function arreterCamera() { if (flux) { flux.getTracks().forEach(function (t) { t.stop(); }); flux = null; } video.srcObject = null; video.hidden = true; }
  async function assurerCamera() {
    if (flux && landmarker) { return true; }
    if (!window.LSFSecure.disponible()) { statut.textContent = 'Chiffrement et caméra exigent http://localhost (pas file://).'; return false; }
    try {
      if (!flux) { flux = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 }, audio: false }); video.srcObject = flux; video.hidden = false; await video.play(); }
      if (!landmarker) { landmarker = await window.LSFHands.chargerLandmarker(function (m) { statut.textContent = m; }); }
      statut.textContent = 'Caméra active : placez votre main dans le cadre.'; return true;
    } catch (e) { arreterCamera(); statut.textContent = 'Caméra ou suivi des mains indisponible : ' + (e && e.name === 'NotAllowedError' ? 'accès refusé.' : (e && e.message || e)); return false; }
  }
  function motChoisi() {
    var libre = cMot.value.trim(); if (!libre) { return { erreur: 'Écrivez d\u2019abord le mot à apprendre.' }; }
    var e = ((window.LSF_LEXIQUE && window.LSF_LEXIQUE.entrees) || []).find(function (x) { return norm(x.mot) === norm(libre); });
    if (e) { return { id: e.id, mot: e.mot }; }
    var id = 'perso-' + norm(libre).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!/^[\p{L}0-9' -]{2,40}$/u.test(libre) || id === 'perso-') { return { erreur: 'Nom invalide (2 à 40 caractères : lettres, chiffres, espace, tiret, apostrophe).' }; }
    return { id: id, mot: libre, nouveau: true };
  }
  function enregistrer() {
    var A = window.LSF_ALPHABET, t0 = performance.now(), trames = [], total = 0, aspect = video.videoWidth / video.videoHeight;
    return new Promise(function (fin) {
      (function boucle() {
        var t = performance.now() - t0;
        if (t >= DUREE) { fin({ aspect: aspect, duree: DUREE, total: total, trames: trames, signeur: (cSig.value.trim() || 'signeur-1').slice(0, 30) }); return; }
        if (video.readyState >= 2) {
          total++; var res = landmarker.detectForVideo(video, performance.now()), mains = res && res.landmarks ? res.landmarks : [], main = mains.length ? A.mainSigneuse(mains) : null;
          window.LSFHands.dessiner(cnv, video, main);
          if (main) { var p = []; for (var i = 0; i < 21; i++) { p.push(+main[i].x.toFixed(4), +main[i].y.toFixed(4), +main[i].z.toFixed(4)); } trames.push({ t: Math.round(t), p: p }); }
        }
        requestAnimationFrame(boucle);
      })();
    });
  }
  async function rafraichirMots() {
    var ul = $('nw-mots'); ul.textContent = ''; if (!window.LSFSecure.disponible()) { return; }
    var liste = await window.LSFSecure.listerPrises(), c = {}, m = {};
    liste.forEach(function (p) { c[p.signeId] = (c[p.signeId] || 0) + 1; m[p.signeId] = p.mot; });
    var ids = Object.keys(c).sort(); if (!ids.length) { var li0 = document.createElement('li'); li0.className = 'muted'; li0.textContent = 'Aucun pour l\u2019instant.'; ul.appendChild(li0); return; }
    ids.forEach(function (id) { var li = document.createElement('li'); li.textContent = m[id] + ' : ' + c[id] + ' prise(s)' + (c[id] < 3 ? ' (il en faut au moins 3 ; 5 conseillées)' : ' (prêt)'); ul.appendChild(li); });
  }
  async function unePrise() {
    if (enPrise || !cConsent.checked) { return; }
    var choix = motChoisi(); if (choix.erreur) { statut.textContent = choix.erreur; window.LSF_UI.toast(choix.erreur); return; }
    enPrise = true; bPrise.disabled = true;
    if (!(await assurerCamera())) { enPrise = false; bPrise.disabled = !cConsent.checked; return; }
    var compte = $('nw-compte');
    if (window.LSF_UI.mouvementReduit()) { compte.textContent = 'Go'; } else { for (var k = 3; k >= 1; k--) { compte.textContent = String(k); await attendre(700); } compte.textContent = 'Go'; }
    var prise = await enregistrer(); compte.textContent = '';
    if (prise.trames.length < MIN_TRAMES) { statut.textContent = 'Main détectée sur seulement ' + prise.trames.length + ' images : prise non enregistrée. Montrez bien votre main et recommencez.'; }
    else {
      dernierId = await window.LSFSecure.ajouterPrise({ signeId: choix.id, mot: choix.mot }, prise); dernierSigne = choix.id; bAnn.disabled = false;
      var couv = prise.total ? Math.round(100 * prise.trames.length / prise.total) : null;
      statut.textContent = 'Prise enregistrée pour « ' + choix.mot + ' »' + (choix.nouveau ? ' (nouveau mot)' : '') + ' : ' + prise.trames.length + ' images' + (couv !== null ? ', main visible ' + couv + ' %' : '') + '.';
      await rafraichirMots();
    }
    enPrise = false; bPrise.disabled = !cConsent.checked;
  }
  cConsent.addEventListener('change', function () {
    [cMot, cSig].forEach(function (e) { e.disabled = !cConsent.checked; }); bPrise.disabled = !cConsent.checked;
    if (!cConsent.checked) { arreterCamera(); statut.textContent = 'Consentement retiré : caméra éteinte.'; } else { statut.textContent = 'Écrivez un mot puis enregistrez une prise.'; }
  });
  bPrise.addEventListener('click', unePrise);
  bAnn.addEventListener('click', async function () { if (!dernierId) { return; } await window.LSFSecure.supprimerPrise(dernierId); dernierId = null; bAnn.disabled = true; statut.textContent = 'Dernière prise annulée.'; await rafraichirMots(); });
  window.addEventListener('pagehide', arreterCamera);
  rafraichirMots();

  /* ---------- 1. Réseau de neurones ---------- */
  async function entrainerNN() {
    var etat = $('nn-etat'), sortie = $('nn-resultat'), btn = $('nn-btn'); sortie.textContent = ''; btn.disabled = true; $('nn-utiliser').disabled = true;
    try {
      var prises = await charger();
      if (prises.length < 8) { etat.textContent = 'Pas assez de prises (≥ 8, plusieurs signes) : enregistrez-en dans Collecte.'; btn.disabled = false; return; }
      var sp = decouper(prises), labels = unique(sp.train.map(function (p) { return p.signeId; })).sort();
      if (labels.length < 2) { etat.textContent = 'Il faut au moins 2 signes différents.'; btn.disabled = false; return; }
      var test = sp.test.filter(function (p) { return labels.indexOf(p.signeId) > -1; });
      var d = NN.donnees(sp.train, labels, 25, 3), dv = NN.donnees(test, labels, 0, 1);
      model = NN.creer(NN.T * 60, 48, labels.length, 1); NN.normaliser(model, d.X); model.labels = labels;
      var mots = {}; prises.forEach(function (p) { mots[p.signeId] = p.mot; }); model.mots = mots;
      var perte = [], accV = [], E = 40;
      etat.textContent = d.X.length + ' échantillons d\u2019entraînement (dont ' + (d.X.length - sp.train.length) + ' augmentés), ' + labels.length + ' signes. Évaluation : ' + sp.mode + '.';
      await NN.entrainer(model, d.X, d.y, { epochs: E }, async function (e) {
        perte.push(e.perte); accV.push(dv.X.length ? NN.precision(model, dv.X, dv.y) : 0);
        tracer($('nn-canvas'), [{ nom: 'perte', couleur: '#5B3FD9', pts: perte }, { nom: 'précision test', couleur: '#0B6B3A', pts: accV }], { ymax: 1.5, xlabel: 'époque (' + e.epoch + '/' + E + ')' });
        $('nn-etat').dataset.ep = e.epoch; await new Promise(function (r) { setTimeout(r, 0); });
      });
      var accNN = dv.X.length ? NN.precision(model, dv.X, dv.y) : null, ok = 0;
      test.forEach(function (t) { var best = null, bd = Infinity; sp.train.forEach(function (u) { var x = P.dtw(t.seq, u.seq); if (x < bd) { bd = x; best = u.signeId; } }); if (best === t.signeId) { ok++; } });
      var accD = test.length ? ok / test.length : null, f = function (x) { return x === null ? '—' : Math.round(x * 100) + ' %'; };
      sortie.textContent = 'Test (' + test.length + ' prises non vues) — réseau de neurones : ' + f(accNN) + ' · matching DTW : ' + f(accD) + '. Hasard : ' + Math.round(100 / labels.length) + ' %.';
      $('nn-utiliser').disabled = false; etat.textContent += ' Terminé.';
    } catch (e) { etat.textContent = 'Erreur : ' + (e && e.message || e); }
    btn.disabled = false;
  }
  $('nn-btn').addEventListener('click', entrainerNN);
  $('nn-utiliser').addEventListener('click', function () {
    try { localStorage.setItem('lsf_nn_model', NN.serialiser(model)); window.LSF_UI.toast('Réseau enregistré : il donne un second avis dans « Pourquoi ce mot ? »'); }
    catch (e) { window.LSF_UI.toast('Enregistrement impossible (stockage plein ou indisponible)'); }
  });

  /* ---------- 2. Apprentissage fédéré simulé (ECC) ---------- */
  var enc = function (s) { return new TextEncoder().encode(s); };
  async function federe() {
    var etat = $('fl-etat'), log = $('fl-log'), btn = $('fl-btn'); log.textContent = ''; btn.disabled = true;
    var ecrire = function (t) { log.textContent += t + '\n'; };
    try {
      if (!S) { etat.textContent = 'WebCrypto indisponible : ouvrez le site via http://localhost.'; btn.disabled = false; return; }
      var prises = await charger(), sg = unique(prises.map(function (p) { return p.signeur; })).sort().slice(0, 4);
      if (sg.length < 2) { etat.textContent = 'Il faut au moins 2 signeurs (pseudos différents dans Collecte) : ce sont les « participants » simulés.'; btn.disabled = false; return; }
      var labels = unique(prises.map(function (p) { return p.signeId; })).sort(), trainP = {}, test = [];
      sg.forEach(function (s) { var mes = prises.filter(function (p) { return p.signeur === s; }); trainP[s] = []; mes.forEach(function (p, i) { (i % 4 === 3 ? test : trainP[s]).push(p); }); });
      var K = sg.length, Rn = 6, Eloc = 3, dT = NN.donnees(test, labels, 0, 1);
      var tous = []; sg.forEach(function (s) { tous = tous.concat(trainP[s]); });
      var glob = NN.creer(NN.T * 60, 32, labels.length, 1), dAll = NN.donnees(tous, labels, 10, 5);
      NN.normaliser(glob, dAll.X); glob.labels = labels;     // simplification de simulation : normalisation calculée sur l'union
      var loc = sg.map(function (s, i) { return NN.donnees(trainP[s], labels, 10, 11 + i); });
      var ecdh = [], ecdsa = [];
      for (var i = 0; i < K; i++) { ecdh.push(await S.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits'])); ecdsa.push(await S.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify'])); }
      ecrire('Participants simulés : ' + sg.join(', ') + ' (' + K + ' paires de clés ECDH P-256 + ECDSA P-256 générées). Test global : ' + test.length + ' prises non utilisées à l\u2019entraînement.');
      async function seed(p, q, ronde) { var bits = await S.deriveBits({ name: 'ECDH', public: ecdh[q].publicKey }, ecdh[p].privateKey, 256); return (new DataView(bits).getUint32(0) ^ Math.imul(ronde + 1, 2654435761)) >>> 0; }
      var s01 = await seed(0, 1, 0), s10 = await seed(1, 0, 0); ecrire('Secret partagé ECDH 0↔1 identique des deux côtés : ' + (s01 === s10 ? 'oui' : 'NON') + '.');
      var accRondes = [NN.precision(glob, dT.X, dT.y)], P0 = NN.plat(glob).length;
      for (var ronde = 0; ronde < Rn; ronde++) {
        var base = NN.plat(glob), masques = [], deltas = [], sigs = [], vrais = [];
        for (var p = 0; p < K; p++) {
          var l = NN.copie(glob); await NN.entrainer(l, loc[p].X, loc[p].y, { epochs: Eloc, lr: 0.002, seed: ronde * 10 + p });
          var d = NN.plat(l); for (var a = 0; a < P0; a++) { d[a] -= base[a]; } deltas.push(d.slice());
          for (var q = 0; q < K; q++) { if (q === p) { continue; } var r = NN.rng(await seed(Math.min(p, q), Math.max(p, q), ronde)); for (a = 0; a < P0; a++) { d[a] += (p < q ? 1 : -1) * NN.gauss(r); } }
          masques.push(d); sigs.push(await S.sign({ name: 'ECDSA', hash: 'SHA-256' }, ecdsa[p].privateKey, d.buffer));
        }
        var verifs = 0; for (p = 0; p < K; p++) { if (await S.verify({ name: 'ECDSA', hash: 'SHA-256' }, ecdsa[p].publicKey, sigs[p], masques[p].buffer)) { verifs++; } }
        var somme = new Float64Array(P0), vraie = new Float64Array(P0);
        for (p = 0; p < K; p++) { for (a = 0; a < P0; a++) { somme[a] += masques[p][a] / K; vraie[a] += deltas[p][a] / K; } }
        var res = 0; for (a = 0; a < P0; a++) { res = Math.max(res, Math.abs(somme[a] - vraie[a])); }
        var m0 = masques[0], d0 = deltas[0], mm = 0, md = 0, mmd = 0, vm = 0, vd = 0;
        for (a = 0; a < P0; a++) { mm += m0[a]; md += d0[a]; } mm /= P0; md /= P0;
        for (a = 0; a < P0; a++) { mmd += (m0[a] - mm) * (d0[a] - md); vm += (m0[a] - mm) * (m0[a] - mm); vd += (d0[a] - md) * (d0[a] - md); }
        var corr = mmd / (Math.sqrt(vm * vd) + 1e-12), nv = new Float64Array(P0); for (a = 0; a < P0; a++) { nv[a] = base[a] + somme[a]; }
        NN.depuisPlat(glob, nv); accRondes.push(NN.precision(glob, dT.X, dT.y));
        ecrire('Ronde ' + (ronde + 1) + ' : signatures valides ' + verifs + '/' + K + ' · résidu de masquage ' + res.toExponential(1) + ' · corrélation (mise à jour masquée vs réelle) ' + corr.toFixed(3) + ' · précision globale ' + Math.round(100 * accRondes[ronde + 1]) + ' %');
        tracer($('fl-canvas'), [{ nom: 'fédéré', couleur: '#5B3FD9', pts: accRondes }], { ymax: 1, xlabel: 'ronde' });
        etat.textContent = 'Ronde ' + (ronde + 1) + '/' + Rn; await new Promise(function (r) { setTimeout(r, 0); });
      }
      var cen = NN.creer(NN.T * 60, 32, labels.length, 1); NN.normaliser(cen, dAll.X); await NN.entrainer(cen, dAll.X, dAll.y, { epochs: Rn * Eloc, lr: 0.002, seed: 99 });
      var accC = NN.precision(cen, dT.X, dT.y);
      tracer($('fl-canvas'), [{ nom: 'fédéré', couleur: '#5B3FD9', pts: accRondes }, { nom: 'centralisé', couleur: '#0B6B3A', pts: accRondes.map(function () { return accC; }), fin: true }], { ymax: 1, xlabel: 'ronde' });
      ecrire('Centralisé (toutes les données réunies, même nombre d\u2019époques) : ' + Math.round(100 * accC) + ' %. Fédéré après ' + Rn + ' rondes : ' + Math.round(100 * accRondes[Rn]) + ' %. Hasard : ' + Math.round(100 / labels.length) + ' %.');
      etat.textContent = 'Terminé (simulation sur un seul ordinateur).';
    } catch (e) { etat.textContent = 'Erreur : ' + (e && e.message || e); }
    btn.disabled = false;
  }
  $('fl-btn').addEventListener('click', federe);
})();
