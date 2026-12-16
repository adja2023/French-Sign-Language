/* Page Résultats : évaluation RÉELLE des prises enregistrées (voir LSFPerso.evaluer). */
(function () {
  'use strict';
  function el(tag, txt, cls) { var e = document.createElement(tag); if (txt !== undefined) { e.textContent = txt; } if (cls) { e.className = cls; } return e; }
  function pct(x) { return x === null ? '—' : Math.round(x * 100) + ' %'; }
  function matrice(res, titre) {
    var bloc = el('div'); bloc.appendChild(el('h3', titre));
    bloc.appendChild(el('p', res.justes + ' bien classées sur ' + res.evaluees + ' évaluées : ' + pct(res.exactitude) + '.', 'muted'));
    var wrap = el('div'); wrap.style.overflowX = 'auto';
    var t = el('table'); t.style.borderCollapse = 'collapse'; t.style.fontSize = '.85rem';
    var h = el('tr'); h.appendChild(el('th', 'réel \ prédit'));
    res.labels.forEach(function (l) { h.appendChild(el('th', l.replace('perso-', ''))); }); t.appendChild(h);
    res.labels.forEach(function (r) {
      var tr = el('tr'); tr.appendChild(el('th', r.replace('perso-', '')));
      var tot = res.labels.reduce(function (s, p) { return s + res.matrice[r][p]; }, 0) || 1;
      res.labels.forEach(function (p) {
        var v = res.matrice[r][p], td = el('td', String(v)); td.style.cssText = 'padding:6px 10px;text-align:center;border:1px solid #D6E2FA;background:rgba(91,63,217,' + (0.06 + 0.8 * v / tot).toFixed(2) + ');color:' + (v / tot > 0.5 ? '#fff' : '#12214A');
        tr.appendChild(td);
      }); t.appendChild(tr);
    });
    wrap.appendChild(t); bloc.appendChild(wrap); return bloc;
  }
  function courbeApprentissage(pts) {
    var bloc = el('div'); bloc.appendChild(el('h3', 'Courbe d\u2019apprentissage : précision selon le nombre de prises de référence par signe'));
    var cv = document.createElement('canvas'); cv.width = 560; cv.height = 220; cv.style.cssText = 'max-width:100%;border:1px solid #D6E2FA;border-radius:12px'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Précision selon le nombre de prises par signe');
    var c = cv.getContext('2d'), pad = 34, W = cv.width, H = cv.height; c.strokeStyle = '#D6E2FA'; c.fillStyle = '#4A5578'; c.font = '11px sans-serif';
    c.beginPath(); c.moveTo(pad, 8); c.lineTo(pad, H - pad); c.lineTo(W - 8, H - pad); c.stroke(); c.fillText('100 %', 2, 14); c.fillText('0', 18, H - pad + 4); c.fillText('prises de référence par signe (k)', W / 2 - 70, H - 8);
    c.strokeStyle = '#5B3FD9'; c.lineWidth = 2; c.beginPath();
    pts.forEach(function (p, i) { var x = pad + (pts.length < 2 ? 0 : i * (W - pad - 14) / (pts.length - 1)), y = H - pad - (p.exactitude || 0) * (H - pad - 14); if (i === 0) { c.moveTo(x, y); } else { c.lineTo(x, y); } c.fillStyle = '#5B3FD9'; c.fillRect(x - 3, y - 3, 6, 6); c.fillStyle = '#4A5578'; c.fillText(String(p.k), x - 3, H - pad + 14); });
    c.stroke(); bloc.appendChild(cv);
    bloc.appendChild(el('p', 'Si la courbe monte encore à droite, enregistrer plus de prises améliorera la précision ; si elle est plate, le problème vient des signes eux-mêmes (formes proches) ou du signeur.', 'muted')); return bloc;
  }
  function conseils(res) {
    var paires = []; res.labels.forEach(function (a) { res.labels.forEach(function (b) { if (a !== b && res.matrice[a][b] > 0) { paires.push([a, b, res.matrice[a][b]]); } }); });
    paires.sort(function (x, y) { return y[2] - x[2]; });
    var bloc = el('div'); bloc.appendChild(el('h3', 'Conseils : signes souvent confondus'));
    if (!paires.length) { bloc.appendChild(el('p', 'Aucune confusion sur cette évaluation : bon signe, mais testez avec une autre personne.', 'muted')); return bloc; }
    var ul = el('ul'); paires.slice(0, 5).forEach(function (p) { ul.appendChild(el('li', '« ' + p[0].replace('perso-', '') + ' » pris pour « ' + p[1].replace('perso-', '') + ' » (' + p[2] + ' fois) : ré-enregistrez ces deux signes avec des gestes bien distincts, ajoutez des prises, ou vérifiez la vidéo de référence.')); });
    bloc.appendChild(ul); return bloc;
  }
  async function lancer() {
    var etat = document.getElementById('eval-etat'), sortie = document.getElementById('eval-sortie'), btn = document.getElementById('eval-btn');
    sortie.textContent = ''; btn.disabled = true; etat.textContent = 'Calcul en cours…';
    try {
      await window.LSFPerso.charger();
      await new Promise(function (r) { setTimeout(r, 30); });
      var r = window.LSFPerso.evaluer();
      if (!r) { etat.textContent = 'Pas assez de prises : enregistrez au moins 2 prises dans Collecte.'; btn.disabled = false; return; }
      etat.textContent = r.prises + ' prises, ' + Object.keys(r.signes).length + ' signes, ' + r.signeurs.length + ' signeur(s).';
      var seules = Object.keys(r.signes).filter(function (k) { return r.signes[k] < 2; });
      if (seules.length) { sortie.appendChild(el('p', 'Signes avec une seule prise (non évaluables) : ' + seules.map(function (k) { return r.mots[k]; }).join(', ') + '.', 'muted')); }
      sortie.appendChild(matrice(r.priseParPrise, 'Prise par prise (leave-one-take-out)'));
      sortie.appendChild(conseils(r.priseParPrise));
      var cb = window.LSFPerso.courbe(); if (cb && cb.length) { sortie.appendChild(courbeApprentissage(cb)); }
      if (r.parSigneur) { sortie.appendChild(matrice(r.parSigneur, 'Par signeur (leave-one-signer-out)')); }
      else { sortie.appendChild(el('p', 'Un seul signeur : enregistrez avec au moins 2 pseudos différents pour obtenir le test par signeur, le plus honnête pour votre rapport.', 'muted')); }
    } catch (e) { etat.textContent = 'Évaluation impossible : ' + (e && e.message || e); }
    btn.disabled = false;
  }
  document.addEventListener('DOMContentLoaded', function () { document.getElementById('eval-btn').addEventListener('click', lancer); });
})();
