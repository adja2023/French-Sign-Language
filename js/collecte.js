/* ============================================================
   collecte.js — consentement, flux d'enregistrement en 3 étapes,
   progression par signe (n / 30) et suppression des données.
   Aucune donnée ne quitte l'appareil : tout vit en mémoire.
   ============================================================ */
(function () {
  'use strict';

  var vocabulaire = [];
  var progression = {};
  var consentement = false;
  var nouvellesPrises = 0;
  var enPrise = false;
  var cible = 30;

  var cocheConsent = document.getElementById('consent-coche');
  var selectSigne = document.getElementById('select-signe');
  var btnPrise = document.getElementById('btn-prise');
  var compteARebours = document.getElementById('compte-a-rebours');
  var annoncePrise = document.getElementById('annonce-prise');
  var nbNouvelles = document.getElementById('nb-nouvelles-prises');
  var btnEnvoyer = document.getElementById('btn-envoyer');
  var btnExportClair = document.getElementById('btn-export-clair');
  var btnSupprimer = document.getElementById('bouton-supprimer');
  var listeProgression = document.getElementById('liste-progression');
  var flux = [
    document.getElementById('flow-1'),
    document.getElementById('flow-2'),
    document.getElementById('flow-3')
  ];

  function attendre(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  /* ---------- Progression ---------- */
  function rendreProgression() {
    listeProgression.innerHTML = '';
    vocabulaire.forEach(function (v) {
      var n = progression[v.id] || 0;
      var row = document.createElement('div');
      row.className = 'progress-row' + (n >= cible ? ' is-complete' : '');
      row.dataset.id = v.id;

      var nom = document.createElement('span');
      nom.className = 'name';
      nom.textContent = v.mot;
      row.appendChild(nom);

      var barre = document.createElement('div');
      barre.className = 'progress';
      barre.setAttribute('role', 'progressbar');
      barre.setAttribute('aria-label', 'Progression de collecte pour ' + v.mot);
      barre.setAttribute('aria-valuemin', '0');
      barre.setAttribute('aria-valuemax', String(cible));
      barre.setAttribute('aria-valuenow', String(n));
      var fill = document.createElement('div');
      fill.className = 'progress__fill' + (n >= cible ? ' progress__fill--ok' : '');
      fill.style.width = (n / cible * 100) + '%';
      barre.appendChild(fill);
      row.appendChild(barre);

      var count = document.createElement('span');
      count.className = 'count';
      count.textContent = n + ' / ' + cible;
      row.appendChild(count);

      listeProgression.appendChild(row);
    });
  }

  function majProgression(signeId, n) {
    var row = listeProgression.querySelector('[data-id="' + signeId + '"]');
    if (!row) { return; }
    var barre = row.querySelector('.progress');
    var fill = row.querySelector('.progress__fill');
    var count = row.querySelector('.count');
    barre.setAttribute('aria-valuenow', String(n));
    fill.style.width = (n / cible * 100) + '%';
    count.textContent = n + ' / ' + cible;
    if (n >= cible) {
      row.classList.add('is-complete');
      fill.classList.add('progress__fill--ok');
    }
  }

  /* ---------- Consentement ---------- */
  function appliquerConsentement() {
    consentement = cocheConsent.checked;
    flux.forEach(function (f) { f.classList.toggle('is-locked', !consentement); });
    selectSigne.disabled = !consentement;
    if (motLibre) { motLibre.disabled = !consentement; }
    var sg = document.getElementById('signeur'); if (sg) { sg.disabled = !consentement; }
    var bp = document.getElementById('btn-pack-suivant'); if (bp) { bp.disabled = !consentement; }
    btnPrise.disabled = !consentement;
    btnEnvoyer.disabled = !consentement;
    if (btnExportClair) { btnExportClair.disabled = !consentement; }
    if (!consentement) {
      compteARebours.textContent = '—';
    }
  }

  /* ---------- Caméra + suivi des mains (réels) ---------- */
  var DUREE = 3000, MIN_TRAMES = 15;
  var video = document.getElementById('collecte-video');
  var canvas = document.getElementById('collecte-canvas');
  var statut = document.getElementById('collecte-statut');
  var motLibre = document.getElementById('mot-libre');
  var stream = null, landmarker = null, dernierId = null, dernierSigne = null;
  var btnAnnuler = document.getElementById('btn-annuler-prise');
  var norm = function (s) { return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim(); };

  function arreterCamera() {
    if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
    video.srcObject = null; video.hidden = true; statut.textContent = 'Caméra éteinte.';
  }
  async function assurerCamera() {
    if (stream && landmarker) { return true; }
    if (!window.LSFSecure.disponible()) { statut.textContent = 'Chiffrement et caméra exigent http://localhost ou https (pas file://).'; return false; }
    try {
      if (!stream) {
        stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 }, audio: false });
        video.srcObject = stream; video.hidden = false; await video.play();
      }
      if (!landmarker) { landmarker = await window.LSFHands.chargerLandmarker(function (m) { statut.textContent = m; }); }
      statut.textContent = 'Caméra active : placez votre main dans le cadre. Aucune image n\u2019est enregistrée.';
      return true;
    } catch (e) {
      arreterCamera();
      statut.textContent = 'Caméra ou suivi des mains indisponible : ' + (e && e.name === 'NotAllowedError' ? 'accès refusé.' : (e && e.message || e));
      return false;
    }
  }
  function creerId(mot) { return 'perso-' + norm(mot).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  async function signeChoisi() {
    var libre = motLibre.value.trim();
    if (libre) {
      var L = (window.LSF_LEXIQUE && window.LSF_LEXIQUE.entrees) || [];
      var e = L.find(function (x) { return norm(x.mot) === norm(libre); });
      if (e) {
        if (!vocabulaire.some(function (v) { return v.id === e.id; })) { vocabulaire.push({ id: e.id, mot: e.mot }); rendreProgression(); }
        return { id: e.id, mot: e.mot };
      }
      /* Mot absent du dictionnaire : on propose de le créer comme nouveau signe. */
      if (!/^[\p{L}0-9' -]{2,40}$/u.test(libre) || !creerId(libre).replace('perso-', '')) { return { erreur: 'Nom de mot invalide (2 à 40 caractères : lettres, chiffres, espace, tiret, apostrophe).' }; }
      var id = creerId(libre), deja = vocabulaire.some(function (v) { return v.id === id; });
      if (!deja) {
        var ok = await window.LSF_UI.confirmer({ titre: 'Ajouter un nouveau mot ?', texte: '« ' + libre + ' » n\u2019est pas dans le dictionnaire du projet. Voulez-vous le créer comme nouveau signe à enregistrer ? Il n\u2019aura pas de vidéo de référence : vous le signez vous-même.', libelleConfirmer: 'Ajouter ce mot', libelleAnnuler: 'Annuler' });
        if (!ok) { return { erreur: 'Mot non ajouté.' }; }
        vocabulaire.push({ id: id, mot: libre }); rendreProgression();
      }
      return { id: id, mot: libre };
    }
    var v = vocabulaire.find(function (x) { return x.id === selectSigne.value; });
    return v ? { id: v.id, mot: v.mot } : { erreur: 'Choisissez un signe.' };
  }
  /* Enregistre 3 s de points de repère (x, y, z de la main signeuse). Jamais d'image. */
  function enregistrer() {
    var A = window.LSF_ALPHABET, t0 = performance.now(), trames = [], aspect = video.videoWidth / video.videoHeight;
    var total = 0;
    return new Promise(function (fin) {
      (function boucle() {
        var t = performance.now() - t0;
        if (t >= DUREE) { fin({ aspect: aspect, duree: DUREE, total: total, trames: trames, signeur: (document.getElementById('signeur').value.trim() || 'signeur-1').slice(0, 30) }); return; }
        if (video.readyState >= 2) {
          total++;
          var res = landmarker.detectForVideo(video, performance.now());
          var mains = res && res.landmarks ? res.landmarks : [];
          var main = mains.length ? A.mainSigneuse(mains) : null;
          window.LSFHands.dessiner(canvas, video, main);
          if (main) {
            var p = []; for (var i = 0; i < 21; i++) { p.push(+main[i].x.toFixed(4), +main[i].y.toFixed(4), +main[i].z.toFixed(4)); }
            trames.push({ t: Math.round(t), p: p });
          }
        }
        requestAnimationFrame(boucle);
      })();
    });
  }

  async function demarrerPrise() {
    if (!consentement || enPrise) { return; }
    var choix = await signeChoisi();
    if (choix.erreur) { window.LSF_UI.toast(choix.erreur); return; }
    if ((progression[choix.id] || 0) >= cible) { window.LSF_UI.toast('Objectif déjà atteint pour « ' + choix.mot + ' » (30 / 30).'); return; }
    enPrise = true; btnPrise.disabled = true;
    if (!(await assurerCamera())) { enPrise = false; btnPrise.disabled = !consentement; return; }

    if (window.LSF_UI.mouvementReduit()) { compteARebours.textContent = 'Go'; }
    else { for (var c = 3; c >= 1; c--) { compteARebours.textContent = String(c); await attendre(700); } compteARebours.textContent = 'Go'; }

    var prise = await enregistrer();
    if (prise.trames.length < MIN_TRAMES) {
      var m0 = 'Main détectée sur seulement ' + prise.trames.length + ' images : prise non enregistrée. Montrez bien votre main et recommencez.';
      window.LSF_UI.toast(m0); annoncePrise.textContent = m0;
    } else {
      var qual = '';
      try {                                   /* Assistant qualité : couverture, mouvement, cohérence avec les prises précédentes */
        var couv = prise.total ? Math.round(100 * prise.trames.length / prise.total) : null, xs = prise.trames.map(function (t) { return t.p[24]; }), ys = prise.trames.map(function (t) { return t.p[25]; });
        var ampl = Math.max(Math.max.apply(null, xs) - Math.min.apply(null, xs), Math.max.apply(null, ys) - Math.min.apply(null, ys));
        await window.LSFPerso.charger(); var q = window.LSFPerso.qualite(prise, choix.id), notes = [];
        if (couv !== null) { notes.push('main visible ' + couv + ' %' + (couv < 60 ? ' (faible : rapprochez la main ou améliorez la lumière)' : '')); }
        if (ampl < 0.04) { notes.push('main presque immobile (est-ce bien un geste ?)'); }
        if (q.inhabituelle) { notes.push('Attention : prise inhabituelle par rapport à vos ' + q.precedentes + ' prises précédentes, à refaire ?'); }
        else if (q.reference) { notes.push('cohérente avec vos prises précédentes'); }
        qual = ' Qualité : ' + notes.join(' ; ') + '.';
      } catch (e) { qual = ''; }
      dernierId = await window.LSFSecure.ajouterPrise({ signeId: choix.id, mot: choix.mot }, prise); dernierSigne = choix.id; btnAnnuler.disabled = false;
      progression = await window.LSFSecure.compter();
      majProgression(choix.id, progression[choix.id]);
      nouvellesPrises++;
      majPackEtat();
      nbNouvelles.textContent = 'Prises à exporter : ' + nouvellesPrises;
      btnEnvoyer.disabled = false; btnExportClair.disabled = false;
      var m1 = 'Prise chiffrée et enregistrée pour « ' + choix.mot + ' » (' + progression[choix.id] + ' / ' + cible + ', ' + prise.trames.length + ' images de points de repère).';
      m1 += qual; window.LSF_UI.toast(m1.length > 160 ? m1.slice(0, 157) + '…' : m1); annoncePrise.textContent = m1;
    }
    await attendre(300);
    compteARebours.textContent = '—'; enPrise = false;
    btnPrise.disabled = !consentement || (progression[choix.id] || 0) >= cible;
  }

  /* ---------- Vidéo de référence du dictionnaire (pour copier le bon signe) ---------- */
  function majReference() {
    var bloc = document.getElementById('ref-bloc'), vid = document.getElementById('ref-video');
    var L = (window.LSF_LEXIQUE && window.LSF_LEXIQUE.entrees) || [], libre = motLibre.value.trim(), e = null;
    if (libre) { e = L.find(function (x) { return norm(x.mot) === norm(libre); }); }
    else if (selectSigne.value) { e = L.find(function (x) { return x.id === selectSigne.value; }); }
    if (e && e.videos && e.videos.length) {
      if (vid.getAttribute('src') !== e.videos[0].fichier) { vid.src = e.videos[0].fichier; }
      bloc.hidden = false; var p = vid.play(); if (p && p.catch) { p.catch(function () { /* lecture auto refusée : bouton lecture */ }); }
    } else { vid.pause(); bloc.hidden = true; }
  }

  /* ---------- Pack de vocabulaire de base ---------- */
  var PACK_CIBLE = 5, PACK_MIN = 3;
  function packIds() { return (window.LSF_PACK || []).reduce(function (a, g) { return a.concat(g.ids); }, []); }
  function motDe(id) { var L = (window.LSF_LEXIQUE && window.LSF_LEXIQUE.entrees) || []; var e = L.find(function (x) { return x.id === id; }); return e ? e.mot : id; }
  function majPackEtat() {
    var el = document.getElementById('pack-etat'), ids = packIds();
    var prets = ids.filter(function (id) { return (progression[id] || 0) >= PACK_MIN; }).length;
    el.textContent = 'Pack de base : ' + prets + ' / ' + ids.length + ' signes prêts (≥ ' + PACK_MIN + ' prises). Conseillé : ' + PACK_CIBLE + ' prises par signe.';
  }
  function packSuivant() {
    var id = packIds().find(function (x) { return (progression[x] || 0) < PACK_CIBLE; });
    if (!id) { window.LSF_UI.toast('Pack de base terminé !'); return; }
    motLibre.value = motDe(id); majReference();
    window.LSF_UI.toast('Prochain signe : « ' + motDe(id) + ' » (prise ' + ((progression[id] || 0) + 1) + ' / ' + PACK_CIBLE + ')');
    majPackEtat();
  }

  /* ---------- Exports ---------- */
  function telecharger(nom, texte) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([texte], { type: 'application/json' }));
    a.download = nom; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }
  async function envoyerSession() {
    var n = Object.keys(progression).reduce(function (s, k) { return s + progression[k]; }, 0);
    if (!n) { window.LSF_UI.toast('Aucune prise à exporter.'); return; }
    telecharger('lsf-ai-prises-chiffrees-signees.json', await window.LSFSecure.exportChiffre());
    window.LSF_UI.toast('Export chiffré (AES-256-GCM) et signé (ECDSA P-256) téléchargé.');
  }
  async function exporterClair() {
    var ok = await window.LSF_UI.confirmer({ titre: 'Exporter en clair ?', texte: 'Le fichier contiendra vos coordonnées de points de repère sans chiffrement (pas d\u2019image). Ne le partagez qu\u2019avec votre équipe de recherche.', libelleConfirmer: 'Exporter', libelleAnnuler: 'Annuler' });
    if (!ok) { return; }
    var prises = await window.LSFSecure.lirePrises();
    if (!prises.length) { window.LSF_UI.toast('Aucune prise à exporter.'); return; }
    telecharger('lsf-ai-landmarks-entrainement.json', JSON.stringify({ format: 'lsf-ai-landmarks', version: 1, points: '21 points MediaPipe (x,y,z) de la main signeuse, par image',
      prises: prises.map(function (p) { return { signe: p.signeId, mot: p.mot, date: p.date, aspect: p.donnees.aspect, duree_ms: p.donnees.duree, signeur: p.donnees.signeur || 'signeur-1', trames: p.donnees.trames }; }) }));
    window.LSF_UI.toast('Export en clair téléchargé (pour entraînement local).');
  }

  /* ---------- Suppression des données ---------- */
  async function supprimerDonnees() {
    var confirme = await window.LSF_UI.confirmer({
      titre: 'Supprimer mes données ?',
      texte: 'Toutes vos prises chiffrées ET les clés de chiffrement de cet appareil seront effacées immédiatement. Aucune donnée n\u2019a quitté cet appareil.',
      libelleConfirmer: 'Tout supprimer', libelleAnnuler: 'Annuler'
    });
    if (!confirme) { return; }
    arreterCamera();
    await window.LSFSecure.toutSupprimer();
    progression = {}; nouvellesPrises = 0;
    nbNouvelles.textContent = 'Prises à exporter : 0';
    rendreProgression(); majPackEtat();
    window.LSF_UI.toast('Prises et clés supprimées. Rien n\u2019a jamais quitté cet appareil.');
  }

  /* ---------- Initialisation ---------- */
  document.addEventListener('DOMContentLoaded', async function () {
    if (!listeProgression) { return; }
    vocabulaire = await window.LSFService.getVocabulaire();
    progression = window.LSFSecure.disponible() ? await window.LSFSecure.compter() : {};
    if (window.LSFSecure.disponible()) {
      (await window.LSFSecure.listerPrises()).forEach(function (p) { if (!vocabulaire.some(function (v) { return v.id === p.signeId; })) { vocabulaire.push({ id: p.signeId, mot: p.mot }); } });
    }

    // Remplir le sélecteur de signes.
    selectSigne.innerHTML = '';
    vocabulaire.forEach(function (v) {
      var opt = document.createElement('option');
      opt.value = v.id;
      opt.textContent = v.mot + ' — ' + (progression[v.id] || 0) + ' / ' + cible;
      selectSigne.appendChild(opt);
    });

    rendreProgression();
    appliquerConsentement();

    cocheConsent.addEventListener('change', appliquerConsentement);
    btnPrise.addEventListener('click', demarrerPrise);
    btnEnvoyer.addEventListener('click', envoyerSession);
    btnSupprimer.addEventListener('click', supprimerDonnees);
    btnExportClair.addEventListener('click', exporterClair);
    document.getElementById('btn-pack-suivant').addEventListener('click', packSuivant);
    btnAnnuler.addEventListener('click', async function () {
      if (!dernierId) { return; }
      await window.LSFSecure.supprimerPrise(dernierId); dernierId = null; btnAnnuler.disabled = true; nouvellesPrises = Math.max(0, nouvellesPrises - 1);
      progression = await window.LSFSecure.compter(); majProgression(dernierSigne, progression[dernierSigne] || 0); majPackEtat(); nbNouvelles.textContent = 'Prises à exporter : ' + nouvellesPrises;
      annoncePrise.textContent = 'Dernière prise annulée.'; window.LSF_UI.toast('Dernière prise annulée');
    });
    motLibre.addEventListener('input', majReference); motLibre.addEventListener('change', majReference); selectSigne.addEventListener('change', majReference);
    majPackEtat();
    cocheConsent.addEventListener('change', function () { if (!cocheConsent.checked) { arreterCamera(); } });
    var L = (window.LSF_LEXIQUE && window.LSF_LEXIQUE.entrees) || [], dl = document.getElementById('liste-mots');
    L.forEach(function (e) { var o = document.createElement('option'); o.value = e.mot; dl.appendChild(o); });
    if (window.LSFSecure.disponible()) { window.LSFSecure.empreinte().then(function (e) { document.getElementById('ecc-info').textContent = 'Empreinte de la clé ECDH P-256 : ' + e + ' (clé privée non exportable).'; }); }
    else { statut.textContent = 'Chiffrement et caméra exigent http://localhost ou https (pas file://).'; }
  });
})();
