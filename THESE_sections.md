# Sections rédigées pour le mémoire (brouillon à relire et adapter)

> Les chiffres de la section 4 sont réels (script `entrainement/experiences_inter_signeurs.py`). Les parties marquées **[À COMPLÉTER]** attendent VOS enregistrements : ne mettez aucun chiffre inventé.

## 1. Problématique et objectifs
La Langue des Signes Française (LSF) est une langue visuelle à part entière, avec sa propre grammaire. Ce projet explore un prototype de **reconnaissance de signes isolés** dans le navigateur et d'**aide à l'écriture en français**. Il ne vise pas la traduction de phrases continues, qui reste un problème de recherche ouvert. Question de recherche : *avec quelques exemples par signe, jusqu'où un système fondé sur les points de repère des mains généralise-t-il à un autre signeur, et comment cette généralisation évolue-t-elle avec la taille du vocabulaire ?*

## 2. Architecture
Caméra → MediaPipe Hands (21 points de repère par main) → normalisation (centrage sur le poignet, échelle = taille de la main) → séquence de caractéristiques → (a) modèle d'alphabet pré-entraîné (lettres), (b) comparaison par DTW avec les prises enregistrées (mots) → segmentation par geste (main absente 0,7 s) → phrase mot à mot → reformulation par règles (suggestion). Tout s'exécute dans le navigateur ; une couche `LSFService` isole l'accès aux données pour brancher plus tard un service Python/FastAPI. Les prises sont chiffrées localement (ECDH P-256, HKDF-SHA-256, AES-256-GCM) et les exports signés (ECDSA P-256).

## 3. Méthodes
- **Points de repère** : MediaPipe Hands ; aucune image n'est conservée.
- **Caractéristiques** : coordonnées centrées/normalisées (63 valeurs par image) ; variante invariante à la rotation (210 distances entre points).
- **Mise en correspondance** : DTW (fenêtre de Sakoe-Chiba de 6) sur des séquences ré-échantillonnées à 24 images ; seuil d'acceptation = distance moyenne intra-signe × sensibilité, avec marge sur le 2e candidat.
- **Réseau de neurones** : MLP 720→48→K (ReLU, softmax, Adam), entrée 12 images × 60 caractéristiques, augmentation (vitesse ±15 %, décalage, bruit), entraîné dans le navigateur ; comparé au matching DTW sur les mêmes prises de test.
- **Apprentissage fédéré (simulation)** : chaque signeur est un participant ; seules les mises à jour du modèle sont partagées, masquées par des masques issus d'un secret ECDH P-256 par paire (les masques s'annulent dans la somme) et signées ECDSA ; comparé à l'entraînement centralisé.
- **Aide à l'enregistrement** : assistant qualité (visibilité de la main, mouvement, distance DTW aux prises précédentes du même signe).
- **Évaluation** : « leave-one-take-out » et « leave-one-signer-out » (page Résultats), matrice de confusion.

## 4. Expérience 1 — généralisation inter-signeurs avec un exemple par mot (données publiques)
*Protocole.* Références : 144 mots signés par un signeur (collection « jauvert »). Requêtes : le même mot signé par un autre signeur (43 requêtes : 32 « education-nationale », 11 « elix »). Pour chaque taille de vocabulaire candidat N, 40 tirages aléatoires de N−1 distracteurs ; on mesure le rang du bon mot. Hasard : 1/N en top-1.

| Méthode | N=10 | N=20 | N=40 | N=80 | N=144 |
|---|---|---|---|---|---|
| DTW coordonnées (top-1) | 16,5 % | 8,7 % | 5,2 % | 4,7 % | 4,7 % |
| DTW distances inv. rotation (top-1) | 24,7 % | 17,2 % | 11,6 % | 6,7 % | 2,3 % |
| Forme de main statique (top-1) | 25,4 % | 15,3 % | 10,2 % | 4,8 % | 2,3 % |
| Hasard (top-1) | 10,0 % | 5,0 % | 2,5 % | 1,2 % | 0,7 % |

Figure : `resultats/inter_signeurs.png` (courbes top-1 et top-5 en fonction de N).

*Lecture.* Avec un seul exemple par mot et un autre signeur, la performance est au-dessus du hasard (environ 2 à 2,5 fois pour N=10), mais elle s'effondre quand le vocabulaire grandit : à N=144, le top-1 reste proche de 2–5 %. Un entraînement par réseau de neurones sur des données augmentées (rotation, échelle, vitesse, miroir, bruit) n'a pas fait mieux dans un essai préliminaire (top-1 5 %, top-5 16 % pour 144 mots).
*Limites.* Seulement 43 requêtes (intervalles de confiance larges) ; un seul signeur de référence ; points de repère d'une seule main ; vidéos de qualité hétérogène. Conclusion : **un exemple par mot d'un seul signeur ne suffit pas** ; il faut plusieurs exemples de plusieurs signeurs.

## 5. Expérience 2 — vos propres enregistrements **[À COMPLÉTER]**
Après avoir enregistré 10 à 30 mots (≥ 5 prises par mot, au moins 2 pseudos) : page Résultats → « Calculer l'évaluation ». Reportez ici : nombre de signes, de prises, de signeurs ; exactitude prise par prise et **par signeur** ; matrice de confusion ; paires de signes confondues et explication possible (formes de main proches, mouvements proches).

## 5 bis. Expériences 3 et 4 **[À COMPLÉTER]**
Expérience 3 : réseau de neurones contre DTW sur vos prises (page Apprentissage, test par signeur si ≥ 2 pseudos) : reportez les deux exactitudes, la taille du jeu de données et le hasard. Expérience 4 : apprentissage fédéré simulé contre centralisé (6 rondes) : reportez les deux exactitudes, et le résidu de masquage / la corrélation affichés. Précisez que les participants sont simulés sur une seule machine et que la différence de précision, sur un petit jeu de données, n'est pas concluante.

## 6. Limites
Vocabulaire restreint ; peu de signeurs ; main signeuse seule (pas de visage ni de deuxième main) alors que la LSF utilise l'expression faciale et l'espace ; signes isolés avec pause ; reformulation par règles sans modèle de langue ; modèle d'alphabet tiers dont la précision annoncée n'a pas été vérifiée ; prototype non validé par des locuteurs de la LSF.

## 7. Éthique et confidentialité
Consentement explicite avant toute caméra ; aucune image ni vidéo conservée, uniquement des coordonnées ; chiffrement local et suppression complète à la demande ; aucune donnée envoyée à un serveur. Les vidéos du dictionnaire proviennent de sources tierces (voir `LICENCES.md`) et ne doivent pas être redistribuées sans autorisation. Les prédictions peuvent être erronées et ne constituent pas une traduction.

## 8. Travaux futurs
(1) Corpus multi-signeurs et évaluation par signeur ; (2) LSTM / 1D-CNN comparés à la base DTW ; (3) deux mains et visage ; (4) segmentation continue puis reformulation par modèle de langue (backend FastAPI) ; (5) corpus publics (MEDIAPI-SKEL, LSFB-ISOL, avec la précision que LSFB est la langue des signes belge francophone) ; (6) validation par des locuteurs de la LSF.
