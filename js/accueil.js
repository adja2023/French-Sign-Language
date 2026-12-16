/* ============================================================
   accueil.js — rotation calme d'une prédiction d'exemple (hero)
   C'est le seul mouvement autonome du site. Il est désactivé
   lorsque l'utilisateur préfère un mouvement réduit.
   ============================================================ */
(function () {
  'use strict';

  var EXEMPLES = [
    { mot: 'bonjour', confiance: 87, alt: 'merci · au revoir' },
    { mot: 'merci', confiance: 92, alt: 's\u2019il vous pla\u00eet · pardon' },
    { mot: 'au revoir', confiance: 78, alt: 'bonjour · merci' },
    { mot: 'aujourd\u2019hui', confiance: 71, alt: 'demain · matin' },
    { mot: 's\u2019il vous pla\u00eet', confiance: 64, alt: 'merci · pardon' }
  ];

  document.addEventListener('DOMContentLoaded', function () {
    var rotateur = document.querySelector('[data-rotator]');
    if (!rotateur) { return; }

    function applique(index) {
      var e = EXEMPLES[index % EXEMPLES.length];
      rotateur.querySelector('[data-rot-word]').textContent = e.mot;
      rotateur.querySelector('[data-rot-conf]').textContent = e.confiance + ' %';
      rotateur.querySelector('[data-rot-fill]').style.width = e.confiance + '%';
      rotateur.querySelector('[data-rot-alt]').textContent = 'Alternatives : ' + e.alt;
    }

    // Mouvement réduit : on garde le premier exemple, sans rotation.
    if (window.LSF_UI && window.LSF_UI.mouvementReduit()) {
      applique(0);
      return;
    }

    var i = 0;
    var timer = null;

    function suivant() {
      rotateur.classList.add('is-fading');
      window.setTimeout(function () {
        i = (i + 1) % EXEMPLES.length;
        applique(i);
        rotateur.classList.remove('is-fading');
      }, 360);
    }

    applique(0);
    timer = window.setInterval(suivant, 4500);

    // Pause quand l'onglet n'est pas visible.
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && timer) {
        window.clearInterval(timer);
        timer = null;
      } else if (!document.hidden && !timer) {
        timer = window.setInterval(suivant, 4500);
      }
    });
  });
})();
