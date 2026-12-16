#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
build_mots_reference.py — construit js/mots-reference.js :
pour ~24 mots courants du dataset LSF_data (1 vidéo de référence par mot),
extrait les points de repère MediaPipe de chaque trame, calcule le vecteur
moyen (mêmes features que le modèle alphabet : points 1..20 relatifs au
poignet, x corrigé de l'aspect, divisé par la taille de la main en 3D),
pour main signeuse + seconde main éventuelle (120 dims au total).

Ce vecteur sert au kNN exécuté DANS LE NAVIGATEUR : l'utilisateur signe un
mot, on compare sa main (mêmes features) aux vecteurs de référence.

Prérequis : LD_LIBRARY_PATH=/tmp/egl-libs/usr/lib/x86_64-linux-gnu
"""
import json, os, sys, unicodedata, re
import cv2
import mediapipe as mp
from mediapipe.tasks import python as mp_python
from mediapipe.tasks.python import vision

BASE = "/home/z/my-project/download/lsf-ai"
MODEL = os.path.join(BASE, "js", "mediapipe-wasm", "hand_landmarker.task")
OUT = os.path.join(BASE, "js", "mots-reference.js")

# mots courants disponibles dans LSF_data (vérifiés sur l'arborescence)
CANDIDATS = [
    "bonjour", "au revoir", "merci", "famille", "matin", "demain", "soir",
    "sœur", "pardon", "couleur", "rouge", "bleu", "oui", "non", "eau",
    "manger", "dormir", "maison", "chat", "chien", "vite", "silence",
    "ami", "travail", "école", "livre", "heure", "fatigue", "rire", "peur",
]

def norm(s):
    return unicodedata.normalize("NFD", s).encode("ascii", "ignore").decode().lower()

def features_hand(hand, aspect, flip=False):
    """Mêmes features que demo.js du modèle alphabet (Apache-2.0)."""
    w, m = hand[0], hand[9]
    sx = -1 if flip else 1
    size = (((m.x - w.x) * aspect) ** 2 + (m.y - w.y) ** 2 + ((m.z - w.z) * aspect) ** 2) ** 0.5 or 1e-6
    out = []
    for i in range(1, 21):
        p = hand[i]
        out.append(sx * (p.x - w.x) * aspect / size)
        out.append((p.y - w.y) / size)
        out.append((p.z - w.z) * aspect / size)
    return out

_TS_GLOBAL = [0]  # horodatage cumulé : doit rester monotone ENTRE les vidéos aussi

def extraire(chemin, landmarker):
    cap = cv2.VideoCapture(chemin)
    w = cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 640
    h = cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 480
    aspect = w / h
    vecteurs = []
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        _TS_GLOBAL[0] += 33_333  # horodatage monotone garanti (30 im/s nominal)
        res = landmarker.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb), _TS_GLOBAL[0])
        if not res.hand_landmarks:
            continue
        # main signeuse = la plus haute (comme demo.js) ; ordre : signeuse puis autre
        mains = sorted(res.hand_landmarks, key=lambda lm: lm[0].y)
        v = features_hand(mains[0], aspect)
        if len(mains) > 1:
            v += features_hand(mains[1], aspect)
        else:
            v += [0.0] * 60
        vecteurs.append(v)
    cap.release()
    if not vecteurs:
        return None, 0
    n = len(vecteurs)
    moy = [sum(col) / n for col in zip(*vecteurs)]
    return moy, n

def main():
    sys.stdout.reconfigure(line_buffering=True)
    # index des vidéos disponibles (slugs)
    dispo = {}
    for collection in os.listdir(os.path.join(BASE, "videos")):
        d = os.path.join(BASE, "videos", collection)
        if not os.path.isdir(d):
            continue
        for f in os.listdir(d):
            if f.endswith(".webm"):
                dispo[f[:-5]] = f"videos/{collection}/{f}"

    opts = vision.HandLandmarkerOptions(
        base_options=mp_python.BaseOptions(model_asset_path=MODEL),
        running_mode=vision.RunningMode.VIDEO, num_hands=2)
    landmarker = vision.HandLandmarker.create_from_options(opts)

    mots_ref = []
    for mot in CANDIDATS:
        slug = re.sub(r"[^a-z0-9]+", "-", norm(mot)).strip("-")
        if slug not in dispo:
            # essais alternatifs (pluriel…)
            alt = [k for k in dispo if k.startswith(slug)]
            if not alt:
                print("absent :", mot); continue
            slug = alt[0]
        chemin = os.path.join(BASE, dispo[slug])
        vec, n = extraire(chemin, landmarker)
        if vec is None or n < 3:
            print("pas de main :", mot, dispo[slug], n, "trames"); continue
        mots_ref.append({"id": slug, "mot": mot.replace("_", " "), "video": dispo[slug],
                         "trames": n, "vecteur": [round(x, 5) for x in vec]})
        print("ok :", mot, f"({n} trames)")

    data = {
        "methode": "Point médian temporel des points de repère MediaPipe (mêmes features que le modèle alphabet) sur 1 vidéo de référence par mot — LSF_data (MIT).",
        "limite": "1 seul exemple par signe : précision limitée, à améliorer en collectant plus de prises (page Collecte).",
        "mots": mots_ref,
    }
    js = ("/* ============================================================\n"
          "   mots-reference.js — GÉNÉRÉ PAR scripts/build_mots_reference.py\n"
          "   Vecteurs de référence extraits de vraies vidéos LSF_data (MIT).\n"
          "   ============================================================ */\n"
          "window.LSF_MOTS_REFERENCE = ") + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n"
    open(OUT, "w", encoding="utf-8").write(js)
    print("écrit :", OUT, f"({os.path.getsize(OUT)//1024} Ko), {len(mots_ref)} mots")

if __name__ == "__main__":
    main()
