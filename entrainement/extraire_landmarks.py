#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
extraire_landmarks.py — extraction de points de repère MediaPipe
sur un dossier de vidéos de signes isolés, export CSV.

Usage :
    pip install -r entrainement/requirements.txt
    python3 entrainement/extraire_landmarks.py --videos videos/jauvert \
        --sortie data/landmarks.csv --max-videos 200

Format CSV :
    mot,id_video,num_frame,x0..z20 (x,y,z × 21, normalisés)
Les mêmes features que le modèle alphabet (20 points autour du
poignet, taille de main 3D) se déduisent de ce CSV.
"""
import argparse, csv, os

def main():
    import cv2
    import mediapipe as mp
    from mediapipe.tasks import python as mp_python
    from mediapipe.tasks.python import vision

    p = argparse.ArgumentParser()
    p.add_argument("--videos", required=True, help="dossier de vidéos")
    p.add_argument("--sortie", default="data/landmarks.csv")
    p.add_argument("--max-videos", type=int, default=None)
    p.add_argument("--modele", default=None, help="chemin hand_landmarker.task (sinon téléchargé)")
    args = p.parse_args()

    model_path = args.modele or "hand_landmarker.task"
    if not os.path.exists(model_path):
        import urllib.request
        url = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task"
        print("téléchargement du modèle MediaPipe…")
        urllib.request.urlretrieve(url, model_path)

    options = vision.HandLandmarkerOptions(
        base_options=mp_python.BaseOptions(model_asset_path=model_path),
        running_mode=vision.RunningMode.VIDEO, num_hands=2)
    landmarker = vision.HandLandmarker.create_from_options(options)

    fichiers = sorted(f for f in os.listdir(args.videos) if f.endswith((".webm", ".mp4", ".mkv", ".avi")))
    if args.max_videos:
        fichiers = fichiers[: args.max_videos]
    os.makedirs(os.path.dirname(args.sortie) or ".", exist_ok=True)

    ts_global = 0
    rows = 0
    with open(args.sortie, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["mot", "id_video", "num_frame"] + [f"{c}{i}" for i in range(21) for c in ("x", "y", "z")])
        for k, nom in enumerate(fichiers):
            chemin = os.path.join(args.videos, nom)
            cap = cv2.VideoCapture(chemin)
            num_frame = 0
            while True:
                ok, frame = cap.read()
                if not ok:
                    break
                rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                ts_global += 33_333  # horodatage monotone garanti
                res = landmarker.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb), ts_global)
                if res.hand_landmarks:
                    lm = res.hand_landmarks[0]  # main signeuse (la première détectée)
                    coords = []
                    for pt in lm:
                        coords += [round(pt.x, 5), round(pt.y, 5), round(pt.z, 5)]
                    mot = os.path.splitext(nom)[0]
                    w.writerow([mot, nom, num_frame] + coords)
                    rows += 1
                num_frame += 1
            cap.release()
            if (k + 1) % 20 == 0:
                print(f"{k+1}/{len(fichiers)} vidéos, {rows} lignes…")
    print(f"terminé : {args.sortie} ({rows} lignes)")

if __name__ == "__main__":
    main()
