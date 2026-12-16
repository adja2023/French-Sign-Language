# Scripts de génération des données

Ces scripts Python régénèrent les fichiers de données du site à partir des sources publiques (à exécuter depuis la racine du dépôt de travail, pas depuis le dossier du site) :

| Script | Produit | Sources |
| --- | --- | --- |
| `build_lexique.py` | `js/lexique-data.js` | Arborescence [LSF_data](https://huggingface.co/datasets/Langue-des-signes-francaise/LSF_data) (MIT) + API publique du Dico Elix |
| `build_mots_reference.py` | `js/mots-reference.js` | Vidéos LSF_data via MediaPipe (nécessite `libEGL.so.1` / `libGLESv2.so.2` sous Linux) |
| `build_alphabet_model.py` | `js/alphabet-model.js` | [letters.json](https://huggingface.co/CodeEliott/lsf-alphabet) (Apache-2.0) |

Prérequis : `pip install mediapipe opencv-python-headless numpy huggingface_hub`.
