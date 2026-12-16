/* ============================================================
   dictionnaire.js — recherche, filtres par catégorie et fiche
   de détail. Données réelles : lexique LSF_data (MIT) généré par
   scripts/build_lexique.py + recherche en ligne dans le Dico Elix.
   ============================================================ */
(function () {
  'use strict';

  var entrees = [];
  var categories = [];
  var filtreTexte = '';
  var filtreCategorie = 'tous';
  var selection = null;
  var PAS_PAR_PAGE = 48;
  var nbAffichees = PAS_PAR_PAGE;
  var iconeCat = {
    'alphabet': 'i-mesh', 'salutations': 'i-hand', 'politesse': 'i-hand',
    'famille': 'i-access', 'temps': 'i-gauge', 'couleurs': 'i-mesh',
    'animaux': 'i-hand', 'nourriture': 'i-hand', 'corps': 'i-access',
    'maison': 'i-mesh', 'transports': 'i-arrow', 'ecole': 'i-cpu',
    'lieux': 'i-external', 'activites': 'i-play', 'meteo-nature': 'i-info',
    'verbes': 'i-hand', 'vocabulaire': 'i-mesh'
  };

  var grid = document.getElementById('dico-grid');
  var champRecherche = document.getElementById('recherche');
  var chipsBox = document.getElementById('chips-categories');
  var compteur = document.getElementById('dico-count');
  var detailContenu = document.getElementById('detail-contenu');
  var zoneEnLigne = document.getElementById('dico-en-ligne');

  function normaliser(texte) {
    return String(texte)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[\u2019']/g, ' ');
  }

  function libelleCategorie(id) {
    var c = categories.find(function (cat) { return cat.id === id; });
    return c ? c.label : id;
  }

  /* ---------- Grille ---------- */
  function entreesFiltrees() {
    var q = normaliser(filtreTexte.trim());
    return entrees.filter(function (e) {
      var okCat = filtreCategorie === 'tous' || e.categorie === filtreCategorie;
      var okTxt = !q || normaliser(e.mot).indexOf(q) !== -1 || normaliser(e.description || '').indexOf(q) !== -1;
      return okCat && okTxt;
    });
  }

  function vignette(bouton, e) {
    var vignette = document.createElement('span');
    vignette.className = 'entry-thumb' + (e.dansModele ? ' entry-thumb--modele' : '');
    vignette.setAttribute('aria-hidden', 'true');
    var icon = document.createElement('span');
    icon.className = 'entry-thumb__icon';
    icon.innerHTML = '<svg class="icon" width="22" height="22"><use href="#' + (iconeCat[e.categorie] || 'i-mesh') + '"></use></svg>';
    vignette.appendChild(icon);
    if (e.videos && e.videos.length) {
      var film = document.createElement('span');
      film.className = 'entry-thumb__film';
      film.textContent = e.videos.length > 1 ? e.videos.length + ' vidéos' : 'vidéo';
      vignette.appendChild(film);
    }
    bouton.appendChild(vignette);
  }

  function rendreGrille() {
    var liste = entreesFiltrees();
    grid.innerHTML = '';
    var visibles = liste.slice(0, nbAffichees);
    visibles.forEach(function (e) {
      var bouton = document.createElement('button');
      bouton.type = 'button';
      bouton.className = 'card entry-card';
      bouton.setAttribute('aria-pressed', String(selection === e.id));

      vignette(bouton, e);

      var mot = document.createElement('span');
      mot.className = 'entry-word';
      mot.textContent = e.mot;
      bouton.appendChild(mot);

      var meta = document.createElement('span');
      meta.className = 'entry-meta';
      var badgeCat = document.createElement('span');
      badgeCat.className = 'badge badge--info';
      badgeCat.textContent = libelleCategorie(e.categorie);
      meta.appendChild(badgeCat);
      var badgeV0 = document.createElement('span');
      badgeV0.className = e.dansModele ? 'badge badge--violet' : 'badge badge--neutral';
      badgeV0.textContent = e.dansModele ? 'Reconnu en direct' : 'Hors modèle';
      meta.appendChild(badgeV0);
      bouton.appendChild(meta);

      bouton.addEventListener('click', function () { selectionner(e.id); });
      grid.appendChild(bouton);
    });

    if (liste.length === 0) {
      var vide = document.createElement('p');
      vide.className = 'muted';
      vide.textContent = 'Aucune fiche hors ligne ne correspond à votre recherche.';
      grid.appendChild(vide);
      rechercherEnLigne();
    } else {
      viderEnLigne();
    }

    /* bouton « afficher plus » */
    if (liste.length > nbAffichees) {
      var plus = document.createElement('button');
      plus.type = 'button';
      plus.className = 'btn btn--secondary btn--block';
      plus.textContent = 'Afficher plus de fiches (' + (liste.length - nbAffichees) + ' restantes)';
      plus.addEventListener('click', function () {
        nbAffichees += PAS_PAR_PAGE;
        rendreGrille();
      });
      grid.appendChild(plus);
    }
    compteur.textContent = liste.length + ' fiche' + (liste.length > 1 ? 's' : '') + ' affichée' + (liste.length > 1 ? 's' : '') + ' sur ' + entrees.length + ' (hors ligne)';
  }

  /* ---------- Recherche en ligne (Dico Elix, 27 904 signes) ---------- */
  var rechercheEnCours = 0;
  function viderEnLigne() {
    rechercheEnCours++;
    if (zoneEnLigne) { zoneEnLigne.hidden = true; zoneEnLigne.innerHTML = ''; }
  }
  async function rechercherEnLigne() {
    if (!zoneEnLigne) { return; }
    var q = filtreTexte.trim();
    if (q.length < 2) { zoneEnLigne.hidden = true; return; }
    var mon = ++rechercheEnCours;
    zoneEnLigne.hidden = false;
    zoneEnLigne.innerHTML = '<p class="muted">Recherche « ' + q + ' » dans le Dico Elix en ligne (27 904 signes)…</p>';
    var r = await window.LSFService.rechercherElix(q);
    if (mon !== rechercheEnCours) { return; }
    zoneEnLigne.innerHTML = '';
    if (!r.ok) {
      zoneEnLigne.innerHTML = '<p class="muted">Recherche en ligne indisponible (hors ligne ?). ' +
        'Connectez-vous, ou consultez directement <a href="https://dico.elix-lsf.fr/dictionnaire/' + encodeURIComponent(q) + '" target="_blank" rel="noopener">dico.elix-lsf.fr</a>.</p>';
      return;
    }
    if (!r.resultats.length) {
      zoneEnLigne.innerHTML = '<p class="muted">Aucun signe trouvé dans le Dico Elix pour « ' + q + ' ».</p>';
      return;
    }
    var titre = document.createElement('h3');
    titre.className = 'section-title';
    titre.textContent = 'Résultats en ligne — Dico Elix (' + r.resultats.length + ' sens)';
    zoneEnLigne.appendChild(titre);
    var liste = document.createElement('div');
    liste.className = 'online-grid';
    r.resultats.forEach(function (res) {
      var carte = document.createElement('article');
      carte.className = 'card online-card';
      var entete = document.createElement('h4');
      entete.textContent = res.mot;
      carte.appendChild(entete);
      if (res.typologie) {
        var typo = document.createElement('span');
        typo.className = 'badge badge--neutral';
        typo.textContent = res.typologie;
        carte.appendChild(typo);
      }
      var media = document.createElement('div');
      media.className = 'online-media';
      if (res.videos.length) {
        var v = document.createElement('video');
        v.controls = true;
        v.muted = false;
        v.preload = 'metadata';
        v.playsInline = true;
        v.poster = res.videos[0].image || '';
        v.src = res.videos[0].video;
        media.appendChild(v);
      } else {
        media.innerHTML = '<p class="muted small">Vidéo du sens non disponible — voir la fiche Elix.</p>';
      }
      carte.appendChild(media);
      if (res.definition) {
        var d = document.createElement('p');
        d.className = 'online-def';
        d.textContent = res.definition;
        carte.appendChild(d);
      }
      var source = document.createElement('p');
      source.className = 'online-source';
      source.innerHTML = '© Signes de sens (Elix) · <a href="' + res.page + '" target="_blank" rel="noopener">fiche complète<svg class="icon" width="12" height="12" aria-hidden="true"><use href="#i-external"></use></svg></a>';
      carte.appendChild(source);
      liste.appendChild(carte);
    });
    zoneEnLigne.appendChild(liste);
  }

  /* ---------- Fiche de détail ---------- */
  function selectionner(id) {
    selection = id;
    rendreGrille();
    var e = entrees.find(function (x) { return x.id === id; });
    if (!e) { return; }

    detailContenu.innerHTML = '';

    var titre = document.createElement('h3');
    titre.textContent = e.mot;
    detailContenu.appendChild(titre);

    var meta = document.createElement('div');
    meta.className = 'entry-meta';
    meta.style.marginTop = '8px';
    var badgeCat = document.createElement('span');
    badgeCat.className = 'badge badge--info';
    badgeCat.textContent = libelleCategorie(e.categorie);
    meta.appendChild(badgeCat);
    var badgeV0 = document.createElement('span');
    badgeV0.className = e.dansModele ? 'badge badge--violet' : 'badge badge--neutral';
    badgeV0.textContent = e.dansModele ? 'Reconnu en direct' : 'Hors modèle';
    meta.appendChild(badgeV0);
    if (e.lettre) {
      var badgeAl = document.createElement('span');
      badgeAl.className = 'badge badge--success';
      badgeAl.textContent = 'Alphabet dactylologique';
      meta.appendChild(badgeAl);
    }
    detailContenu.appendChild(meta);

    /* --- vidéo locale du signe (LSF_data) --- */
    if (e.videos && e.videos.length) {
      var blocVideo = document.createElement('div');
      blocVideo.className = 'detail-video';
      e.videos.forEach(function (v, i) {
        var video = document.createElement('video');
        video.controls = true;
        video.muted = true;
        video.loop = true;
        video.preload = 'metadata';
        video.playsInline = true;
        video.src = v.fichier;
        video.setAttribute('aria-label', 'Vidéo du signe ' + e.mot + ' (' + v.collection + ')');
        blocVideo.appendChild(video);
        if (e.videos.length > 1) {
          var legende = document.createElement('p');
          legende.className = 'detail-video__source';
          legende.textContent = 'Vidéo ' + (i + 1) + '/' + e.videos.length + ' — ' + nomCollection(v.collection);
          blocVideo.appendChild(legende);
        }
      });
      detailContenu.appendChild(blocVideo);
      var sourceVideo = document.createElement('p');
      sourceVideo.className = 'detail-video__source';
      sourceVideo.textContent = 'Vidéos : LSF_data (licence MIT) — collections ' + e.collections.map(nomCollection).join(', ') + '.';
      detailContenu.appendChild(sourceVideo);
    } else if (e.lettre) {
      var noteLettre = document.createElement('p');
      noteLettre.className = 'detail-lsf';
      noteLettre.textContent = 'La lettre ' + e.mot + ' est reconnue en direct par le modèle d\u2019alphabet (mode caméra de la page Reconnaissance). Aucune vidéo de référence dans le lexique local — voir la fiche Elix ci-dessous.';
      detailContenu.appendChild(noteLettre);
    }

    /* --- vidéos complémentaires Elix (en ligne) --- */
    if (e.elix && e.elix.signes && e.elix.signes.length) {
      var blocElix = document.createElement('div');
      blocElix.className = 'detail-video detail-video--elix';
      var titreElix = document.createElement('p');
      titreElix.className = 'detail-video__source';
      titreElix.innerHTML = 'Vidéo complémentaire — Dico Elix (en ligne)&nbsp;:';
      blocElix.appendChild(titreElix);
      e.elix.signes.slice(0, 1).forEach(function (s) {
        var v = document.createElement('video');
        v.controls = true;
        v.preload = 'metadata';
        v.playsInline = true;
        v.poster = s.image || '';
        v.src = s.video;
        v.setAttribute('aria-label', 'Vidéo Elix du signe ' + e.mot);
        blocElix.appendChild(v);
      });
      detailContenu.appendChild(blocElix);
    }

    /* --- description / définition --- */
    var desc = document.createElement('p');
    desc.className = 'detail-desc';
    desc.textContent = (e.elix && e.elix.definition)
      ? e.elix.definition
      : (e.description || 'Signe documenté dans le lexique LSF.');
    detailContenu.appendChild(desc);

    var noteLsf = document.createElement('p');
    noteLsf.className = 'detail-lsf';
    noteLsf.textContent = (e.categorie === 'alphabet')
      ? 'Alphabet manuel de la LSF : chaque lettre a une configuration de main spécifique, différente de l\u2019alphabet américain (ASL).'
      : 'Catégorie attribuée automatiquement (dictionnaire de mots-clés) — classement à valider par une personne signeuse.';
    detailContenu.appendChild(noteLsf);

    /* --- vocabulaire lié (même catégorie) --- */
    var lies = entrees.filter(function (x) {
      return x.categorie === e.categorie && x.id !== e.id && (x.videos && x.videos.length);
    }).slice(0, 6);
    if (lies.length) {
      var blocLie = document.createElement('div');
      blocLie.style.marginTop = '16px';
      var titreLie = document.createElement('h4');
      titreLie.textContent = 'Autres signes de la catégorie';
      titreLie.style.fontSize = '.82rem';
      titreLie.style.fontWeight = '700';
      titreLie.style.color = 'var(--muted)';
      titreLie.style.marginBottom = '8px';
      blocLie.appendChild(titreLie);
      var liste = document.createElement('div');
      liste.className = 'related-list';
      lies.forEach(function (rel) {
        var chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'chip';
        chip.textContent = rel.mot;
        chip.addEventListener('click', function () { selectionner(rel.id); });
        liste.appendChild(chip);
      });
      blocLie.appendChild(liste);
      detailContenu.appendChild(blocLie);
    }

    /* --- actions : Elix, reconnaissance --- */
    var actions = document.createElement('div');
    actions.className = 'detail-actions';
    var lien = document.createElement('a');
    lien.className = 'btn btn--secondary';
    lien.href = (e.elix && e.elix.page) ? e.elix.page : 'https://dico.elix-lsf.fr/dictionnaire/' + encodeURIComponent(e.mot);
    lien.target = '_blank';
    lien.rel = 'noopener';
    lien.innerHTML = '<svg class="icon" width="18" height="18" aria-hidden="true"><use href="#i-external"></use></svg>Voir dans Elix (site externe)';
    actions.appendChild(lien);
    var lienRec = document.createElement('a');
    lienRec.className = 'btn btn--secondary';
    lienRec.href = 'reconnaissance.html';
    lienRec.innerHTML = '<svg class="icon" width="18" height="18" aria-hidden="true"><use href="#i-camera"></use></svg>Essayer la reconnaissance';
    actions.appendChild(lienRec);
    detailContenu.appendChild(actions);
  }

  function nomCollection(id) {
    if (id === 'jauvert') { return 'Laura Jauvert signe'; }
    if (id === 'education-nationale') { return 'LSF @ Éducation nationale'; }
    if (id === 'elix') { return 'Elix'; }
    return id;
  }

  /* ---------- Chips de catégories ---------- */
  function rendreChips() {
    chipsBox.innerHTML = '';
    var defs = [{ id: 'tous', label: 'Tous' }].concat(categories);
    defs.forEach(function (c) {
      var chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip';
      chip.setAttribute('aria-pressed', String(filtreCategorie === c.id));
      chip.textContent = c.label;
      chip.addEventListener('click', function () {
        filtreCategorie = c.id;
        nbAffichees = PAS_PAR_PAGE;
        rendreChips();
        rendreGrille();
      });
      chipsBox.appendChild(chip);
    });
  }

  /* ---------- Initialisation ---------- */
  document.addEventListener('DOMContentLoaded', async function () {
    if (!grid) { return; }
    entrees = await window.LSFService.getDictionnaire();
    categories = await window.LSFService.getCategories();

    champRecherche.addEventListener('input', function () {
      filtreTexte = champRecherche.value;
      nbAffichees = PAS_PAR_PAGE;
      rendreGrille();
    });

    rendreChips();
    rendreGrille();

    /* préselection depuis une autre page (traducteur, reconnaissance) */
    try {
      var pre = sessionStorage.getItem('lsf_dico_mot');
      if (pre) {
        sessionStorage.removeItem('lsf_dico_mot');
        var trouve = entrees.find(function (e) { return e.id === pre; });
        if (trouve) { selectionner(trouve.id); }
      }
    } catch (e) { /* stockage indisponible */ }
  });
})();
