/* ============================================================
   reconnaissance.js — machine à états de la page Reconnaissance
   États : idle, demande, chargement, refuse, absent, vide, actif, pause.
   Mode démo  : prédictions simulées via LSFService (badge « Simulation »).
   Mode caméra: reconnaissance RÉELLE dans le navigateur via MediaPipe
                Hands + modèle alphabet LSF public + kNN sur mots de
                référence (badge « Réel · navigateur »). Aucune image
                n'est enregistrée ni envoyée.
   ============================================================ */
(function () {
  'use strict';

  var etatCourant = 'idle';
  var mode = 'demo';            // 'demo' | 'camera'
  var enCours = false;          // boucle de prédiction active
  var enPause = false;
  var jeton = 0;                // invalide les boucles précédentes
  var stream = null;
  var predictionCourante = null;
  var historique = [];
  var derniereAffiche = 0;
  var modeleCharge = false;

  /* ---------- Références DOM ---------- */
  var overlay = document.getElementById('viewport-overlay');
  var video = document.getElementById('camera-video');
  var canvas = document.getElementById('camera-canvas');
  var badgeViewport = document.getElementById('badge-viewport');
  var badgeSource = document.getElementById('badge-source');
  var btnDemarrer = document.getElementById('btn-demarrer');
  var btnArreter = document.getElementById('btn-arreter');
  var btnPause = document.getElementById('btn-pause');
  var btnPauseLibelle = document.getElementById('btn-pause-libelle');
  var btnEffacer = document.getElementById('btn-effacer');
  var btnRedemarrer = document.getElementById('btn-redemarrer');
  var modeDemoBtn = document.getElementById('mode-demo');
  var modeCameraBtn = document.getElementById('mode-camera');
  var modeHelp = document.getElementById('mode-help');
  var motEl = document.getElementById('mot-reconnu');
  var signifEl = document.getElementById('mot-signification');
  var barreConfiance = document.getElementById('barre-confiance');
  var barreFill = document.getElementById('barre-confiance-fill');
  var confianceValeur = document.getElementById('confiance-valeur');
  var badgeIncertain = document.getElementById('badge-incertain');
  var listeHistorique = document.getElementById('liste-historique');
  var historiqueVide = document.getElementById('historique-vide');

  function attendre(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  /* ---------- Définitions des états ---------- */
  var ETATS = {
    idle: {
      titre: 'Prêt à démarrer',
      texte: 'Appuyez sur « Démarrer » en mode démo, ou basculez en mode Caméra pour la reconnaissance réelle de l\u2019alphabet LSF et de mots courants.',
      icone: 'i-hand'
    },
    demande: {
      titre: 'Autorisation requise',
      texte: 'Votre navigateur va demander l\u2019accès à la caméra. Rien n\u2019est enregistré ni envoyé : l\u2019analyse reste sur votre appareil.',
      icone: 'i-camera',
      bouton: 'Autoriser la caméra'
    },
    chargement: {
      titre: 'Chargement de la caméra…',
      texte: 'Préparation de l\u2019aperçu en direct…',
      icone: 'i-camera',
      spinner: true
    },
    chargementModele: {
      titre: 'Chargement du suivi des mains…',
      texte: 'MediaPipe Hands et le modèle d\u2019alphabet LSF sont chargés localement — quelques secondes.',
      icone: 'i-cpu',
      spinner: true
    },
    horsLigne: {
      titre: 'Suivi des mains indisponible',
      texte: 'Les fichiers du suivi des mains n\u2019ont pas pu être chargés. En ouvrant le projet depuis un dossier décompressé sans serveur web, relancez avec : <code>python3 -m http.server 8000</code> puis ouvrez <code>http://localhost:8000/reconnaissance.html</code>, ou reconnectez-vous à Internet (repli sur CDN).',
      icone: 'i-alert',
      bouton: 'Réessayer'
    },
    refuse: {
      titre: 'Accès refusé',
      texte: 'L\u2019autorisation caméra a été refusée. Vous pouvez l\u2019accorder dans les réglages du navigateur, puis réessayer, ou utiliser le mode démo.',
      icone: 'i-alert',
      bouton: 'Réessayer'
    },
    absent: {
      titre: 'Aucune caméra détectée',
      texte: 'Aucun périphérique vidéo n\u2019a été trouvé sur cet appareil. Le mode démo simule la reconnaissance sans caméra.',
      icone: 'i-camera',
      bouton: 'Passer en mode démo'
    },
    vide: {
      titre: 'Placez votre signe dans le cadre',
      texte: 'Aucune main détectée. Positionnez une main dans le cadre, paume vers la caméra.',
      icone: 'i-hand'
    },
    pause: {
      titre: 'En pause',
      texte: 'La détection est suspendue. Appuyez sur « Reprendre » pour poursuivre.',
      icone: 'i-pause'
    },
    actif: null // aucun recouvrement : l'aperçu et le squelette sont visibles
  };

  /* ---------- Affichage de l'état ---------- */
  function setEtat(code) {
    etatCourant = code;
    var def = ETATS[code];
    if (!def) {
      overlay.hidden = true;
      overlay.innerHTML = '';
    } else {
      var html = '<div class="viewport__state-inner">';
      html += '<svg class="icon' + (def.spinner ? ' spin' : '') + '" width="36" height="36" aria-hidden="true"><use href="#' + def.icone + '"></use></svg>';
      html += '<h3>' + def.titre + '</h3>';
      html += '<p>' + def.texte + '</p>';
      if (def.bouton) { html += '<button type="button" class="btn btn--primary" data-action-overlay>' + def.bouton + '</button>'; }
      html += '</div>';
      overlay.hidden = false;
      overlay.innerHTML = html;
      var boutonOverlay = overlay.querySelector('[data-action-overlay]');
      if (boutonOverlay) {
        boutonOverlay.addEventListener('click', function () {
          if (code === 'demande' || code === 'refuse' || code === 'horsLigne') { demarrer(); }
          else if (code === 'absent') { changerMode('demo'); }
        });
      }
    }
    majBadgeViewport();
    majBoutons();
  }

  function majBadgeViewport() {
    var texte;
    if (!enCours && etatCourant !== 'actif' && etatCourant !== 'vide' && etatCourant !== 'pause') {
      texte = (mode === 'camera') ? 'Caméra' : 'Mode démo';
    } else if (mode === 'camera') {
      texte = 'Aperçu caméra · aucune image enregistrée';
    } else {
      texte = 'Points de repère simulés';
    }
    badgeViewport.textContent = texte;
  }

  function majBadgeSource(simule, type) {
    if (!badgeSource) { return; }
    badgeSource.textContent = simule ? 'Simulation' : 'Réel · navigateur';
    badgeSource.classList.toggle('badge--sim', Boolean(simule));
    badgeSource.classList.toggle('badge--success', !simule);
    var simStatique = document.getElementById('badge-sim-resultat');
    var sourceResultat = document.getElementById('badge-source-resultat');
    if (simStatique) { simStatique.hidden = !simule; }
    if (sourceResultat) {
      sourceResultat.hidden = Boolean(simule);
      sourceResultat.textContent = simule ? '' : (type === 'perso' ? 'Personnel · vos prises chiffrées' : type === 'mot' ? 'Expérimental · 1 exemple par mot' : 'Réel · navigateur');
      sourceResultat.className = 'badge ' + (simule ? '' : 'badge--success');
    }
  }

  function majBoutons() {
    btnDemarrer.disabled = enCours;
    btnArreter.disabled = !enCours;
    btnPause.disabled = !enCours;
    btnPauseLibelle.textContent = enPause ? 'Reprendre' : 'Pause';
  }

  /* ---------- Boucle de prédiction — MODE DÉMO (simulée) ---------- */
  async function boucle(jetonLocal) {
    while (jeton === jetonLocal && enCours) {
      if (enPause) { return; }
      setEtat('actif');
      var pred = await window.LSFService.predict();
      if (jeton !== jetonLocal || !enCours || enPause) { return; }
      afficherPrediction(pred);
      await attendre(1300);
      if (jeton !== jetonLocal || !enCours || enPause) { return; }
      setEtat('vide');
      await attendre(900);
    }
  }

  /* ---------- Boucle RÉELLE — MediaPipe + modèles ---------- */
  async function boucleReelle(jetonLocal) {
    var landmarker;
    try {
      if (!window.LSFHands || !window.LSF_ALPHABET) { throw new Error('Modules de reconnaissance absents'); }
      landmarker = await window.LSFHands.chargerLandmarker(function (etape) {
        var p = overlay.querySelector('p');
        if (p && (etatCourant === 'chargementModele')) { p.textContent = etape; }
      });
    } catch (e) {
      if (jeton !== jetonLocal) { return; }
      setEtat('horsLigne');
      enCours = false;
      majBoutons();
      return;
    }
    if (jeton !== jetonLocal || !enCours) { return; }
    modeleCharge = true;
    window.LSFHands.reinitialiserLissage();
    setEtat('actif');
    derniereAffiche = 0;

    var boucleRaf = function () {
      if (jeton !== jetonLocal || !enCours || enPause) { return; }
      if (video.readyState >= 2 && video.videoWidth > 0) {
        var maintenant = performance.now();
        var res = landmarker.detectForVideo(video, maintenant);
        var mains = res && res.landmarks ? res.landmarks : [];
        var aspect = video.videoWidth / video.videoHeight;
        window.LSFHands.dessiner(canvas, video, mains.length ? window.LSF_ALPHABET.mainSigneuse(mains) : null);
        if (mains.length) {
          var analyse = window.LSFHands.analyser(mains, aspect);
          if (etatCourant === 'vide') { setEtat('actif'); }
          if (analyse && analyse.top && maintenant - derniereAffiche > 700) {
            derniereAffiche = maintenant;
            afficherPrediction(convertirAnalyse(analyse));
          }
        } else {
          window.LSFHands.reinitialiserLissage();
          if (etatCourant === 'actif') { setEtat('vide'); }
          if (maintenant - derniereAffiche > 700) {
            derniereAffiche = maintenant;
            effacerResultatLive();
          }
        }
      }
      requestAnimationFrame(boucleRaf);
    };
    requestAnimationFrame(boucleRaf);
  }

  /* Convertit l'analyse réelle en objet « prédiction » (même forme que LSFService.predict). */
  function convertirAnalyse(analyse) {
    var top = analyse.top;
    var def;
    if (top.type === 'alphabet') {
      def = 'Lettre ' + top.label + ' de l\u2019alphabet LSF dactylologique — configuration de main reconnue par le modèle public (Apache-2.0).';
    } else if (top.type === 'perso') {
      def = 'Signe que vous avez enregistré : reconnu par comparaison DTW avec vos propres prises (chiffrées sur cet appareil).';
    } else {
      def = window.LSFService.getDefinition ? window.LSFService.getDefinition(top.motId || top.label) : top.label;
    }
    return {
      mot: top.type === 'alphabet' ? top.label : top.label,
      motId: top.motId || null,
      type: top.type,
      signification: def,
      confiance: top.confiance,
      hypotheses: analyse.candidats.map(function (c) {
        return { mot: c.label, confiance: c.confiance, type: c.type };
      }),
      latenceMs: null,
      incertain: analyse.incertain,
      simule: false
    };
  }

  /* ---------- Affichage d'une prédiction ---------- */
  function afficherPrediction(pred) {
    predictionCourante = pred;
    majBadgeSource(pred.simule, pred.type);
    if (pred.incertain) {
      motEl.textContent = 'Signe incertain';
      motEl.classList.add('result-word--uncertain');
      signifEl.textContent = pred.simule
        ? 'La confiance du meilleur candidat est sous 60 %. Le prototype affiche « Signe incertain » plutôt qu\u2019un mot potentiellement erroné.'
        : 'Confiance sous 60 % (' + pred.confiance + ' % au meilleur candidat). « Signe incertain » s\u2019affiche plutôt qu\u2019une lettre ou un mot potentiellement erroné.';
      badgeIncertain.hidden = false;
    } else {
      motEl.textContent = pred.mot;
      motEl.classList.remove('result-word--uncertain');
      signifEl.textContent = pred.signification;
      badgeIncertain.hidden = true;
    }
    barreFill.style.width = pred.confiance + '%';
    barreConfiance.setAttribute('aria-valuenow', String(pred.confiance));
    confianceValeur.textContent = pred.confiance + ' %';
    ajouterHistorique(pred);
  }

  /* ---------- Phrase mot à mot (signes personnels / mots, jamais les lettres) ---------- */
  var dernierMotPhrase = { mot: '', t: 0 };
  function ajouterMotPhrase(pred) {
    var zone = document.getElementById('phrase-reco');
    if (!zone || pred.simule || pred.type === 'alphabet') { return; }
    var maintenant = Date.now();
    if (pred.mot === dernierMotPhrase.mot && maintenant - dernierMotPhrase.t < 3000) { dernierMotPhrase.t = maintenant; return; }
    dernierMotPhrase = { mot: pred.mot, t: maintenant };
    zone.value = (zone.value.trim() + ' ' + pred.mot).trim();
  }

  function effacerResultatLive() {
    if (!predictionCourante || predictionCourante.simule) { return; }
    motEl.textContent = '—';
    motEl.classList.remove('result-word--uncertain');
    signifEl.textContent = 'Montrez une main dans le cadre pour reconnaître une lettre ou un mot.';
    badgeIncertain.hidden = true;
    barreFill.style.width = '0%';
    barreConfiance.setAttribute('aria-valuenow', '0');
    confianceValeur.textContent = '0 %';
    predictionCourante = null;
  }

  function ajouterHistorique(pred) {
    var maintenant = new Date();
    var heure = maintenant.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    historique.unshift({ mot: pred.incertain ? 'Signe incertain' : pred.mot, confiance: pred.confiance, incertain: pred.incertain, heure: heure, simule: pred.simule });
    if (historique.length > 6) { historique.pop(); }
    rendreHistorique();
  }

  function rendreHistorique() {
    listeHistorique.innerHTML = '';
    historique.forEach(function (item) {
      var li = document.createElement('li');
      li.className = 'history-item';
      var gauche = document.createElement('span');
      gauche.style.display = 'flex';
      gauche.style.gap = '8px';
      gauche.style.alignItems = 'baseline';
      var fort = document.createElement('strong');
      fort.textContent = item.mot;
      gauche.appendChild(fort);
      var temps = document.createElement('time');
      temps.textContent = item.heure;
      gauche.appendChild(temps);
      var badge = document.createElement('span');
      badge.className = 'badge ' + (item.incertain ? 'badge--warn' : (item.simule ? 'badge--info' : 'badge--success'));
      badge.textContent = item.confiance + ' %';
      li.appendChild(gauche);
      li.appendChild(badge);
      listeHistorique.appendChild(li);
    });
    historiqueVide.hidden = historique.length > 0;
  }

  /* ---------- Actions ---------- */
  function demarrer() {
    if (mode === 'camera') { demanderCamera(); return; }
    enCours = true;
    enPause = false;
    jeton++;
    boucle(jeton);
    majBoutons();
    majBadgeViewport();
  }

  async function demanderCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setEtat('absent');
      return;
    }
    setEtat('chargement');
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
      video.srcObject = stream;
      video.hidden = false;
      if (canvas) { canvas.hidden = false; }
      try { await video.play(); } catch (e) { /* lecture déjà lancée par autoplay */ }
      enCours = true;
      enPause = false;
      jeton++;
      majBoutons();
      majBadgeViewport();
      setEtat('chargementModele');
      await attendre(300);
      boucleReelle(jeton);
    } catch (err) {
      libererStream();
      if (err && (err.name === 'NotFoundError' || err.name === 'OverconstrainedError' || err.name === 'NotReadableError')) {
        setEtat('absent');
      } else if (err && err.name === 'NotAllowedError') {
        setEtat('refuse');
      } else {
        setEtat('refuse');
      }
    }
  }

  function libererStream() {
    if (stream) {
      stream.getTracks().forEach(function (t) { t.stop(); });
      stream = null;
    }
    video.srcObject = null;
    video.hidden = true;
    if (canvas) {
      var ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      canvas.hidden = true;
    }
  }

  function arreter() {
    enCours = false;
    enPause = false;
    jeton++;
    libererStream();
    majBadgeSource(true);
    setEtat('idle');
  }

  function basculerPause() {
    if (!enCours) { return; }
    if (!enPause) {
      enPause = true;
      jeton++;          // stoppe la boucle en cours
      setEtat('pause');
    } else {
      enPause = false;
      jeton++;
      if (mode === 'camera') {
        majBoutons();
        majBadgeViewport();
        setEtat('actif');
        boucleReelle(jeton);
      } else {
        boucle(jeton);
        majBadgeViewport();
      }
    }
    majBoutons();
  }

  function effacer() {
    predictionCourante = null;
    historique = [];
    rendreHistorique();
    motEl.textContent = '—';
    motEl.classList.remove('result-word--uncertain');
    signifEl.textContent = (mode === 'camera')
      ? 'Le mot ou la lettre reconnus apparaîtront ici (reconnaissance réelle dans le navigateur).'
      : 'Le mot reconnu apparaîtra ici. Le mode démo simule les prédictions.';
    badgeIncertain.hidden = true;
    barreFill.style.width = '0%';
    barreConfiance.setAttribute('aria-valuenow', '0');
    confianceValeur.textContent = '0 %';
    window.LSF_UI.toast('Résultats effacés. Aucune donnée n\u2019a quitté cet appareil.');
  }

  function redemarrer() {
    effacerSilencieux();
    enCours = false;
    enPause = false;
    jeton++;
    libererStream();
    majBadgeSource(true);
    setEtat(mode === 'camera' ? 'demande' : 'idle');
    window.LSF_UI.toast('Session réinitialisée.');
  }

  function effacerSilencieux() {
    predictionCourante = null;
    historique = [];
    rendreHistorique();
    motEl.textContent = '—';
    motEl.classList.remove('result-word--uncertain');
    signifEl.textContent = (mode === 'camera')
      ? 'Le mot ou la lettre reconnus apparaîtront ici (reconnaissance réelle dans le navigateur).'
      : 'Le mot reconnu apparaîtra ici. Le mode démo simule les prédictions.';
    badgeIncertain.hidden = true;
    barreFill.style.width = '0%';
    barreConfiance.setAttribute('aria-valuenow', '0');
    confianceValeur.textContent = '0 %';
  }

  function changerMode(nouveauMode) {
    if (mode === nouveauMode) { return; }
    mode = nouveauMode;
    enCours = false;
    enPause = false;
    jeton++;
    libererStream();
    majBadgeSource(true);
    modeDemoBtn.setAttribute('aria-pressed', String(mode === 'demo'));
    modeCameraBtn.setAttribute('aria-pressed', String(mode === 'camera'));
    modeHelp.textContent = (mode === 'demo')
      ? 'Le mode démo simule des prédictions sans caméra — idéal pour la démonstration.'
      : 'Reconnaissance réelle : alphabet LSF (26 lettres) + mots courants via MediaPipe dans le navigateur. Aucune image n\u2019est enregistrée ni envoyée.';
    setEtat(mode === 'camera' ? 'demande' : 'idle');
  }

  /* ---------- Panneau résultats : écouter / copier / traducteur ---------- */
  function ecouter() {
    if (!predictionCourante) { window.LSF_UI.toast('Aucun mot à écouter pour le moment.'); return; }
    var mot = predictionCourante.incertain ? 'Signe incertain' : predictionCourante.mot;
    if (!('speechSynthesis' in window)) {
      window.LSF_UI.toast('Synthèse vocale indisponible dans ce navigateur.');
      return;
    }
    window.speechSynthesis.cancel();
    var utterance = new window.SpeechSynthesisUtterance(mot);
    utterance.lang = 'fr-FR';
    utterance.rate = 0.9;
    window.speechSynthesis.speak(utterance);
  }

  async function copierMot() {
    if (!predictionCourante) { window.LSF_UI.toast('Aucun mot à copier pour le moment.'); return; }
    if (predictionCourante.incertain) { window.LSF_UI.toast('Le résultat est incertain : rien à copier.'); return; }
    var ok = await window.LSF_UI.copier(predictionCourante.mot);
    window.LSF_UI.toast(ok ? '\u00ab ' + predictionCourante.mot + ' \u00bb copié dans le presse-papiers.' : 'Copie impossible dans ce contexte.');
  }

  async function envoyerTraducteur() {
    if (!predictionCourante) {
      window.LSF_UI.toast('Aucun signe à envoyer : démarrez d\u2019abord la reconnaissance.');
      return;
    }
    if (predictionCourante.incertain) {
      window.LSF_UI.toast('Le signe est incertain : rien à envoyer au traducteur.');
      return;
    }
    var mot = predictionCourante.mot;
    try {
      sessionStorage.setItem('lsf_traducteur_mot', mot);
    } catch (e) { /* stockage indisponible : la copie suffit */ }
    await window.LSF_UI.copier(mot);
    window.location.href = 'traducteur.html?mot=' + encodeURIComponent(mot);
  }

  /* ---------- Initialisation ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    if (!overlay) { return; }

    btnDemarrer.addEventListener('click', demarrer);
    btnArreter.addEventListener('click', arreter);
    btnPause.addEventListener('click', basculerPause);
    btnEffacer.addEventListener('click', effacer);
    btnRedemarrer.addEventListener('click', redemarrer);
    modeDemoBtn.addEventListener('click', function () { changerMode('demo'); });
    modeCameraBtn.addEventListener('click', function () { changerMode('camera'); });
    document.getElementById('btn-ecouter').addEventListener('click', ecouter);
    document.getElementById('btn-copier').addEventListener('click', copierMot);
    document.getElementById('btn-traducteur').addEventListener('click', envoyerTraducteur);

    /* Lettres : activées par défaut, désactivées dès qu'il existe des signes personnels */
    var optAlpha = document.getElementById('opt-alphabet'), infoPerso = document.getElementById('perso-info'), essais = 0;
    optAlpha.addEventListener('change', function () { window.LSFHands.reglages.alphabet = optAlpha.checked; });
    (function attendrePerso() {
      if (window.LSFPerso && window.LSFPerso.prete()) {
        var l = window.LSFPerso.signesActifs();
        infoPerso.textContent = 'Signes personnels actifs (' + l.length + ') : ' + l.join(', ') + (window.LSFPerso.integrees() ? ' — dont ' + window.LSFPerso.integrees() + ' prises intégrées (data/prises-integrees.json)' : '') + '. Lettres actives (décochez la case si elles gênent).';
        return;   /* les lettres restent actives ; vos signes enregistrés ont la priorité */
      }
      if (++essais < 12) { setTimeout(attendrePerso, 500); return; }
      expliquerPerso();
    })();
    async function expliquerPerso() {
      var msg;
      try {
        if (!window.LSFSecure) { msg = 'js/ecc-secure.js n\u2019est pas chargé : remplacez reconnaissance.html par la nouvelle version.'; }
        else if (!window.LSFPerso) { msg = 'js/perso.js n\u2019est pas chargé : remplacez reconnaissance.html par la nouvelle version.'; }
        else if (!window.LSFSecure.disponible()) { msg = 'Chiffrement indisponible : ouvrez le site via http://localhost:8000 (pas en double-cliquant sur le fichier).'; }
        else {
          var c = await window.LSFSecure.compter(), ids = Object.keys(c);
          msg = ids.length
            ? 'Prises enregistrées : ' + ids.map(function (id) { return id + ' ' + c[id] + '/' + window.LSFPerso.minPrises; }).join(', ') + '. Il faut au moins ' + window.LSFPerso.minPrises + ' prises par signe.'
            : 'Aucune prise enregistrée pour cette adresse (' + location.origin + '). Enregistrez-en sur la page Collecte, avec exactement la même adresse (même port).';
        }
      } catch (e) { msg = 'Lecture des prises impossible : ' + (e && e.message || e); }
      infoPerso.textContent = 'Signes personnels INACTIFS. ' + msg;
    }
    var selMoteur = document.getElementById('opt-moteur'), infoMoteur = document.getElementById('moteur-info');
    if (selMoteur && window.LSFPerso) {
      selMoteur.addEventListener('change', function () {
        var P = window.LSFPerso;
        if (selMoteur.value === 'reseau') {
          if (!P.chargerReseau()) { selMoteur.value = 'dtw'; P.reglages.moteur = 'dtw'; infoMoteur.textContent = 'Aucun réseau enregistré : entraînez-en un dans la page Apprentissage (≥ 2 prises par signe) puis revenez ici. Le DTW reste actif.'; return; }
          P.reglages.moteur = 'reseau'; infoMoteur.textContent = 'Le réseau de neurones décide du mot (probabilité ≥ ' + Math.round(P.reglages.seuilReseau * 100) + ' % et marge ≥ 15 points sur le 2e). Le DTW ne sert plus qu’à l’explication.';
        } else { P.reglages.moteur = 'dtw'; infoMoteur.textContent = 'Le mot affiché vient du DTW ; le réseau n’est qu’un second avis.'; }
      });
    }
    var sens = document.getElementById('perso-sens'), sensVal = document.getElementById('perso-sens-val'), dbgEl = document.getElementById('perso-debug');
    sens.addEventListener('input', function () { window.LSFPerso.reglages.sensibilite = parseFloat(sens.value); sensVal.textContent = parseFloat(sens.value).toFixed(1).replace('.', ','); });
    setInterval(function () {
      var d = window.LSFPerso && window.LSFPerso.dbg; if (!d || !Object.keys(d.best).length) { return; }
      var ids = Object.keys(d.best).sort(function (a, b) { return d.best[a] - d.best[b]; }), id = ids[0];
      dbgEl.textContent = 'Diagnostic : plus proche = « ' + id + ' » — distance ' + d.best[id].toFixed(2) + ' / seuil ' + d.seuils[id].toFixed(2) + (d.best[id] <= d.seuils[id] ? ' (reconnu)' : ' (trop loin : augmentez la sensibilité ou ré-enregistrez)');
    }, 400);
    var phrase = document.getElementById('phrase-reco');

    /* ---------- Segmentation automatique : un mot par geste ---------- */
    /* Un geste = une période où la main est visible. Quand la main disparaît 0,7 s, on valide le mot
       reconnu le plus souvent pendant ce geste (≥ 2 images) et on l'ajoute à la phrase. */
    var seg = { votes: {}, dernier: 0, enCours: false }, etatSeg = document.getElementById('segment-etat');
    var analyseOrig = window.LSFHands.analyser;
    window.LSFHands.analyser = function () {
      var r = analyseOrig.apply(this, arguments);
      seg.dernier = performance.now(); seg.enCours = true;
      if (r && r.top && !r.incertain && r.top.type !== 'alphabet' && !r.simule) { seg.votes[r.top.label] = (seg.votes[r.top.label] || 0) + 1; }
      return r;
    };
    function validerGeste() {
      var best = null; Object.keys(seg.votes).forEach(function (k) { if (best === null || seg.votes[k] > seg.votes[best]) { best = k; } });
      if (best !== null && seg.votes[best] >= 2) {
        phrase.value = (phrase.value.trim() + ' ' + best).trim();
        etatSeg.textContent = 'Mot ajouté : « ' + best + ' ». Signez le mot suivant.'; window.LSF_UI.toast('Mot ajouté : ' + best);
      } else { etatSeg.textContent = 'Geste non reconnu (rien ajouté). Recommencez, ou enregistrez ce signe dans Collecte.'; }
      seg.votes = {};
    }
    setInterval(function () {
      if (seg.enCours && performance.now() - seg.dernier > 700) { seg.enCours = false; validerGeste(); }
      else if (seg.enCours) { etatSeg.textContent = 'Geste en cours…'; }
    }, 150);

    /* ---------- « Pourquoi ce mot ? » : classement DTW, trajectoire, second avis du réseau de neurones ---------- */
    var exCv = document.getElementById('expl-canvas'), exCl = document.getElementById('expl-classement'), exNN = document.getElementById('expl-nn'), nnModele = null;
    try { var sNN = localStorage.getItem('lsf_nn_model'); if (sNN && window.LSFNN) { nnModele = window.LSFNN.deserialiser(sNN); } } catch (e) { nnModele = null; }
    function traj(seq) { return seq.map(function (f) { return [f[21], f[22]]; }); }   /* bout de l'index = point 8 : valeurs 21 et 22 du vecteur de 60 */
    setInterval(function () {
      var ex = window.LSFPerso && window.LSFPerso.expl; if (!ex) { return; }
      exCl.textContent = '';
      ex.classement.forEach(function (c, i) {
        var ligne = document.createElement('div'), ratio = c.dist / c.seuil;
        ligne.style.cssText = 'margin:6px 0;font-size:.9rem'; ligne.textContent = (i + 1) + '. ' + c.mot + ' : distance ' + c.dist.toFixed(2) + ' / seuil ' + c.seuil.toFixed(2) + (ratio <= 1 ? ' (accepté)' : ' (trop loin)');
        var barre = document.createElement('div'); barre.style.cssText = 'height:6px;border-radius:99px;background:#D6E2FA;margin-top:3px'; var rem = document.createElement('div');
        rem.style.cssText = 'height:6px;border-radius:99px;background:' + (ratio <= 1 ? '#5B3FD9' : '#9C88FF') + ';width:' + Math.round(Math.max(4, Math.min(100, 100 * (1 - ratio / 2)))) + '%'; barre.appendChild(rem); ligne.appendChild(barre); exCl.appendChild(ligne);
      });
      var a = traj(ex.live), b = traj(ex.modele), tous = a.concat(b), c2 = exCv.getContext('2d'), W = exCv.width, H = exCv.height;
      var xs = tous.map(function (p) { return p[0]; }), ys = tous.map(function (p) { return p[1]; }), x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys), sc = Math.min((W - 30) / (x1 - x0 || 1), (H - 30) / (y1 - y0 || 1));
      function trace(pts, couleur, tirets) { c2.strokeStyle = couleur; c2.lineWidth = 2; c2.setLineDash(tirets ? [5, 4] : []); c2.beginPath(); pts.forEach(function (p, i) { var x = 15 + (p[0] - x0) * sc, y = 15 + (p[1] - y0) * sc; if (i === 0) { c2.moveTo(x, y); } else { c2.lineTo(x, y); } }); c2.stroke(); c2.setLineDash([]); }
      c2.clearRect(0, 0, W, H); trace(b, '#9AA5BF', true); trace(a, '#5B3FD9', false);
      if (nnModele && window.LSFNN) {
        var pr = window.LSFNN.predire(nnModele, window.LSFNN.aplatir(ex.live)), ordre = Array.prototype.map.call(pr.probs, function (p, i) { return [p, i]; }).sort(function (x, y) { return y[0] - x[0]; }).slice(0, 3);
        exNN.textContent = 'Second avis du réseau de neurones (n\u2019influence pas le résultat) : ' + ordre.map(function (o) { return (nnModele.mots && nnModele.mots[nnModele.labels[o[1]]] || nnModele.labels[o[1]]) + ' ' + Math.round(o[0] * 100) + ' %'; }).join(', ') + '.';
      } else { exNN.textContent = 'Entraînez un réseau dans la page Apprentissage puis activez-le pour voir un second avis ici.'; }
    }, 400);

    /* ---------- Reformulation en français (règles simples) ---------- */
    document.getElementById('phrase-reformuler').addEventListener('click', async function () {
      if (!phrase.value.trim()) { window.LSF_UI.toast('Aucun mot à reformuler'); return; }
      var res = await window.LSFReformulation.reformulerAsync(phrase.value);
      document.getElementById('reformule-texte').textContent = res.texte;
      document.getElementById('reformule-regles').textContent = 'Source : ' + res.source + '. ' + (res.regles.length ? 'Règles appliquées : ' + res.regles.join(' ; ') + '.' : '');
      document.getElementById('reformule-bloc').hidden = false;
    });
    document.getElementById('phrase-effacer').addEventListener('click', function () { phrase.value = ''; dernierMotPhrase = { mot: '', t: 0 }; window.LSF_UI.toast('Phrase effacée'); });
    document.getElementById('phrase-copier').addEventListener('click', async function () {
      if (!phrase.value.trim()) { window.LSF_UI.toast('Rien à copier'); return; }
      window.LSF_UI.toast((await window.LSF_UI.copier(phrase.value)) ? 'Phrase copiée' : 'Copie impossible');
    });
    document.getElementById('phrase-ecouter').addEventListener('click', function () {
      if (!('speechSynthesis' in window)) { window.LSF_UI.toast('Synthèse vocale indisponible'); return; }
      if (!phrase.value.trim()) { window.LSF_UI.toast('Rien à lire'); return; }
      speechSynthesis.cancel(); var u = new SpeechSynthesisUtterance(phrase.value); u.lang = 'fr-FR'; speechSynthesis.speak(u);
    });

    document.querySelectorAll('.chip[data-etat]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        enCours = false;
        enPause = false;
        jeton++;
        libererStream();
        setEtat(chip.getAttribute('data-etat'));
      });
    });

    majBadgeSource(true);
    setEtat('idle');
    rendreHistorique();
  });
})();
