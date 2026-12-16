/* ============================================================
   Traducteur — texte → LSF (mot à mot, illustratif) et signes simulés → texte.
   Texte → LSF : les cartes affichent les VRAIES vidéos du lexique
   LSF_data (MIT), avec repli sur les vidéos en ligne du Dico Elix.
   LSF → texte : la saisie des signes reste simulée (aucun modèle
   de traduction de phrases dans ce prototype).
   ============================================================ */
(function () {
  'use strict';
  var UI = window.LSF_UI;
  var $ = function (s) { return document.querySelector(s); };
  var KEY = 'lsf_traducteur_hist';
  var ARTICLES = ['le', 'la', 'les', 'l', 'un', 'une', 'des', 'du', 'de'];
  var vocab = [];
  var jetonLecture = 0;
  var hist = [];

  /* ---------- Onglets ---------- */
  var tabs = [$('#tab-t2s'), $('#tab-s2t')];
  var panels = [$('#panel-t2s'), $('#panel-s2t')];
  function choisir(i) {
    tabs.forEach(function (t, k) {
      t.setAttribute('aria-selected', String(k === i));
      t.tabIndex = k === i ? 0 : -1;
      panels[k].hidden = k !== i;
    });
    jetonLecture++; // arrête une lecture en cours
    majBoutonLecture(false);
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { choisir(i); });
    t.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        var n = (i + 1) % 2; choisir(n); tabs[n].focus();
      }
    });
  });

  /* ---------- Historique (localStorage, avec garde-fous) ---------- */
  function chargerHist() { try { hist = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { hist = []; } }
  function sauverHist() { try { localStorage.setItem(KEY, JSON.stringify(hist)); } catch (e) { /* stockage indisponible */ } }
  function heure() { return new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); }
  function ajouterHist(sens, texte) {
    if (!texte) { return; }
    hist.unshift({ sens: sens, texte: texte, heure: heure() });
    hist = hist.slice(0, 10);
    sauverHist(); rendreHist();
  }
  function rendreHist() {
    var ul = $('#hist-list'); ul.innerHTML = '';
    hist.forEach(function (h) {
      var li = document.createElement('li');
      var g = document.createElement('span');
      var s = document.createElement('em'); s.textContent = h.sens + ' · ';
      g.appendChild(s); g.appendChild(document.createTextNode(h.texte));
      var t = document.createElement('time'); t.textContent = h.heure;
      li.appendChild(g); li.appendChild(t); ul.appendChild(li);
    });
    $('#hist-empty').hidden = hist.length > 0;
  }
  $('#hist-clear').addEventListener('click', function () {
    if (!hist.length) { UI.toast('L\u2019historique est déjà vide'); return; }
    UI.confirmer({ titre: 'Vider l\u2019historique ?', texte: 'Les traductions de démonstration enregistrées sur cet appareil seront supprimées.', libelleConfirmer: 'Vider' })
      .then(function (ok) { if (ok) { hist = []; sauverHist(); rendreHist(); UI.toast('Historique vidé'); } });
  });

  /* ---------- Texte → LSF ---------- */
  function norm(s) {
    return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[\u2019']/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function traduire(texte) {
    var map = {}; vocab.forEach(function (v) { map[norm(v.mot)] = v; });
    var toks = norm(texte).split(' ').filter(Boolean), out = [], i = 0;
    while (i < toks.length) {
      var trouve = null, len = 0;
      for (var n = Math.min(4, toks.length - i); n >= 1; n--) {
        var k = toks.slice(i, i + n).join(' ');
        if (map[k]) { trouve = map[k]; len = n; break; }
      }
      if (trouve) { out.push({ type: trouve.video ? 'video' : (trouve.elixVideo ? 'elix' : 'lien'), mot: trouve.mot, entree: trouve }); i += len; }
      else if (ARTICLES.indexOf(toks[i]) > -1) { out.push({ type: 'article', mot: toks[i] }); i++; }
      else { out.push({ type: 'absent', mot: toks[i] }); i++; }
    }
    return out;
  }
  function carte(item) {
    var li = document.createElement('li');
    var avecVideo = item.type === 'video' || item.type === 'elix';
    li.className = 'sign-card' + (item.type === 'absent' ? ' sign-card--missing' : item.type === 'article' ? ' sign-card--article' : '');
    var st = document.createElement('div'); st.className = 'sign-card__stage' + (avecVideo ? ' sign-card__stage--video' : '');
    if (avecVideo) {
      var v = document.createElement('video');
      v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'metadata';
      if (item.type === 'video') {
        v.src = item.entree.video;
        v.setAttribute('aria-label', 'Vidéo du signe ' + item.mot);
      } else {
        v.src = item.entree.elixVideo;
        v.poster = item.entree.elixImage || '';
        v.setAttribute('aria-label', 'Vidéo Elix du signe ' + item.mot);
      }
      st.appendChild(v);
    } else {
      st.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#' + (item.type === 'lien' ? 'i-external' : 'i-info') + '"></use></svg>';
    }
    var w = document.createElement('strong'); w.textContent = item.mot;
    var l = document.createElement('small');
    l.textContent =
      item.type === 'video' ? 'Vidéo du lexique' :
      item.type === 'elix' ? 'Vidéo Elix (en ligne)' :
      item.type === 'lien' ? 'Vidéo : voir la fiche Elix' :
      item.type === 'article' ? 'Article ignoré (illustratif)' :
      'Signe non disponible';
    li.appendChild(st); li.appendChild(w); li.appendChild(l);
    if (item.type === 'lien' && item.entree && item.entree.elixPage) {
      var a = document.createElement('a');
      a.href = item.entree.elixPage; a.target = '_blank'; a.rel = 'noopener';
      a.className = 'sign-card__link';
      a.textContent = 'Ouvrir Elix';
      li.appendChild(a);
    }
    return li;
  }
  var resultat = [];
  function lancerTraduction() {
    var texte = $('#texte-entree').value.trim();
    var zone = $('#t2s-result');
    jetonLecture++; majBoutonLecture(false);
    if (!texte) {
      zone.innerHTML = '<p class="muted tr-empty">Rien à traduire : saisissez un mot ou une phrase.</p>';
      $('#t2s-play-row').hidden = true; UI.toast('Le champ est vide'); return;
    }
    if (!vocab.length) { UI.toast('Vocabulaire en cours de chargement…'); return; }
    resultat = traduire(texte);
    var ol = document.createElement('ol'); ol.className = 'sign-track'; ol.setAttribute('aria-label', 'Séquence de signes');
    resultat.forEach(function (r) { ol.appendChild(carte(r)); });
    zone.innerHTML = ''; zone.appendChild(ol);
    var ok = resultat.filter(function (r) { return r.type === 'video' || r.type === 'elix'; }).length;
    var lien = resultat.filter(function (r) { return r.type === 'lien'; }).length;
    var abs = resultat.filter(function (r) { return r.type === 'absent'; }).length;
    var parties = [ok + ' mot(s) avec vidéo'];
    if (lien) { parties.push(lien + ' à voir sur Elix'); }
    if (abs) { parties.push(abs + ' sans signe disponible'); }
    $('#t2s-summary').textContent = parties.join(', ') + '. Mot à mot, non fiable.';
    $('#t2s-play-row').hidden = ok === 0;
    if (ok === 0) { UI.toast('Aucun mot avec vidéo trouvé dans le lexique'); }
    else { UI.toast('Traduction prête — vidéos réelles du lexique'); ajouterHist('Texte → LSF', texte); }
  }
  $('#t2s-go').addEventListener('click', lancerTraduction);
  $('#texte-entree').addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { lancerTraduction(); } });
  $('#t2s-exemple').addEventListener('click', function () {
    var mots = vocab.filter(function (v) { return v.video; }).slice(0, 3).map(function (v) { return v.mot; });
    $('#texte-entree').value = (mots.length ? mots.join(', ') : 'bonjour, merci') + ' demain'; lancerTraduction();
  });
  $('#t2s-clear').addEventListener('click', function () {
    $('#texte-entree').value = ''; jetonLecture++; majBoutonLecture(false);
    $('#t2s-result').innerHTML = '<p class="muted tr-empty">Saisissez du texte puis appuyez sur « Traduire ».</p>';
    $('#t2s-play-row').hidden = true; UI.toast('Texte effacé');
  });

  /* ---------- Lecture de la séquence : joue les vidéos l'une après l'autre ---------- */
  function majBoutonLecture(enCours) {
    var b = $('#t2s-play'); if (!b) { return; }
    b.querySelector('span').textContent = enCours ? 'Arrêter' : 'Lire la séquence';
    b.dataset.etat = enCours ? 'lecture' : '';
  }
  function attendre(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  $('#t2s-play').addEventListener('click', async function () {
    if (this.dataset.etat === 'lecture') { jetonLecture++; majBoutonLecture(false); return; }
    var mon = ++jetonLecture;
    var cartes = [].slice.call(document.querySelectorAll('#t2s-result .sign-card'));
    majBoutonLecture(true);
    for (var i = 0; i < cartes.length; i++) {
      if (jetonLecture !== mon) { break; }
      if (resultat[i].type !== 'video' && resultat[i].type !== 'elix') { continue; }
      cartes[i].classList.add('is-active');
      var v = cartes[i].querySelector('video');
      if (v) {
        try {
          v.currentTime = 0;
          await v.play();
          await attendre(1600);
          v.pause();
        } catch (e) { await attendre(400); }
      } else {
        await attendre(1000);
      }
      cartes[i].classList.remove('is-active');
    }
    cartes.forEach(function (c) { c.classList.remove('is-active'); });
    cartes.forEach(function (c) { var v = c.querySelector('video'); if (v) { v.pause(); } });
    if (jetonLecture === mon) { majBoutonLecture(false); }
  });

  /* ---------- LSF → texte ---------- */
  var phrase = $('#phrase');
  function mots() { return phrase.value.trim().split(/\s+/).filter(Boolean); }
  $('#s2t-sim').addEventListener('click', async function () {
    var b = this, lib = b.querySelector('span');
    b.disabled = true; b.setAttribute('aria-busy', 'true'); lib.textContent = 'Analyse…';
    try {
      var p = await window.LSFService.predict();
      if (p.incertain) {
        $('#s2t-info').textContent = 'Signe incertain (' + p.confiance + ' %, simulé) : non ajouté à la phrase.';
        UI.toast('Signe incertain — non ajouté');
      } else {
        phrase.value = (phrase.value.trim() + ' ' + p.mot).trim();
        $('#s2t-info').textContent = 'Dernier signe : ' + p.mot + ' · ' + p.confiance + ' % (valeur simulée)';
      }
    } catch (e) { UI.toast('La simulation a échoué, réessayez'); }
    b.disabled = false; b.removeAttribute('aria-busy'); lib.textContent = 'Simuler un signe';
  });
  $('#s2t-speak').addEventListener('click', function () {
    if (!('speechSynthesis' in window)) { UI.toast('Synthèse vocale indisponible sur ce navigateur'); return; }
    if (!phrase.value.trim()) { UI.toast('Rien à lire : la phrase est vide'); return; }
    speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(phrase.value); u.lang = 'fr-FR';
    var v = speechSynthesis.getVoices().filter(function (x) { return x.lang.indexOf('fr') === 0; })[0];
    if (v) { u.voice = v; }
    speechSynthesis.speak(u); UI.toast('Lecture en cours');
  });
  $('#s2t-copy').addEventListener('click', async function () {
    if (!phrase.value.trim()) { UI.toast('Rien à copier'); return; }
    UI.toast((await UI.copier(phrase.value)) ? 'Texte copié' : 'Copie impossible : copiez manuellement');
  });
  $('#s2t-save').addEventListener('click', function () {
    if (!phrase.value.trim()) { UI.toast('Rien à enregistrer'); return; }
    ajouterHist('LSF → texte', phrase.value.trim()); UI.toast('Enregistré dans l\u2019historique');
  });
  $('#s2t-del').addEventListener('click', function () {
    var m = mots(); if (!m.length) { UI.toast('Aucun mot à retirer'); return; }
    m.pop(); phrase.value = m.join(' '); UI.toast('Dernier mot retiré');
  });
  $('#s2t-clear').addEventListener('click', function () {
    if (!phrase.value) { UI.toast('La phrase est déjà vide'); return; }
    phrase.value = ''; $('#s2t-info').textContent = 'Aucun signe reçu pour l\u2019instant.'; UI.toast('Phrase effacée');
  });
  var fixRow = $('#fix-row'), fixInput = $('#fix-input');
  $('#s2t-fix').addEventListener('click', function () {
    var m = mots(); if (!m.length) { UI.toast('Aucun mot à corriger'); return; }
    fixInput.value = m[m.length - 1]; fixRow.hidden = false; fixInput.focus(); fixInput.select();
  });
  fixRow.addEventListener('submit', function (e) {
    e.preventDefault();
    var m = mots(), nv = fixInput.value.trim();
    if (!nv) { UI.toast('Saisissez le mot corrigé'); return; }
    m[m.length - 1] = nv; phrase.value = m.join(' '); fixRow.hidden = true; UI.toast('Mot corrigé');
  });
  $('#fix-cancel').addEventListener('click', function () { fixRow.hidden = true; });

  /* ---------- Démarrage ---------- */
  chargerHist(); rendreHist();
  $('#t2s-go').disabled = true;
  /* Préselection : mot envoyé depuis la reconnaissance ? */
  try {
    var pre = new URLSearchParams(location.search).get('mot');
    if (pre && $('#texte-entree')) { $('#texte-entree').value = pre; }
  } catch (e) { /* URLSearchParams indisponible */ }

  window.LSFService.getDictionnaire().then(function (lexique) {
    /* Vocabulaire du traducteur : fiches du lexique, enrichies des
       champs vidéo plats utilisés par traduire()/carte(). */
    vocab = lexique.filter(function (e) { return e.videos && e.videos.length; })
      .map(function (e) {
        return {
          id: e.id, mot: e.mot,
          video: e.videos[0].fichier,
          elixVideo: (e.elix && e.elix.signes && e.elix.signes[0]) ? e.elix.signes[0].video : null,
          elixImage: (e.elix && e.elix.signes && e.elix.signes[0]) ? e.elix.signes[0].image : null,
          elixPage: (e.elix && e.elix.page) ? e.elix.page : ('https://dico.elix-lsf.fr/dictionnaire/' + encodeURIComponent(e.mot))
        };
      });
    $('#t2s-go').disabled = false;
    var pre = null;
    try { pre = new URLSearchParams(location.search).get('mot'); } catch (e) { /* ignore */ }
    if (pre) { lancerTraduction(); }
  }).catch(function () { UI.toast('Lexique indisponible'); });
})();
