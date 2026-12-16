/* ============================================================
   modele.js — page « Reconnaissance avec le modèle »
   État final simulé. Aucun mouvement autonome : le panneau ne
   change que lorsque l'utilisateur clique sur « Simuler une
   nouvelle prédiction » (mouvement en réponse à un clic).
   ============================================================ */
(function () {
  'use strict';

  var index = 0;
  var definitions = {
    'bonjour': 'Salutation classique utilisée pour saluer quelqu\u2019un dans la journée.',
    'au revoir': 'Formule de congé utilisée en quittant quelqu\u2019un.',
    'bienvenue': 'Mot employé pour accueillir quelqu\u2019un.',
    'merci': 'Expression de gratitude envers quelqu\u2019un.',
    's\u2019il vous pla\u00eet': 'Formule de politesse pour formuler une demande.',
    'pardon': 'Formule pour présenter ses excuses ou demander de répéter.',
    'famille': 'Ensemble des personnes liées par des liens de parenté.',
    'm\u00e8re': 'Parent féminin ; personne qui a des enfants.',
    'p\u00e8re': 'Parent masculin ; personne qui a des enfants.',
    'aujourd\u2019hui': 'Le jour présent, la journée en cours.',
    'demain': 'Le jour qui suit le jour présent.',
    'matin': 'Première partie de la journée.'
  };

  var motEl = document.getElementById('mot-predit');
  var signifEl = document.getElementById('mot-signification');
  var barre = document.getElementById('barre-confiance');
  var barreFill = document.getElementById('barre-confiance-fill');
  var confianceValeur = document.getElementById('confiance-valeur');
  var badgeIncertain = document.getElementById('badge-incertain');
  var latenceValeur = document.getElementById('latence-valeur');
  var btnSimuler = document.getElementById('btn-simuler');

  var hyp = [
    { mot: document.getElementById('hyp1-mot'), conf: document.getElementById('hyp1-conf'), barre: document.getElementById('hyp1-barre') },
    { mot: document.getElementById('hyp2-mot'), conf: document.getElementById('hyp2-conf'), barre: document.getElementById('hyp2-barre') },
    { mot: document.getElementById('hyp3-mot'), conf: document.getElementById('hyp3-conf'), barre: document.getElementById('hyp3-barre') }
  ];

  function rendre(pred) {
    if (pred.incertain) {
      motEl.textContent = 'Signe incertain';
      motEl.classList.add('result-word--uncertain');
      signifEl.textContent = 'La confiance du meilleur candidat est sous 60 % : aucun mot n\u2019est affiché. La règle d\u2019incertitude protège contre les faux positifs.';
      badgeIncertain.hidden = false;
    } else {
      motEl.textContent = pred.mot;
      motEl.classList.remove('result-word--uncertain');
      signifEl.textContent = definitions[pred.mot] || 'Signe du vocabulaire du modèle v0.';
      badgeIncertain.hidden = true;
    }
    barreFill.style.width = pred.confiance + '%';
    barre.setAttribute('aria-valuenow', String(pred.confiance));
    confianceValeur.textContent = pred.confiance + ' %';
    latenceValeur.textContent = pred.latenceMs + ' ms';

    pred.hypotheses.forEach(function (h, i) {
      if (!hyp[i]) { return; }
      hyp[i].mot.textContent = h.mot;
      hyp[i].conf.textContent = h.confiance + ' %';
      hyp[i].barre.style.width = h.confiance + '%';
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (!btnSimuler) { return; }
    btnSimuler.addEventListener('click', async function () {
      btnSimuler.disabled = true;
      try {
        var pred = await window.LSFService.getPredictionScriptee(index);
        index++;
        rendre(pred);
      } finally {
        btnSimuler.disabled = false;
      }
    });
  });
})();
