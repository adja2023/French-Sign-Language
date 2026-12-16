#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""build_alphabet_model.py — enveloppe letters.json (modèle public
LSF-alphabet d'Éliott, Apache-2.0) en module JS autonome avec
l'inférence exacte portée de demo.js."""
import json

MODEL = json.load(open("/tmp/letters.json"))
OUT = "/home/z/my-project/download/lsf-ai/js/alphabet-model.js"

JS = """/* ============================================================
   alphabet-model.js — modèle d'alphabet LSF (26 lettres)
   ------------------------------------------------------------
   Source : CodeEliott/lsf-alphabet (Apache-2.0)
   https://huggingface.co/CodeEliott/lsf-alphabet
   https://github.com/CodeEliott/lsf-alphabet
   Entraîné sur 19 signeurs YouTube ; référence : 93 % sur 5
   signeurs jamais vus. Inférence portée de demo.js (Apache-2.0).
   Entrée : 60 nombres (20 points MediaPipe autour du poignet,
   en tailles de main 3D) — voir features().
   ============================================================ */
(function (global) {
  'use strict';

  var MODELE = """ + json.dumps(MODEL, separators=(",", ":")) + """;

  var OS = [
    [0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12],
    [9, 13, 14, 15, 16], [13, 17], [0, 17, 18, 19, 20]
  ];

  /* Main signeuse : la seule visible, sinon la plus haute. */
  function mainSigneuse(mains) {
    if (!mains.length) { return null; }
    return mains.reduce(function (a, b) { return (b[0].y < a[0].y ? b : a); });
  }

  /* 60 nombres : points 1..20 relatifs au poignet, x corrigé de
     l'aspect de l'image, divisé par la taille de la main en 3D
     (poignet → articulation du majeur). x inversé pour gauchers. */
  function features(main, aspect, gaucher) {
    var w = main[0], m = main[9], sx = gaucher ? -1 : 1;
    var size = Math.sqrt(
      Math.pow((m.x - w.x) * aspect, 2) +
      Math.pow(m.y - w.y, 2) +
      Math.pow((m.z - w.z) * aspect, 2)
    ) || 1e-6;
    var out = [];
    for (var i = 1; i < 21; i++) {
      var p = main[i];
      out.push(sx * (p.x - w.x) * aspect / size, (p.y - w.y) / size, (p.z - w.z) * aspect / size);
    }
    return out;
  }

  /* Modèle : standardisation, couches + ReLU, softmax. */
  function predict(x) {
    var z = x.map(function (v, i) { return (v - MODELE.mean[i]) / MODELE.scale[i]; });
    MODELE.layers.forEach(function (couche, n) {
      z = couche.b.map(function (bj, j) {
        var s = bj;
        for (var i = 0; i < z.length; i++) { s += z[i] * couche.w[i][j]; }
        return s;
      });
      if (n < MODELE.layers.length - 1) {
        z = z.map(function (v) { return Math.max(0, v); });
      }
    });
    var max = Math.max.apply(null, z);
    var e = z.map(function (v) { return Math.exp(v - max); });
    var somme = e.reduce(function (a, b) { return a + b; }, 0);
    return e.map(function (v) { return v / somme; });
  }

  global.LSF_ALPHABET = {
    lettres: MODELE.letters,
    informations: MODELE.about,
    os: OS,
    mainSigneuse: mainSigneuse,
    features: features,
    predict: predict
  };
})(window);
"""

open(OUT, "w", encoding="utf-8").write(JS)
print("écrit :", OUT)
