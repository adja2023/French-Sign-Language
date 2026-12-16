#!/usr/bin/env python3
"""Expérience : généralisation INTER-SIGNEURS avec UN exemple par mot (vidéos publiques du dictionnaire).

Références : vidéos du signeur « jauvert ». Requêtes : le MÊME mot signé par un AUTRE signeur
(« education-nationale » ou « elix »). On mesure à quelle fréquence le bon mot est classé 1er / dans les 5 premiers
selon la taille du vocabulaire candidat N (le hasard donne 1/N).
Entrée : points de repère déjà extraits (entrainement/landmarks_videos/*.npy, voir extract_landmarks_from_videos.py).
Sortie : resultats/inter_signeurs.csv, .png, .md
Usage : python3 entrainement/experiences_inter_signeurs.py
"""
import glob, os, csv
import numpy as np
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(os.path.dirname(HERE), "resultats")
os.makedirs(OUT, exist_ok=True)
N_FR, BANDE, TIRAGES = 24, 6, 40
rng = np.random.default_rng(0)

def reechantillonner(f, n=N_FR):
    i = np.linspace(0, len(f) - 1, n); a = np.floor(i).astype(int); b = np.minimum(a + 1, len(f) - 1); w = (i - a)[:, None]
    return f[a] * (1 - w) + f[b] * w
def coords(s):                       # coordonnées centrées sur le poignet, normalisées par la taille de la main
    x = s - s[:, 0:1, :]; sc = np.linalg.norm(s[:, 9, :2] - s[:, 0, :2], axis=1)[:, None, None] + 1e-6
    return (x / sc).reshape(len(s), -1)
IU = np.triu_indices(21, 1)
def distances(s):                    # distances entre les 21 points : invariantes à la rotation
    d = np.linalg.norm(s[:, :, None, :] - s[:, None, :, :], axis=-1)[:, IU[0], IU[1]]
    return d / (np.linalg.norm(s[:, 9] - s[:, 0], axis=1)[:, None] + 1e-6)
def dtw(A, B):
    n, m = len(A), len(B); D = np.full((n + 1, m + 1), 1e9); D[0, 0] = 0
    for i in range(1, n + 1):
        for j in range(max(1, i - BANDE), min(m, i + BANDE) + 1):
            D[i, j] = np.linalg.norm(A[i - 1] - B[j - 1]) + min(D[i - 1, j], D[i, j - 1], D[i - 1, j - 1])
    return D[n, m] / (n + m)

brut = {}
for p in glob.glob(os.path.join(HERE, "landmarks_videos", "*.npy")):
    c, w = os.path.basename(p)[:-4].split("__"); a = np.load(p)
    if len(a) >= 8: brut[(c, w)] = a
refs = sorted(w for (c, w) in brut if c == "jauvert")
req = [(c, w) for (c, w) in sorted(brut) if c != "jauvert" and w in refs]
print(f"{len(refs)} mots de référence, {len(req)} requêtes inter-signeurs")

METHODES = {"DTW coordonnées": (coords, False), "DTW distances (inv. rotation)": (distances, False), "Forme de main statique": (distances, True)}
mat = {}
for nom, (F, statique) in METHODES.items():
    T = {w: reechantillonner(F(brut[("jauvert", w)])) for w in refs}
    M = np.zeros((len(req), len(refs)))
    for qi, (c, w) in enumerate(req):
        q = reechantillonner(F(brut[(c, w)]))
        for ri, r in enumerate(refs):
            M[qi, ri] = np.linalg.norm(q.mean(0) - T[r].mean(0)) if statique else dtw(q, T[r])
    mat[nom] = M

tailles = [t for t in (10, 20, 40, 80, len(refs)) if t <= len(refs)]
lignes = []
for nom, M in mat.items():
    for N in tailles:
        t1 = t5 = 0.0
        for qi, (c, w) in enumerate(req):
            vrai = refs.index(w)
            for _ in range(TIRAGES):
                autres = rng.choice([i for i in range(len(refs)) if i != vrai], N - 1, replace=False)
                cand = np.concatenate([[vrai], autres]); rang = int(np.sum(M[qi, cand] < M[qi, vrai])) + 1
                t1 += rang == 1; t5 += rang <= 5
        k = len(req) * TIRAGES
        lignes.append((nom, N, round(100 * t1 / k, 1), round(100 * t5 / k, 1), round(100 / N, 1), round(100 * min(5, N) / N, 1)))
with open(os.path.join(OUT, "inter_signeurs.csv"), "w", newline="") as f:
    w = csv.writer(f); w.writerow(["methode", "N_candidats", "top1_%", "top5_%", "hasard_top1_%", "hasard_top5_%"]); w.writerows(lignes)
with open(os.path.join(OUT, "inter_signeurs.md"), "w") as f:
    f.write("| Méthode | N | Top-1 | Top-5 | Hasard top-1 | Hasard top-5 |\n|---|---|---|---|---|---|\n")
    for l in lignes: f.write(f"| {l[0]} | {l[1]} | {l[2]} % | {l[3]} % | {l[4]} % | {l[5]} % |\n")
fig, ax = plt.subplots(1, 2, figsize=(11, 4))
for k, titre in ((2, "Top-1"), (3, "Top-5")):
    for nom in METHODES:
        pts = [(l[1], l[k]) for l in lignes if l[0] == nom]; ax[k - 2].plot(*zip(*pts), marker="o", label=nom)
    ax[k - 2].plot(tailles, [l[k + 2] for l in lignes[:len(tailles)]], "k--", label="hasard")
    ax[k - 2].set_xlabel("taille du vocabulaire candidat N"); ax[k - 2].set_ylabel(f"{titre} (%)"); ax[k - 2].set_title(f"{titre} : un exemple par mot, signeur différent"); ax[k - 2].grid(alpha=.3)
ax[0].legend(fontsize=8); plt.tight_layout(); plt.savefig(os.path.join(OUT, "inter_signeurs.png"), dpi=150)
print(open(os.path.join(OUT, "inter_signeurs.md")).read())
