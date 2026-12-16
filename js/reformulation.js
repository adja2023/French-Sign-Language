/* ============================================================
   reformulation.js — mots reconnus → phrase française (RÈGLES SIMPLES, démonstration)
   ------------------------------------------------------------
   Ce n'est PAS une traduction de la LSF : elle a sa propre grammaire. On applique
   quelques règles lisibles (temps en tête, formule de politesse à part, verbe conjugué
   à la 3e personne). Le résultat est une SUGGESTION à vérifier.
   Pour aller plus loin : remplacer reformuler() par un appel à un modèle de langue
   (backend FastAPI) — la signature reste la même.
   ============================================================ */
(function (g) {
  'use strict';
  var TEMPS = ['demain', 'hier', 'aujourd hui', 'matin', 'soir'];
  var SALUT = ['bonjour', 'bonsoir', 'salut'];
  var FIN = ['merci', 's il vous plait', 'pardon'];
  var VERBES = { manger: 'mange', boire: 'boit', dormir: 'dort', aimer: 'aime', aller: 'va', venir: 'vient', parler: 'parle', rire: 'rit', travailler: 'travaille', jouer: 'joue', voir: 'voit', avoir: 'a', etre: 'est' };

  function norm(s) { return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\u2019']/g, ' ').replace(/\s+/g, ' ').trim(); }
  function maj(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

  function reformuler(texte) {
    var brut = texte.replace(/s['\u2019]il vous pla[iî]t/gi, "s'il_vous_plaît");
    var mots = brut.trim().split(/\s+/).filter(Boolean).map(function (m) { return m.replace(/_/g, ' '); });
    var temps = [], salut = [], fin = [], reste = [], regles = [];
    mots.forEach(function (m) {
      var n = norm(m);
      if (TEMPS.indexOf(n) > -1) { temps.push(m); }
      else if (SALUT.indexOf(n) > -1) { salut.push(m); }
      else if (FIN.indexOf(n) > -1) { fin.push(m); }
      else { reste.push(m); }
    });
    var conj = false;
    reste = reste.map(function (m, i) {
      var v = VERBES[norm(m)];
      if (v && i > 0) { conj = true; return v; }
      return m;
    });
    if (temps.length) { regles.push('mot de temps placé en tête'); }
    if (conj) { regles.push('verbe conjugué à la 3e personne (si précédé d\u2019un sujet)'); }
    if (salut.length || fin.length) { regles.push('formules de salutation / politesse séparées'); }
    var parties = [];
    salut.forEach(function (s) { parties.push(maj(s) + '.'); });
    var corps = (temps.length ? temps.join(' ') + (reste.length ? ', ' : '') : '') + reste.join(' ');
    if (corps) { parties.push(maj(corps.trim()) + '.'); }
    fin.forEach(function (f) { parties.push(maj(f) + '.'); });
    return { texte: parties.join(' ').replace(/\.\./g, '.'), regles: regles, fiable: false };
  }
  /* Version asynchrone : modèle de langue si un service est configuré, sinon règles locales. Seuls les MOTS sont envoyés (jamais d'image). */
  async function reformulerAsync(texte) {
    var url = g.LSF_CONFIG && g.LSF_CONFIG.lmEndpoint;
    if (url) {
      try {
        var r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mots: texte.trim().split(/\s+/).filter(Boolean) }) });
        if (r.ok) { var j = await r.json(); if (j && j.texte) { return { texte: j.texte, regles: [], source: j.source || 'modèle de langue' }; } }
      } catch (e) { /* service indisponible : repli sur les règles */ }
    }
    var res = reformuler(texte); res.source = 'règles simples'; return res;
  }
  g.LSFReformulation = { reformuler: reformuler, reformulerAsync: reformulerAsync };
})(window);
