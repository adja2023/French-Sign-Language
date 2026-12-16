/* ============================================================
   nn.js — petit réseau de neurones (MLP) entraîné DANS le navigateur, en JavaScript pur.
   Entrée : séquence de 12 images × 60 caractéristiques de main (720 valeurs)
   Couches : 720 → H (ReLU) → K (softmax) ; optimiseur Adam ; augmentation de données
   (vitesse ±15 %, décalage, bruit). Aucune donnée ne quitte l'appareil.
   ============================================================ */
(function (g) {
  'use strict';
  var T = 12;
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function gauss(r) { var u = r() || 1e-9, v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  function aplatir(seq) { var v = [], n = seq.length; for (var i = 0; i < T; i++) { var f = seq[Math.round(i * (n - 1) / (T - 1))]; for (var k = 0; k < f.length; k++) { v.push(f[k]); } } return v; }
  function augmenter(seq, r) {
    var f = 0.85 + 0.3 * r(), c = (seq.length - 1) / 2, out = [];
    for (var i = 0; i < seq.length; i++) {
      var j = Math.max(0, Math.min(seq.length - 1, Math.round((i - c) * f + c + (r() - 0.5) * 2)));
      out.push(seq[j].map(function (x) { return x * (1 + 0.04 * gauss(r)) + 0.03 * gauss(r); }));
    }
    return out;
  }
  function creer(D, H, K, seed) {
    var r = rng(seed || 1), m = { D: D, H: H, K: K, W1: new Float64Array(H * D), b1: new Float64Array(H), W2: new Float64Array(K * H), b2: new Float64Array(K), mean: new Float64Array(D), std: new Float64Array(D).fill(1) };
    var s1 = Math.sqrt(2 / D), s2 = Math.sqrt(2 / H), i;
    for (i = 0; i < m.W1.length; i++) { m.W1[i] = gauss(r) * s1; }
    for (i = 0; i < m.W2.length; i++) { m.W2[i] = gauss(r) * s2; }
    return m;
  }
  function normaliser(m, X) {
    var n = X.length, D = m.D, i, k;
    for (k = 0; k < D; k++) { var s = 0; for (i = 0; i < n; i++) { s += X[i][k]; } m.mean[k] = s / n; }
    for (k = 0; k < D; k++) { var v = 0; for (i = 0; i < n; i++) { var d = X[i][k] - m.mean[k]; v += d * d; } m.std[k] = Math.sqrt(v / n) + 1e-3; }
  }
  function avant(m, x, h, z) {
    var D = m.D, H = m.H, K = m.K, i, j, s, xn = new Float64Array(D);
    for (j = 0; j < D; j++) { xn[j] = (x[j] - m.mean[j]) / m.std[j]; }
    for (i = 0; i < H; i++) { s = m.b1[i]; var o = i * D; for (j = 0; j < D; j++) { s += m.W1[o + j] * xn[j]; } h[i] = s > 0 ? s : 0; }
    var mx = -1e9; for (i = 0; i < K; i++) { s = m.b2[i]; var o2 = i * H; for (j = 0; j < H; j++) { s += m.W2[o2 + j] * h[j]; } z[i] = s; if (s > mx) { mx = s; } }
    var tot = 0; for (i = 0; i < K; i++) { z[i] = Math.exp(z[i] - mx); tot += z[i]; } for (i = 0; i < K; i++) { z[i] /= tot; }
    return xn;
  }
  function predire(m, x) { var h = new Float64Array(m.H), p = new Float64Array(m.K); avant(m, x, h, p); var best = 0; for (var i = 1; i < m.K; i++) { if (p[i] > p[best]) { best = i; } } return { probs: p, top: best }; }
  function precision(m, X, y) { var ok = 0; for (var i = 0; i < X.length; i++) { if (predire(m, X[i]).top === y[i]) { ok++; } } return X.length ? ok / X.length : null; }

  /* Entraînement Adam sur place. onEpoch({epoch, perte, accEntr}) est attendu (UI réactive). */
  async function entrainer(m, X, y, opts, onEpoch) {
    opts = opts || {}; var E = opts.epochs || 40, lr = opts.lr || 0.003, B = opts.batch || 32, r = rng(opts.seed || 7), l2 = 1e-4;
    var D = m.D, H = m.H, K = m.K, N = X.length, idx = [], i, j, k;
    for (i = 0; i < N; i++) { idx.push(i); }
    var P = { W1: m.W1, b1: m.b1, W2: m.W2, b2: m.b2 }, st = {}, t = 0;
    Object.keys(P).forEach(function (n) { st[n] = { m: new Float64Array(P[n].length), v: new Float64Array(P[n].length), g: new Float64Array(P[n].length) }; });
    var h = new Float64Array(H), p = new Float64Array(K), dh = new Float64Array(H), perteListe = [];
    for (var ep = 1; ep <= E; ep++) {
      for (i = N - 1; i > 0; i--) { j = Math.floor(r() * (i + 1)); var tmp = idx[i]; idx[i] = idx[j]; idx[j] = tmp; }
      var perte = 0;
      for (var b = 0; b < N; b += B) {
        Object.keys(st).forEach(function (n) { st[n].g.fill(0); });
        var fin = Math.min(N, b + B);
        for (var q = b; q < fin; q++) {
          var s = idx[q], xn = avant(m, X[s], h, p); perte -= Math.log(p[y[s]] + 1e-12);
          p[y[s]] -= 1; dh.fill(0);
          for (k = 0; k < K; k++) { var gk = p[k], o2 = k * H; st.b2.g[k] += gk; for (j = 0; j < H; j++) { st.W2.g[o2 + j] += gk * h[j]; dh[j] += gk * m.W2[o2 + j]; } }
          for (j = 0; j < H; j++) { if (h[j] > 0) { var gj = dh[j], o1 = j * D; st.b1.g[j] += gj; for (k = 0; k < D; k++) { st.W1.g[o1 + k] += gj * xn[k]; } } }
        }
        t++; var bs = fin - b, c1 = 1 - Math.pow(0.9, t), c2 = 1 - Math.pow(0.999, t);
        Object.keys(P).forEach(function (n) {
          var w = P[n], S = st[n];
          for (var a = 0; a < w.length; a++) { var gr = S.g[a] / bs + l2 * w[a]; S.m[a] = 0.9 * S.m[a] + 0.1 * gr; S.v[a] = 0.999 * S.v[a] + 0.001 * gr * gr; w[a] -= lr * (S.m[a] / c1) / (Math.sqrt(S.v[a] / c2) + 1e-8); }
        });
      }
      perteListe.push(perte / N);
      if (onEpoch) { await onEpoch({ epoch: ep, epochs: E, perte: perte / N, accEntr: precision(m, X.slice(0, 400), y.slice(0, 400)) }); }
    }
    return perteListe;
  }
  /* Jeu de données : prises = [{signeId, seq (24×60)}] ; aug = copies augmentées par prise. */
  function donnees(prises, labels, aug, seed) {
    var r = rng(seed || 3), X = [], y = [];
    prises.forEach(function (p) {
      var l = labels.indexOf(p.signeId); if (l < 0) { return; }
      X.push(aplatir(p.seq)); y.push(l);
      for (var a = 0; a < (aug || 0); a++) { X.push(aplatir(augmenter(p.seq, r))); y.push(l); }
    });
    return { X: X, y: y };
  }
  function plat(m) { var tot = m.W1.length + m.b1.length + m.W2.length + m.b2.length, v = new Float64Array(tot), o = 0; [m.W1, m.b1, m.W2, m.b2].forEach(function (a) { v.set(a, o); o += a.length; }); return v; }
  function depuisPlat(m, v) { var o = 0; [m.W1, m.b1, m.W2, m.b2].forEach(function (a) { a.set(v.subarray(o, o + a.length)); o += a.length; }); }
  function copie(m) { var c = creer(m.D, m.H, m.K, 1); depuisPlat(c, plat(m)); c.mean.set(m.mean); c.std.set(m.std); c.labels = m.labels; return c; }
  function serialiser(m) { var r4 = function (a) { return Array.prototype.map.call(a, function (x) { return +x.toFixed(4); }); }; return JSON.stringify({ D: m.D, H: m.H, K: m.K, labels: m.labels, mots: m.mots, W1: r4(m.W1), b1: r4(m.b1), W2: r4(m.W2), b2: r4(m.b2), mean: r4(m.mean), std: r4(m.std) }); }
  function deserialiser(t) { var o = JSON.parse(t), m = creer(o.D, o.H, o.K, 1); m.W1.set(o.W1); m.b1.set(o.b1); m.W2.set(o.W2); m.b2.set(o.b2); m.mean.set(o.mean); m.std.set(o.std); m.labels = o.labels; m.mots = o.mots; return m; }

  g.LSFNN = { T: T, creer: creer, normaliser: normaliser, entrainer: entrainer, predire: predire, precision: precision, donnees: donnees, aplatir: aplatir, plat: plat, depuisPlat: depuisPlat, copie: copie, serialiser: serialiser, deserialiser: deserialiser, rng: rng, gauss: gauss };
})(window);
