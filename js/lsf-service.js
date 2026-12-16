/* ============================================================
   LSFService — couche de service de LSF AI (v1, données réelles)
   ------------------------------------------------------------
   Sources réelles branchées :
   - Dictionnaire : LSF_data (Hugging Face, licence MIT) —
     1 140 vidéos de signes LSF embarquées localement ;
   - Définitions françaises : instantané de l'API publique du
     Dico Elix (api.elix-lsf.fr) + recherche en ligne directe ;
   - Reconnaissance réelle : modèle alphabet LSF public
     (CodeEliott/lsf-alphabet, Apache-2.0) + kNN sur vecteurs de
     référence extraits de LSF_data (voir js/mots-reference.js).

   Ce qui reste SIMULÉ est signalé : mode démo, statistiques
   d'illustration, collecte (aucun serveur connecté). Chaque
   prédiction porte un champ `simule` : true (démo) / false (réel).

   POUR BRANCHER VOTRE PROPRE BACKEND (FastAPI) PLUS TARD :
   remplacer le corps des méthodes par des appels réseau, par
   exemple :

     async predict() {
       const r = await fetch('/api/predict', { method: 'POST' });
       return await r.json();
     }

   Les signatures (objets renvoyés) sont conçues pour rester
   identiques après le remplacement.
   ============================================================ */
(function (global) {
  'use strict';

  /* ---------- Utilitaires internes ---------- */
  const delay = (ms) => new Promise((r) => setTimeout(r, ms));
  const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
  const pick = (arr) => arr[randInt(0, arr.length - 1)];

  /* ---------- Lexique réel (généré par scripts/build_lexique.py) ---------- */
  const LEXIQUE = (global.LSF_LEXIQUE && global.LSF_LEXIQUE.entrees) ? global.LSF_LEXIQUE : null;
  const CATEGORIES = LEXIQUE ? LEXIQUE.categories.slice() : [
    { id: 'salutations', label: 'Salutations' },
    { id: 'politesse', label: 'Politesse' },
    { id: 'famille', label: 'Famille' },
    { id: 'temps', label: 'Temps' }
  ];

  /* ---------- Vocabulaire du mode démo / collecte (12 signes historiques) ---------- */
  const VOCABULAIRE = [
    { id: 'bonjour',        mot: 'bonjour',        categorie: 'salutations', dansModele: true },
    { id: 'au-revoir',      mot: 'au revoir',      categorie: 'salutations', dansModele: true },
    { id: 'bienvenue',      mot: 'bienvenue',      categorie: 'salutations', dansModele: true },
    { id: 'merci',          mot: 'merci',          categorie: 'politesse',   dansModele: true },
    { id: 's-il-vous-plait', mot: 's\u2019il vous pla\u00eet', categorie: 'politesse', dansModele: true },
    { id: 'pardon',         mot: 'pardon',         categorie: 'politesse',   dansModele: true },
    { id: 'famille',        mot: 'famille',        categorie: 'famille',     dansModele: true },
    { id: 'mere',           mot: 'm\u00e8re',      categorie: 'famille',     dansModele: true },
    { id: 'pere',           mot: 'p\u00e8re',      categorie: 'famille',     dansModele: true },
    { id: 'aujourd-hui',    mot: 'aujourd\u2019hui', categorie: 'temps',     dansModele: true },
    { id: 'demain',         mot: 'demain',         categorie: 'temps',       dansModele: true },
    { id: 'matin',          mot: 'matin',          categorie: 'temps',       dansModele: true }
  ];

  /* ---------- Dictionnaire réel : fiches enrichies pour le mode démo ---------- */
  const DESCRIPTIONS = {
    'bonjour': 'Salutation classique utilisée pour saluer quelqu\u2019un dans la journée.',
    'au-revoir': 'Formule de congé utilisée en quittant quelqu\u2019un.',
    'bienvenue': 'Mot employé pour accueillir quelqu\u2019un.',
    'merci': 'Expression de gratitude envers quelqu\u2019un.',
    's-il-vous-plait': 'Formule de politesse pour formuler une demande.',
    'pardon': 'Formule pour présenter ses excuses ou demander à quelqu\u2019un de répéter.',
    'famille': 'Ensemble des personnes liées par des liens de parenté.',
    'mere': 'Parent féminin ; personne qui a des enfants.',
    'pere': 'Parent masculin ; personne qui a des enfants.',
    'aujourd-hui': 'Le jour présent, la journée en cours.',
    'demain': 'Le jour qui suit le jour présent.',
    'matin': 'Première partie de la journée, qui va du lever au midi.',
    'soeur': 'Personne qui partage au moins un parent avec une autre.',
    'soir': 'Fin de la journée, à partir de la fin de l\u2019après-midi.'
  };

  /* ---------- Progression de collecte (valeurs d'exemple, en mémoire uniquement) ---------- */
  const PROGRESSION_INITIALE = {
    'bonjour': 30, 'au-revoir': 22, 'bienvenue': 18, 'merci': 26,
    's-il-vous-plait': 12, 'pardon': 9, 'famille': 7, 'mere': 4,
    'pere': 3, 'aujourd-hui': 11, 'demain': 6, 'matin': 2
  };
  let progression = Object.assign({}, PROGRESSION_INITIALE);

  /* ---------- Définitions courtes ---------- */
  function getDefinition(motOuId) {
    const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (LEXIQUE) {
      const e = LEXIQUE.entrees.find((x) => x.id === motOuId || norm(x.mot) === norm(motOuId));
      if (e && e.elix && e.elix.definition) { return e.elix.definition; }
      if (e && DESCRIPTIONS[e.id]) { return DESCRIPTIONS[e.id]; }
      if (e) { return 'Signe documenté dans le lexique LSF (' + e.collections.join(', ') + ').'; }
    }
    return DESCRIPTIONS[motOuId] || 'Signe du vocabulaire du prototype.';
  }

  /* ---------- Vocabulaire de collecte : 12 signes + mots de référence réels ---------- */
  function vocabulaireCollecte() {
    const base = VOCABULAIRE.slice();
    const refs = (global.LSF_MOTS_REFERENCE && global.LSF_MOTS_REFERENCE.mots) || [];
    refs.forEach((r) => {
      if (!base.some((b) => b.id === r.id)) {
        base.push({ id: r.id, mot: r.mot, categorie: 'vocabulaire', dansModele: true, reference: true });
      }
    });
    return base;
  }

  /* ---------- Scénarios scriptés pour la page « avec le modèle » ---------- */
  const SCRIPT_MODELE = [
    { mot: 'bonjour', confiance: 92, latenceMs: 38,
      hypotheses: [ ['bonjour', 92], ['au revoir', 5], ['merci', 3] ] },
    { mot: null, confiance: 47, latenceMs: 41,
      hypotheses: [ ['s\u2019il vous pla\u00eet', 47], ['merci', 31], ['pardon', 22] ] },
    { mot: 'merci', confiance: 76, latenceMs: 35,
      hypotheses: [ ['merci', 76], ['s\u2019il vous pla\u00eet', 15], ['bonjour', 9] ] },
    { mot: 'au revoir', confiance: 88, latenceMs: 34,
      hypotheses: [ ['au revoir', 88], ['bonjour', 8], ['merci', 4] ] },
    { mot: null, confiance: 54, latenceMs: 44,
      hypotheses: [ ['aujourd\u2019hui', 54], ['demain', 29], ['matin', 17] ] }
  ];

  /* ============================================================
     API publique — chaque méthode renvoie une Promesse afin de
     se comporter comme un futur appel réseau vers FastAPI.
     ============================================================ */
  const LSFService = {

    /** Informations sur le modèle réel embarqué (alphabet + mots de référence). */
    async getModeleInfo() {
      await delay(80);
      const nbMots = (global.LSF_MOTS_REFERENCE && global.LSF_MOTS_REFERENCE.mots) ? global.LSF_MOTS_REFERENCE.mots.length : 0;
      return {
        nom: 'LSF AI v1 — reconnaissance réelle',
        entree: 'Points de repère MediaPipe (21 par main, jusqu\u2019à 2 mains)',
        classes: 26 + nbMots,
        alphabet: { classes: 26, source: 'Modèle public CodeEliott/lsf-alphabet (Apache-2.0)', reference: '93 % sur 5 signeurs jamais vus' },
        mots: { classes: nbMots, methode: 'kNN sur vecteurs de référence LSF_data', limite: '1 exemple par signe' },
        regleIncertitude: 0.6, // sous 60 % de confiance, afficher « Signe incertain »
        statut: 'Inférence réelle dans le navigateur'
      };
    },

    /** Liste du vocabulaire de collecte (12 signes + mots de référence). */
    async getVocabulaire() {
      await delay(80);
      return vocabulaireCollecte();
    },

    /** Catégories du dictionnaire (générées à partir du lexique réel). */
    async getCategories() {
      await delay(60);
      return CATEGORIES;
    },

    /** Fiches du dictionnaire réel (1 100+ signes avec vidéo locale). */
    async getDictionnaire() {
      await delay(100);
      if (!LEXIQUE) { return []; }
      return LEXIQUE.entrees.map((e) => Object.assign({}, e, {
        description: (e.elix && e.elix.definition) || DESCRIPTIONS[e.id] || 'Signe documenté dans le lexique LSF.',
        dansModele: Boolean(e.dansModele),
        related: null // calculé dynamiquement par la page dictionnaire
      }));
    },

    /** Prédiction SIMULÉE (mode démo uniquement). */
    async predict() {
      await delay(randInt(350, 900));
      const vocab = VOCABULAIRE;
      const choisie = pick(vocab);
      const incertain = Math.random() < 0.18;
      const confiance = incertain ? randInt(42, 58) : randInt(61, 97);

      const autres = vocab.filter((v) => v.id !== choisie.id);
      const h2 = pick(autres);
      let h3 = pick(autres.filter((v) => v.id !== h2.id) || autres);
      if (!h3) { h3 = h2; }
      const reste = 100 - confiance;
      const c2 = Math.round(reste * (0.3 + Math.random() * 0.5));
      const c3 = Math.max(0, reste - c2);

      return {
        mot: choisie.mot,
        motId: choisie.id,
        categorie: choisie.categorie,
        signification: getDefinition(choisie.id),
        confiance: confiance,
        hypotheses: [
          { mot: choisie.mot, confiance: confiance },
          { mot: h2.mot, confiance: c2 },
          { mot: h3.mot, confiance: c3 }
        ],
        latenceMs: randInt(28, 46),
        incertain: confiance < 60,
        simule: true // mode démo : aucune caméra, aucune inférence réelle
      };
    },

    /** Prédictions scriptées pour la page « Reconnaissance avec le modèle ». */
    async getPredictionScriptee(index) {
      await delay(randInt(250, 550));
      const base = SCRIPT_MODELE[index % SCRIPT_MODELE.length];
      return Object.assign({}, base, {
        signification: base.mot ? getDefinition(base.mot) : 'La confiance du meilleur candidat est sous 60 %.',
        hypotheses: base.hypotheses.map((h) => ({ mot: h[0], confiance: h[1] })),
        incertain: base.mot === null,
        simule: true
      });
    },

    /** Recherche en ligne dans le Dico Elix (27 904 signes) — nécessite Internet. */
    async rechercherElix(terme) {
      const q = String(terme || '').trim();
      if (!q) { return { ok: false, enLigne: false, resultats: [] }; }
      try {
        const r = await fetch('https://api.elix-lsf.fr/words?q=' + encodeURIComponent(q), { headers: { 'Accept': 'application/json' } });
        if (!r.ok) { throw new Error('HTTP ' + r.status); }
        const data = await r.json();
        const resultats = [];
        (data.data || []).forEach((w) => {
          (w.meanings || []).forEach((m) => {
            const videos = (m.wordSigns || []).slice(0, 2);
            resultats.push({
              mot: w.name,
              typologie: w.typology || '',
              definition: m.definition || null,
              videos: videos.map((v) => ({ video: v.uri, image: v.image, auteur: v.author })),
              page: 'https://dico.elix-lsf.fr/dictionnaire/' + encodeURIComponent(w.name)
            });
          });
        });
        return { ok: true, enLigne: true, total: data.total || resultats.length, resultats: resultats.slice(0, 12) };
      } catch (e) {
        return { ok: false, enLigne: false, resultats: [], erreur: String(e && e.message || e) };
      }
    },

    /** Progression de collecte par signe (n / 30) — mémoire locale uniquement. */
    async getProgression() {
      await delay(60);
      return Object.assign({}, progression);
    },

    /** Enregistre une prise supplémentaire pour un signe (simulation locale). */
    async ajouterPrise(signeId) {
      await delay(150);
      if (!(signeId in progression)) { progression[signeId] = 0; }
      progression[signeId] = Math.min(30, progression[signeId] + 1);
      return { ok: true, n: progression[signeId], cible: 30 };
    },

    /** Envoi d'une session de collecte — SIMULÉ : aucun serveur n'est connecté. */
    async envoyerSession(nbPrises) {
      await delay(700);
      return {
        statut: 'simule',
        message: 'Envoi simulé : ce prototype n\u2019est pas connecté à un serveur de collecte.'
      };
    },

    /** Suppression des données locales de collecte (aucune donnée n'a quitté l'appareil). */
    async supprimerDonnees() {
      await delay(300);
      progression = {};
      Object.keys(PROGRESSION_INITIALE).forEach((k) => { progression[k] = 0; });
      vocabulaireCollecte().forEach((v) => { if (!(v.id in progression)) { progression[v.id] = 0; } });
      return { ok: true, message: 'Données locales supprimées.' };
    },

    /** Réinitialise la progression d'exemple (rechargement de la page). */
    reinitialiserProgression() {
      progression = Object.assign({}, PROGRESSION_INITIALE);
      vocabulaireCollecte().forEach((v) => { if (!(v.id in progression)) { progression[v.id] = 0; } });
    }
  };

  global.LSFService = LSFService;
})(window);
