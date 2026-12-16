# LSF AI — livrable (prototype de recherche, Master 1 IA)

**But :** reconnaissance de signes isolés de la Langue des Signes Française (LSF) et aide à l'écriture en français, dans le navigateur, sans serveur.

## Lancer
`python3 -m http.server 8000` dans ce dossier, puis http://localhost:8000 (Chrome ou Edge). Variante HTTPS ECC : `sh securite/make_ecc_cert.sh` puis `python3 securite/serve_https.py`.

## Ce qui fonctionne (testé)
| Fonction | Page | Remarque |
|---|---|---|
| Dictionnaire : 1 119 entrées, 1 140 vidéos, recherche, filtres | Dictionnaire | vidéos issues de LSF_data (voir LICENCES.md) |
| Texte → LSF (mot à mot, vidéos) | Traducteur | pas une traduction grammaticale |
| Reconnaissance des 26 lettres | Reconnaissance | modèle tiers (précision annoncée par son auteur, non vérifiée) |
| Reconnaissance de **vos** signes (DTW sur points de repère) | Reconnaissance + Collecte | ≥ 3 prises par signe ; prises intégrées dans `data/prises-integrees.json` |
| Création d'un nouveau mot, vidéo de référence, pack de base de 29 mots | Collecte | aucune image enregistrée, seulement des points de repère |
| Segmentation automatique : un mot par geste (main absente 0,7 s) | Reconnaissance | construit la phrase mot à mot |
| Reformulation en français par règles simples | Reconnaissance | suggestion « à vérifier », pas de la traduction |
| Évaluation réelle de vos prises (prise par prise et **par signeur**, matrice de confusion) | Résultats | remplace les chiffres d'exemple ; champ « Signeur » dans Collecte |
| **Enregistrer un mot directement sur la page Apprentissage** (on tape le mot, on signe, 3 s par prise, caméra + consentement) | Apprentissage | mot du dictionnaire ou nouveau mot |
| Réseau de neurones (MLP) entraîné dans le navigateur, comparé au DTW, courbes perte/précision | Apprentissage | en JavaScript pur, augmentation de données, test par signeur si ≥ 2 pseudos |
| Apprentissage fédéré **simulé** : masquage des mises à jour par secrets ECDH, signatures ECDSA, comparaison au centralisé | Apprentissage | simulation sur un seul ordinateur ; démontre le mécanisme, pas un gain de précision |
| « Pourquoi ce mot ? » : top-3 (distance ÷ seuil), trajectoire de l'index vs enregistrement retenu, second avis du réseau | Reconnaissance | |
| Courbe d'apprentissage (précision selon le nombre de prises) et conseils sur les signes confondus | Résultats | |
| Assistant qualité (visibilité de la main, mouvement, cohérence) et « Annuler la dernière prise » | Collecte | |
| Reformulation par modèle de langue **branchable** (service FastAPI optionnel, aucun modèle fourni) | Reconnaissance + `backend/` | par défaut : règles locales |
| Chiffrement local ECDH P-256 + AES-256-GCM, exports signés ECDSA, serveur HTTPS ECDSA | Collecte / `securite/` | protège les données au repos |

## Expériences et documents pour le mémoire
- `resultats/inter_signeurs.png|csv|md` : expérience inter-signeurs (script `entrainement/experiences_inter_signeurs.py`, données `entrainement/landmarks_videos/`).
- `THESE_sections.md` : sections rédigées (problématique, architecture, méthodes, expérience 1 avec chiffres réels, limites, éthique, travaux futurs). `PROTOCOLE_ENREGISTREMENT.md` : 30 min en solo pour vos chiffres.

## Important : tests et chiffres
Les nouvelles fonctions ont été testées avec des **données de pratique** (variantes artificielles des vidéos du dictionnaire, voir `tests/pratique/`). Ces essais prouvent que le code fonctionne ; leurs pourcentages ne sont **pas** des résultats scientifiques et ne doivent pas figurer dans le mémoire. Vos chiffres viennent de VOS enregistrements (`PROTOCOLE_ENREGISTREMENT.md`).

## Ce qui ne fonctionne pas (à dire clairement)
- **Apprendre à partir des vidéos du dictionnaire seule** : testé en inter-signeurs (références d'un signeur, requêtes d'un autre, 144 mots) : 5 % en 1er choix, 16 % dans les 5 premiers, contre 0,7 % au hasard. Un exemple par mot et par signeur ne permet pas de reconnaître un autre signeur. Voir `REVIEW.md` et `tests/`.
- **Traduction continue de phrases LSF → français** : non réalisée (problème de recherche ouvert : segmentation continue, grammaire propre à la LSF, grands corpus continus).
- Reconnaissance de mots : fonctionne pour les signes enregistrés, surtout par la même personne ; à évaluer sur des signeurs non vus.
- Mode démo : simulation d'interface, aucune reconnaissance.

## Pistes (travail du mémoire)
1. Plusieurs signeurs × 20–30 mots, évaluation séparée par signeur (matrice de confusion).
2. Entraîner un LSTM / 1D-CNN sur les exports et le comparer au DTW actuel ; ajouter MEDIAPI-SKEL / LSFB-ISOL (LSFB = langue des signes belge francophone, à signaler).
3. Segmentation continue puis reformulation par modèle de langue (backend FastAPI, non implémenté ici).

## Données, licences, éthique
Aucune vidéo de caméra n'est enregistrée ni envoyée. Les vidéos du dictionnaire viennent de sources tierces : ne pas les publier sans autorisation (voir `LICENCES.md`). Les prédictions peuvent être erronées.

## Mise à jour (décembre 2026)
- **Nouveau : « Qui décide du mot ? »** (page Reconnaissance) : DTW (défaut) ou réseau de neurones entraîné (probabilité ≥ 80 % et marge ≥ 15 points, sinon « signe incertain »). Si aucun réseau n'est enregistré, le DTW reste actif. Testé uniquement sur données synthétiques (chemin de code) : à valider avec VOS enregistrements.
- **Mémoire PDF** : `rapport/Memoire_LSF_AI.pdf`, régénérable par `python3 rapport/build_rapport.py` (chiffres de l'expérience 1 lus dans `resultats/inter_signeurs.csv`).
- **Toujours à faire par vous** : enregistrer vos signes (`data/prises-integrees.json` est vide), tester avec une vraie webcam, ≥ 2 pseudos, puis renseigner `MES_RESULTATS` dans `rapport/build_rapport.py`.
