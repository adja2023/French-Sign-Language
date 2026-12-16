# LSF AI — prototype complet de reconnaissance de la Langue des Signes Française

Projet de **Master 1 Intelligence Artificielle**. Site statique (HTML + CSS + JavaScript vanilla, trois fichiers séparés par page) qui embarque des **données LSF réelles** et exécute une **reconnaissance réelle dans le navigateur** — sans backend, sans build, sans dépendance npm.

> Règle absolue du projet : **de la LSF uniquement**. Aucune donnée ASL n'est présente, affichée ou présentée comme de la LSF (voir `donnees.html`).

## Contenu du dossier

| Élément | Rôle |
| --- | --- |
| `index.html`, `reconnaissance.html`, `modele.html`, `resultats.html`, `dictionnaire.html`, `traducteur.html`, `collecte.html`, `donnees.html`, `apropos.html` | Les 9 pages du site (français, accessibles, responsive) |
| `css/styles.css` | Système de design complet |
| `js/lsf-service.js` | **Couche de service** — point unique à remplacer pour brancher votre backend |
| `js/lexique-data.js` | Lexique **généré** : 1 093 mots + 26 lettres, vidéos, définitions Elix |
| `js/alphabet-model.js` | Modèle d'alphabet LSF (26 lettres, Apache-2.0) + inférence JS |
| `js/mots-reference.js` | 28 vecteurs de référence réels pour le kNN de mots |
| `js/lsf-hands.js` | Chargement MediaPipe + boucle de reconnaissance réelle |
| `js/mediapipe-wasm/` | Wasm MediaPipe + modèle `hand_landmarker.task` (≈ 26 Mo) |
| `videos/` | **1 140 vidéos .webm de signes LSF** (LSF_data, licence MIT, ≈ 90 Mo) |
| `entrainement/` | Scripts d'extraction + notebook Kaggle pour entraîner vos modèles |
| `scripts/` (racine du projet) | Scripts Python de génération du lexique et des vecteurs |

## Démarrage rapide

### Dictionnaire, traducteur, pages d'information — ouverture directe
Décompressez le ZIP puis **double-cliquez `index.html`** : tout fonctionne hors ligne (vidéos incluses).

### Reconnaissance caméra (reconnaissance réelle)
MediaPipe charge son wasm par `fetch` : pour le mode caméra, servez le dossier via HTTP local :

```bash
cd lsf-ai
python3 -m http.server 8000
# puis ouvrez http://localhost:8000/reconnaissance.html
```

Avec une connexion Internet, le mode caméra fonctionne aussi en ouverture directe (repli automatique sur CDN). Sans caméra, le **mode démo** simule des prédictions (badge « Simulation »).

## Ce qui est réel vs simulé

| Réel (exécuté / mesuré) | Simulé (badgé « Simulation » / « Valeur fictive ») |
| --- | --- |
| 1 140 vidéos de signes embarquées | Mode démo de la page Reconnaissance |
| Reconnaissance caméra : 26 lettres d'alphabet + 28 mots (kNN) | Scénario scripté de la page « avec le modèle » |
| 93 % — référence publiée du modèle alphabet (5 signeurs jamais vus) | Barres de comparaison de modèles + matrice 5×5 |
| Définitions françaises du Dico Elix (instantané + API en ligne) | Mode démo uniquement |
| Recherche en ligne : 27 904 signes du Dico Elix | « Signes assemblés en phrase » du traducteur |

Sous **60 % de confiance**, l'interface affiche « Signe incertain » plutôt qu'un résultat erroné — en démo comme en réel.

## Reconnaissance : comment ça marche

1. `getUserMedia` ouvre la caméra (rien n'est enregistré ni envoyé) ;
2. MediaPipe Hands (wasm local) détecte 21 points par main à chaque frame ;
3. Les 20 points autour du poignet sont normalisés (features du modèle alphabet) ;
4. Deux recognizers s'exécutent en parallèle :
   - **alphabet** : réseau 60 → 128 → 64 → 26 (ReLU + softmax), probabilités lissées sur 8 frames ;
   - **mots** : kNN cosinus contre les 28 vecteurs de référence (moyenne temporelle de vraies vidéos) ;
5. Le meilleur candidat (lettre ou mot) est affiché avec sa confiance.

## Remplacer la couche de service par votre backend (FastAPI)

`js/lsf-service.js` est le **seul** fichier à modifier — les signatures restent identiques :

```js
async predict() {
  const r = await fetch('/api/predict', { method: 'POST' });
  return await r.json();  // { mot, confiance, hypotheses, incertain, simule, ... }
}
```

## Entraîner vos propres modèles

Voir `entrainement/README.md`. En résumé :

```bash
pip install -r entrainement/requirements.txt
python3 entrainement/extraire_landmarks.py --videos videos/jauvert --sortie data/landmarks.csv --max-videos 200
```

Puis ouvrez `entrainement/entrainer_modele.ipynb` dans **Kaggle** (GPU gratuit) : extraction MediaPipe, baselines kNN / SVM / MLP, matrice de confusion, export JSON compatible `js/mots-reference.js`. Pour le continu (phrases), le notebook pointe vers **MEDIAPI-SKEL** (27 h, CC BY-NC 4.0).

## Sources de données et licences

| Source | Usage dans le projet | Licence |
| --- | --- | --- |
| [LSF_data (Hugging Face)](https://huggingface.co/datasets/Langue-des-signes-francaise/LSF_data) | 1 140 vidéos du dictionnaire | MIT |
| [Dico Elix](https://dico.elix-lsf.fr) | Définitions françaises, recherche en ligne, vidéos complémentaires (© Signes de sens — cités et liés) | Accès public via API officielle |
| [CodeEliott/lsf-alphabet](https://huggingface.co/CodeEliott/lsf-alphabet) | Modèle d'alphabet LSF embarqué | Apache-2.0 |
| [MediaPipe](https://ai.google.dev/edge/mediapipe) | Détection de mains (wasm + `.task`) | Apache-2.0 |
| [MEDIAPI-SKEL](https://hdl.handle.net/11403/mediapi-skel/v2) | Corpus continu pour l'entraînement (non embarqué) | CC BY-NC 4.0 |

Détail complet : page `donnees.html` du site.

## Regénérer les données

Les scripts Python de la racine du projet (dossier `scripts/` du dépôt de travail) régénèrent :

- `build_lexique.py` — lexique depuis l'arborescence LSF_data + instantané Elix ;
- `build_mots_reference.py` — vecteurs kNN depuis les vidéos ;
- `build_alphabet_model.py` — encapsule `letters.json` en module JS.

## Limites connues

- 1 exemple par mot pour le kNN : précision limitée, à améliorer avec la page Collecte ;
- Le mode caméra exige `localhost`/HTTPS (contexte sécurisé du navigateur) ;
- La recherche en ligne Elix nécessite Internet ;
- « Signe incertain » sous 60 % : le prototype préfère l'absence de réponse à une réponse erronée ;
- La reconnaissance de phrases complètes et la traduction automatique LSF↔français sont **hors périmètre**.


## Nouveautés de cette version (collecte réelle, reconnaissance personnelle, sécurité ECC)

| Fonction | Fichiers | Ce que ça fait |
| --- | --- | --- |
| Collecte réelle | `collecte.html`, `js/collecte.js` | Après consentement : caméra + MediaPipe, 3 s de points de repère (x,y,z de la main signeuse), **jamais d'image**. Choix d'un signe de la liste ou de **n'importe quel mot du dictionnaire** (ex. « papa »). |
| Chiffrement ECC | `js/ecc-secure.js` | Chaque prise : ECDH P-256 éphémère → HKDF-SHA-256 → AES-256-GCM. Clé privée **non exportable** (IndexedDB). Exports signés ECDSA P-256. « Supprimer mes données » efface prises **et** clés. |
| Reconnaissance personnelle | `js/perso.js` (+ `lsf-hands.js`) | DTW entre le mouvement récent et vos prises (≥ 3 par signe). Badge « Personnel · vos prises chiffrées ». |
| Serveur HTTPS ECC | `securite/` | `sh securite/make_ecc_cert.sh` puis `python3 securite/serve_https.py` : TLS 1.2/1.3, certificat ECDSA P-256, suites ECDHE-ECDSA, en-têtes CSP / nosniff / Referrer-Policy / Permissions-Policy. |

Pour que « papa » (ou tout autre signe) soit reconnu : page Collecte → mot « papa » → 5 à 10 prises → page Reconnaissance → mode Caméra.
