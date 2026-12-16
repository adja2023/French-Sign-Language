/* ============================================================
   donnees.js — vérification en direct du lexique embarqué :
   compte réel des entrées, vidéos, mots et lettres, et affiche
   le résultat dans la page Données.
   ============================================================ */
(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', async function () {
    var zone = document.getElementById('verif-lexique');
    if (!zone || !window.LSFService) { return; }

    var entrees = await window.LSFService.getDictionnaire();
    var avecVideo = entrees.filter(function (e) { return e.videos && e.videos.length; });
    var lettres = entrees.filter(function (e) { return e.lettre; });
    var motsRef = (window.LSF_MOTS_REFERENCE && window.LSF_MOTS_REFERENCE.mots) ? window.LSF_MOTS_REFERENCE.mots : [];
    var nbVideos = avecVideo.reduce(function (n, e) { return n + e.videos.length; }, 0);

    var spanV = document.getElementById('stat-videos');
    var spanM = document.getElementById('stat-mots');
    if (spanV) { spanV.textContent = nbVideos.toLocaleString('fr-FR'); }
    if (spanM) { spanM.textContent = (avecVideo.length).toLocaleString('fr-FR'); }

    zone.textContent = 'Lexique chargé : ' + entrees.length.toLocaleString('fr-FR') +
      ' fiches, dont ' + avecVideo.length.toLocaleString('fr-FR') + ' mots avec ' +
      nbVideos.toLocaleString('fr-FR') + ' vidéo(s) locale(s), ' + lettres.length +
      ' lettres d\u2019alphabet et ' + motsRef.length + ' vecteurs de référence pour le kNN.';
  });
})();
