/* ============================================================
   lsf-hands.js — reconnaissance RÉELLE dans le navigateur
   ------------------------------------------------------------
   Pipeline : flux caméra → MediaPipe HandLandmarker (wasm local,
   repli CDN) → 60 features par main (modèle alphabet) →
   1. modèle alphabet LSF public (CodeEliott/lsf-alphabet,
      Apache-2.0) : 26 probabilités softmax ;
   2. kNN cosinus sur les vecteurs de référence extraits de
      LSF_data (js/mots-reference.js) : mots courants.

   L'image reste sur l'appareil : aucune trame n'est envoyée.
   Sous 60 % de confiance, l'interface affiche « Signe incertain »
   (même règle qu'en mode démo).
   ============================================================ */
(function (global) {
  'use strict';

  var landmarker = null;
  var chargementEnCours = null;
  var LIENS = [
    { wasm: './js/mediapipe-wasm', modele: './js/mediapipe-wasm/hand_landmarker.task', bundle: './js/mediapipe-wasm/vision_bundle.mjs', origine: 'local' },
    { wasm: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm', modele: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task', bundle: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs', origine: 'CDN' }
  ];

  /* ---------- Chargement du détecteur de mains ---------- */
  async function chargerLandmarker(surEtape) {
    if (landmarker) { return landmarker; }
    if (chargementEnCours) { return chargementEnCours; }
    chargementEnCours = (async function () {
      for (var i = 0; i < LIENS.length; i++) {
        var lien = LIENS[i];
        try {
          if (surEtape) { surEtape('Chargement du suivi des mains (' + lien.origine + ')…'); }
          var vision = await import(/* webpackIgnore: true */ new URL(lien.bundle, document.baseURI).href);
          var FilesetResolver = vision.FilesetResolver;
          var HandLandmarker = vision.HandLandmarker;
          var fileset = await FilesetResolver.forVisionTasks(lien.wasm);
          if (surEtape) { surEtape('Chargement du modèle de points de repère…'); }
          landmarker = await HandLandmarker.createFromOptions(fileset, {
            runningMode: 'VIDEO',
            numHands: 2,
            baseOptions: { modelAssetPath: lien.modele }
          });
          return landmarker;
        } catch (e) {
          if (i === LIENS.length - 1) {
            chargementEnCours = null;
            throw new Error('Chargement du suivi des mains impossible (hors ligne ?) : ' + (e && e.message || e));
          }
        }
      }
    })();
    return chargementEnCours;
  }

  function estCharge() { return Boolean(landmarker); }

  /* ---------- Analyse d'une trame ---------- */
  var historiqueFeatures = [];   // lissage temporel pour le kNN
  var historiqueLettres = [];    // lissage des probabilités de l'alphabet
  var REF = null;                // vecteurs de référence (mots)
  var historiqueTop = [];        // stabilité temporelle : même résultat sur ≥ 5 des 8 dernières trames

  function refMots() {
    if (!REF) {
      REF = (global.LSF_MOTS_REFERENCE && global.LSF_MOTS_REFERENCE.mots) ? global.LSF_MOTS_REFERENCE.mots : [];
    }
    return REF;
  }

  function cosinus(a, b) {
    var dot = 0, na = 0, nb = 0;
    for (var i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
    if (!na || !nb) { return 0; }
    return dot / (Math.sqrt(na) * Math.sqrt(nb));
  }

  function reinitialiserLissage() {
    historiqueFeatures = [];
    historiqueLettres = [];
  }

  /* Compare la main courante aux références de mots (kNN cosinus). */
  function meilleurMot(vecteur) {
    var refs = refMots();
    if (!refs.length) { return null; }
    var meilleur = null, second = -1;
    for (var i = 0; i < refs.length; i++) {
      var score = cosinus(vecteur, refs[i].vecteur);
      if (!meilleur || score > meilleur.score) {
        if (meilleur) { second = meilleur.score; }
        meilleur = { mot: refs[i].mot, motId: refs[i].id, score: score };
      } else if (score > second) { second = score; }
    }
    if (meilleur) {
      /* La similarité cosinus n'est PAS une probabilité : on la plafonne à 85 %
         et on exige une marge sur le 2e candidat (voir REVIEW.md). */
      meilleur.marge = meilleur.score - Math.max(second, 0);
      meilleur.confiance = Math.min(85, Math.round(Math.max(0, Math.min(1, meilleur.score)) * 100));
    }
    return meilleur;
  }

  /**
   * Analyse une trame détectée par MediaPipe.
   * @param {Array} mains  tableaux de 21 points normalisés (MediaPipe)
   * @param {number} aspect largeur/hauteur de la vidéo
   * @returns {object|null} prédiction (même forme que LSFService.predict)
   */
  function analyser(mains, aspect) {
    var A = global.LSF_ALPHABET;
    if (!A || !mains || !mains.length) { return null; }
    var main = A.mainSigneuse(mains);
    if (!main) { return null; }

    var features = A.features(main, aspect, false);
    if (historiqueFeatures.length >= 6) { historiqueFeatures.shift(); }
    historiqueFeatures.push(features);
    if (global.LSFPerso) { global.LSFPerso.pousser(features, performance.now()); }

    /* 1. Alphabet : probabilités lissées sur 8 trames */
    var probs = A.predict(features);
    if (historiqueLettres.length >= 8) { historiqueLettres.shift(); }
    historiqueLettres.push(probs);
    var lisses = probs.map(function (_, i) {
      var s = 0;
      historiqueLettres.forEach(function (p) { s += p[i]; });
      return s / historiqueLettres.length;
    });
    var lettresTriees = A.lettres.map(function (l, i) { return { lettre: l, score: lisses[i] }; })
      .sort(function (a, b) { return b.score - a.score; });
    var lettreTop = lettresTriees[0];
    var lettre = {
      lettre: lettreTop.lettre.toUpperCase(),
      score: lettreTop.score,
      confiance: Math.round(lettreTop.score * 100)
    };

    /* 2. Mots : kNN sur la moyenne temporelle des features */
    var moyenne = historiqueFeatures[0].map(function (_, i) {
      var s = 0;
      historiqueFeatures.forEach(function (v) { s += v[i]; });
      return s / historiqueFeatures.length;
    });
    var mot = meilleurMot(moyenne);

    /* 3. Fusion : meilleur candidat entre lettre et mot */
    var candidats = [];
    if (lettre && lettre.confiance >= 35 && global.LSFHands.reglages.alphabet) {
      candidats.push({ type: 'alphabet', label: lettre.lettre, confiance: lettre.confiance, score: lettre.score });
    }
    if (mot && mot.score >= 0.9 && mot.marge >= 0.02 && global.LSFHands.reglages.motsExperimentaux) {
      candidats.push({ type: 'mot', label: mot.mot, motId: mot.motId, confiance: mot.confiance, score: mot.score, experimental: true });
    }
    candidats.sort(function (a, b) { return b.confiance - a.confiance; });
    var perso = (global.LSFPerso && global.LSFPerso.prete()) ? global.LSFPerso.comparer() : null;
    if (perso) { candidats.unshift({ type: 'perso', label: perso.mot, motId: perso.signeId, confiance: perso.confiance, score: perso.confiance / 100 }); }

    var top = candidats[0] || null;
    if (historiqueTop.length >= 8) { historiqueTop.shift(); }
    historiqueTop.push(top ? top.label : null);
    var stable = top && (top.type === 'perso'
      ? historiqueTop.length >= 2 && historiqueTop[historiqueTop.length - 2] === top.label      /* DTW intègre déjà 1-2 s de mouvement */
      : historiqueTop.length >= 5 && historiqueTop.filter(function (l) { return l === top.label; }).length >= 5);
    return {
      mainDetectee: true,
      lettre: lettre,
      mot: mot,
      candidats: candidats.slice(0, 3),
      top: top,
      incertain: top ? (top.confiance < 60 || !stable) : true,
      simule: false
    };
  }

  /* ---------- Dessin du squelette sur un canvas ---------- */
  function dessiner(canvas, video, main) {
    var ctx = canvas.getContext('2d');
    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!main) { return; }
    var A = global.LSF_ALPHABET;
    ctx.strokeStyle = '#7FD1B9';
    ctx.lineWidth = Math.max(2, canvas.width / 220);
    ctx.lineCap = 'round';
    A.os.forEach(function (os) {
      ctx.beginPath();
      os.forEach(function (i, n) {
        var p = main[i];
        if (n === 0) { ctx.moveTo(p.x * canvas.width, p.y * canvas.height); }
        else { ctx.lineTo(p.x * canvas.width, p.y * canvas.height); }
      });
      ctx.stroke();
    });
    ctx.fillStyle = '#EAF6FF';
    main.forEach(function (p) {
      ctx.beginPath();
      ctx.arc(p.x * canvas.width, p.y * canvas.height, Math.max(2.5, canvas.width / 210), 0, Math.PI * 2);
      ctx.fill();
    });
  }

  global.LSFHands = {
    reglages: { alphabet: true, motsExperimentaux: false },   /* modifiables depuis la page Reconnaissance */
    chargerLandmarker: chargerLandmarker,
    estCharge: estCharge,
    analyser: analyser,
    dessiner: dessiner,
    reinitialiserLissage: reinitialiserLissage
  };
})(window);
