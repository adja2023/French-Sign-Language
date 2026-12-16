#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
build_lexique.py — construit js/lexique-data.js à partir :
  1. de l'arborescence du dataset HF « LSF_data » (MIT) : /tmp/lsf_tree_all.json
  2. d'un instantané de métadonnées du Dico Elix (api.elix-lsf.fr/words)
Les vidéos (déjà téléchargées dans videos/<collection>/<nom>.webm) sont
renommées en slugs ASCII ; le mapping mot <-> fichier est enregistré ici.

Sortie : download/lsf-ai/js/lexique-data.js  (+ /tmp/lexique_report.json)
"""
import json, os, re, shutil, sys, time, unicodedata, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

BASE = "/home/z/my-project/download/lsf-ai"
VIDEOS = os.path.join(BASE, "videos", "videos")     # dossier tel que téléchargé
OUT_JS = os.path.join(BASE, "js", "lexique-data.js")
CACHE = "/tmp/elix_cache.json"
UA = {"User-Agent": "LSF-AI-M1-research/1.0 (prototype académique)"}

# ---------------------------------------------------------------- slugs
def slugify(s):
    s = unicodedata.normalize("NFD", s).encode("ascii", "ignore").decode()
    s = s.lower().strip()
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s or "signe"

# ---------------------------------------------------------------- catégories (classement automatique transparent)
REGLES = [
    ("salutations", ["bonjour", "salut", "bonsoir", "au revoir", "bienvenue", "coucou", "adieu", "bye", "hello", "bonne nuit", "a bientot", "à bientôt", "bonne journée"]),
    ("politesse",   ["merci", "pardon", "s il vous plait", "excuse", "de rien", "félicitations", "felicitations", "bienvenue", "bravo", "bless you"]),
    ("famille",     ["famille", "mere", "pere", "mere", "papa", "maman", "frere", "soeur", "enfant", "bebe", "grand-mere", "grand-pere", "oncle", "tante", "cousin", "cousine", "fils", "fille", "mariage", "ami", "amie", "copain", "copine", "grandir", "beau-pere", "belle-mere", "neveu", "niece", "aieul", "parent", "couple", "amoureux", "coeur", "amour"]),
    ("temps",       ["matin", "soir", "midi", "nuit", "demain", "hier", "aujourd hui", "apres-midi", "maintenant", "temps", "heure", "minute", "seconde", "jour", "semaine", "mois", "annee", "an", "date", "calendrier", "horloge", "montre", "tard", "tot", "vite", "lentement", "souvent", "toujours", "jamais", "parfois", "deja", "bientot", "longtemps", "printemps", "ete", "automne", "hiver", "week-end", "weekend", "vacances", "week"]),
    ("couleurs",    ["couleur", "rouge", "bleu", "vert", "jaune", "orange", "violet", "rose", "noir", "blanc", "gris", "marron", "brun", "turquoise", "multicolore", "clair", "fonce"]),
    ("animaux",     ["animal", "chat", "chien", "cheval", "oiseau", "poisson", "vache", "lapin", "loup", "ours", "singe", "lion", "elephant", "souris", "rat", "cochon", "poule", "coq", "canard", "abeille", "papillon", "fourmi", "mouche", "serpent", "grenouille", "tortue", "mouton", "chevre", "ane", "pigeon", "corbeau", "mouette", "dauphin", "baleine", "requin", "pieuvre", "crabe", "escargot", "zoo", "ferme", "chasse", "peche"]),
    ("nourriture",  ["manger", "boire", "eau", "pain", "fromage", "lait", "vin", "biere", "cafe", "the", "repas", "faim", "soif", "cuisine", "cuire", "gateau", "bonbon", "sucre", "sel", "poivre", "huile", "beurre", "oeuf", "viande", "poulet", "boeuf", "porc", "jambon", "poisson", "legume", "fruit", "pomme", "poire", "banane", "orange", "raisin", "fraise", "citron", "tomate", "carotte", "pomme de terre", "salade", "soupe", "riz", "pates", "pate", "farine", "galette", "crepe", "sandwich", "pizza", "burger", "frites", "glace", "chocolat", "cacao", "miel", "confiture", "yaourt", "camembert", "raclette", "fondue", "petit-dejeuner", "dejeuner", "diner", "goüter", "gouter", "apero", "festin", "fete", "restaurant", "menu", "addition", "serveur", "couteau", "fourchette", "cuillere", "assiette", "verre", "tasse", "bouteille", "louche", "casserole", "poele", "four", "frigo", "congelateur", "micro-ondes"]),
    ("corps",       ["corps", "tete", "main", "pied", "oeil", "oreille", "nez", "bouche", "dent", "langue", "cou", "epaule", "bras", "coude", "poignet", "doigt", "pouce", "ongle", "jambe", "genou", "cheville", "dos", "ventre", "poitrine", "cuisse", "peau", "cheveu", "cheveux", "sourcil", "cil", "lèvre", "levre", "oreilles", "yeux", "jambes", "bras", "doigts", "visage", "front", "joue", "menton", "nuque", "taille", "os", "muscle", "sang", "coeur", "poumon", "estomac", "cerveau", "sante", "malade", "maladie", "mal", "douleur", "fatigue", "medecin", "docteur", "infirmiere", "hopital", "pharmacie", "medicament", "vaccin", "dentiste", "lunettes", "auditif", "sourd", "sourde", "surdite", "entendant", "acouphene", "appareil", "cochlee", "cochlée", "implant"]),
    ("maison",      ["maison", "appartement", "chambre", "cuisine", "salon", "salle de bain", "toilettes", "porte", "fenetre", "mur", "plafond", "sol", "escalier", "ascenseur", "lit", "table", "chaise", "canape", "armoire", "commode", "etagere", "fauteuil", "bureau", "tiroir", "cle", "serrure", "lampe", "lumiere", "interrupteur", "miroir", "rideau", "tapis", "tableau", "poster", "coussin", "couverture", "oreiller", "drap", "serviette", "savon", "shampoing", "dentifrice", "brosse", "peigne", "serviette", "machine a laver", "lave-linge", "sechoir", "fer a repasser", "aspirateur", "balai", "poubelle", "jardin", "garage", "cave", "grenier", "toit", "cheminee", "chauffage", "radiateur", "climatisation", "ventilateur", "demenagement", "loyer", "coloc", "colocation", "voisin"]),
    ("transports",  ["voiture", "train", "avion", "velo", "bus", "metro", "tramway", "bateau", "moto", "scooter", "camion", "taxi", "trottinette", "conducteur", "chauffeur", "passager", "conductrice", "gare", "aeroport", "station", "arret", "billet", "carte", "permis", "conduire", "rouler", "voler", "naviguer", "voyage", "voyager", "partir", "arriver", "depart", "arrivee", "retard", "avance", "itineraire", "plan", "gps", "bouchon", "autoroute", "route", "rue", "avenue", "boulevard", "carrefour", "feu", "trottoir", "passage", "vitesse", "vignette", "essence", "station-service", "garage", "mecanicien", "panne", "crevaison", "roue", "volant", "frein", "moteur", "portiere", "ceinture"]),
    ("ecole",       ["ecole", "cours", "livre", "lire", "ecrire", "etudiant", "etudiante", "professeur", "prof", "maitre", "maitresse", "devoir", "lecon", "examen", "note", "classe", "salle", "craie", "tableau", "cahier", "stylo", "crayon", "gomme", "regle", "trousse", "cartable", "universite", "college", "lycee", "maternelle", "creche", "cantine", "cour", "recre", "recreation", "sport", "eps", "mathematiques", "maths", "francais", "histoire", "geographie", "science", "physique", "chimie", "biologie", "svt", "anglais", "espagnol", "allemand", "informatique", "ordinateur", "clavier", "souris", "ecran", "internet", "logiciel", "programme", "code", "intelligence artificielle", "ia", "algorithme", "donnee", "donnees", "recherche", "these", "master", "licence", "doctorat", "diplome", "connaissance", "apprendre", "etudier", "travailler", "reflechir", "comprendre", "savoir", "connaitre", "reviser", "memoriser", "oublier", "reussir", "echouer", "progres", "effort", "concentration", "attention", "distraction", "pause", "bibliotheque", "dictionnaire", "encyclopedie", "journal", "magazine", "article", "auteur", "poesie", "roman", "nouvelle", "conte", "fable", "histoire", "recit", "paragraphe", "phrase", "mot", "lettre", "alphabet", "syllabe", "accent", "ponctuation", "grammaire", "conjugaison", "orthographe", "vocabulaire", "verbe", "nom", "adjectif", "adverbe", "pronoun", "pronom", "preposition", "conjonction", "question", "reponse", "proposition"]),
    ("lieux",       ["ville", "village", "pays", "campagne", "montagne", "mer", "ocean", "plage", "riviere", "fleuve", "lac", "etang", "foret", "bois", "parc", "jardin public", "place", "quartier", "rue", "avenue", "boulevard", "region", "departement", "continent", "monde", "terre", "planete", "univers", "ciel", "soleil", "lune", "etoile", "nuage", "pluie", "neige", "vent", "orage", "tempete", "brouillard", "arc-en-ciel", "eclair", "tonnerre", "grele", "verglas", "canicule", "seisme", "volcan", "tsunami", "inondation", "secheresse", "pollution", "climat", "meteo", "temperature", "degree", "degres", "frontiere", "drapeau", "capitale", "france", "paris", "lyon", "marseille", "toulouse", "bordeaux", "lille", "nantes", "strasbourg", "nice", "rennes", "dijon", "grenoble", "angers", "reims", "le mans", "saint-etienne", "toulon", "montpellier", "clermont", "albi", "avignon", "biarritz", "belgique", "bruxelles", "suisse", "allemagne", "allemagne", "espagne", "italie", "portugal", "angleterre", "royaume-uni", "irlande", "australie", "canada", "usa", "amerique", "chine", "japon", "inde", "russie", "bresil", "argentine", "mexique", "egypte", "maroc", "algerie", "tunisie", "senegal", "mali", "cote d ivoire", "nigeria", "afrique", "asie", "europe", "oceanie", "antilles", "corse", "bretagne", "normandie", "provence", "alsace", "savoie", "auvergne", "pyrenees", "alpes", "vosges", "jura", "loire", "seine", "rhone", "garonne", "loiret", "paris", "avers", "aberdare", "aberdour", "abergavenny"]),
    ("activites",   ["sport", "football", "basket", "tennis", "natation", "course", "marche", "randonnee", "escalade", "ski", "surf", "velo", "danse", "musique", "chant", "piano", "guitare", "violon", "flute", "batterie", "theatre", "cinema", "film", "spectacle", "concert", "festival", "expo", "musee", "peinture", "dessin", "sculpture", "photo", "photographie", "video", "jeu", "jouer", "joueur", "jeux", "carte", "echecs", "puzzle", "cartes", "ballon", "raquette", "maillot", "chaussures", "gagne", "gagner", "perdre", "perdu", "match", "competition", "champion", "equipe", "arbitre", "but", "point", "score", "victoire", "defaite", "egalite", "entree", "sortie", "mi-temps", "prolongation", "penalty", "corner", "carton", "entrainement", "coach", "gymnastique", "yoga", "pilates", "fitness", "musculation", "karate", "judo", "boxe", "escrime", "tir a l arc", "golf", "rugby", "handball", "volley", "badminton", "ping-pong", "bowling", "billard", "patinage", "roller", "skate", "planche", "plongee", "kayak", "canoë", "canoe", "voile", "windsurf", "parapente", "parachute", "speleologie", "spéléologie"]),
    ("meteo-nature",["meteo", "temperature", "soleil", "lune", "etoile", "ciel", "nuage", "pluie", "parapluie", "neige", "vent", "orage", "tempete", "brouillard", "gel", "verglas", "arc-en-ciel", "eclair", "tonnerre", "grele", "canicule", "tornade", "ouragan", "seisme", "volcan", "incendie", "inondation", "secheresse", "glaciation", "pollution", "climat", "nature", "arbre", "fleur", "plante", "fleur", "rose", "tulipe", "marguerite", "tournesol", "feuille", "branche", "racine", "tronc", "foret", "bois", "herbe", "prairie", "champ", "jardin", "montagne", "colline", "vallee", "mer", "plage", "sable", "rocher", "pierre", "caillou", "sable", "coquillage", "algue", "corail", "campagne", "ferme", "moisson", "recolte", "semailles", "labour", "traktor", "tracteur", "charrue", "moissonneuse", "betail", "elevage", "berger", "bergerie", "etable", "poulailler", "porcherie", "ruche", "miel", "environnement", "ecologie", "recyclage", "tri", "dechets", "compost", "energie", "solaire", "eolienne", "hydraulique", "nucleaire", "carburant", "essence", "gazole", "electricite", "courant", "batterie", "recharge"]),
    ("verbes",      ["aller", "venir", "partir", "arriver", "entrer", "sortir", "monter", "descendre", "courir", "marcher", "nager", "voler", "rouler", "conduire", "s arreter", "commencer", "finir", "continuer", "recommencer", "reprendre", "attendre", "chercher", "trouver", "perdre", "donner", "recevoir", "prendre", "poser", "mettre", "enlever", "ouvrir", "fermer", "tourner", "pousser", "tirer", "lancer", "attraper", "tenir", "lacher", "casser", "reparer", "construire", "detruire", "creer", "fabriquer", "dessiner", "peindre", "ecrire", "lire", "compter", "calculer", "mesurer", "peser", "acheter", "vendre", "payer", "emprunter", "preter", "garder", "perdre", "gagner", "choisir", "decider", "penser", "croire", "douter", "comprendre", "savoir", "connaitre", "apprendre", "enseigner", "expliquer", "montrer", "regarder", "voir", "entendre", "ecouter", "sentir", "toucher", "gouter", "parler", "dire", "raconter", "demander", "repondre", "repondre", "questionner", "discuter", "argumenter", "convaincre", "accepter", "refuser", "autoriser", "interdire", "permettre", "oser", "pouvoir", "devoir", "vouloir", "aimer", "adorer", "detester", "preferer", " esperer", "craindre", "s inquieter", "se calmer", "rire", "sourire", "pleurer", "crier", "chuchoter", "chanter", "siffler", "se taire", "silence", "dormir", "reveiller", "se lever", "se coucher", "s asseoir", "rester", "habiter", "loger", "demenager", "travailler", "se reposer", "se detendre", "s amuser", "jouis", "jouir", "se battre", "disputer", "se disputer", "s entendre", "s aider", "aider", "servir", "utiliser", "employer", "essayer", "reussir", "echouer", "progresser", "ameliorer", "changer", "transformer", "devenir", "grandir", "vieillir", "naitre", "mourir", "vivre", "exister", "sembler", "paraître", "paraitre", "apparaître", "apparaitre", "disparaître", "disparaitre", "suivre", "preceder", "precéder"]),
]
FALLBACK = "vocabulaire"

def categoriser(mot):
    m = slugify(mot)
    for cat, mots in REGLES:
        if m in [slugify(x) for x in mots]:
            return cat
    # quelques règles par suffixe / préfixe
    if m.endswith(("tion", "ment", "ure", "age")) and any(k in m for k in ["act", "construct", "prepar", "anim"]):
        return FALLBACK
    return FALLBACK

# ---------------------------------------------------------------- Elix
def elix_query(mot, session_cache):
    if mot in session_cache:
        return session_cache[mot]
    url = "https://api.elix-lsf.fr/words?q=" + urllib.parse.quote(mot)
    data = None
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=25) as r:
                data = json.load(r)
            break
        except Exception as e:
            if attempt == 2:
                data = {"erreur": str(e)}
            else:
                time.sleep(1.5 * (attempt + 1))
    time.sleep(0.15)  # politesse
    res = None
    if data and data.get("data"):
        # choisir le sens avec une vidéo de signe, sinon le premier sens avec une définition
        best = None
        for w in data["data"]:
            for m in w.get("meanings", []):
                if m.get("wordSigns"):
                    best = (w, m); break
            if best: break
        if not best:
            for w in data["data"]:
                for m in w.get("meanings", []):
                    if m.get("definition") or m.get("definitionSigns"):
                        best = (w, m); break
                if best: break
        if best:
            w, m = best
            res = {
                "definition": m.get("definition"),
                "wordSigns": (m.get("wordSigns") or [])[:2],
                "definitionSigns": (m.get("definitionSigns") or [])[:1],
            }
    session_cache[mot] = res
    return res

# ---------------------------------------------------------------- main
def main():
    tree = json.load(open("/tmp/lsf_tree_all.json"))
    vids = [e["path"] for e in tree if e["path"].endswith(".webm")]
    cache = json.load(open(CACHE)) if os.path.exists(CACHE) else {}

    # mots uniques + fichiers par mot (normalisés sans accents pour la clé)
    par_mot = {}
    for p in vids:
        partie = p.split("/")
        collection, nom = partie[1], partie[2].replace(".webm", "")
        mot = nom.replace("_", " ").strip()
        par_mot.setdefault(mot, []).append((collection, p))

    print(f"{len(vids)} vidéos, {len(par_mot)} mots uniques")

    # récupérer métadonnées Elix (parallèle doux)
    mots = sorted(par_mot.keys())
    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(lambda w: elix_query(w, cache), mots))
    for w, r in zip(mots, results):
        cache[w] = r
    json.dump(cache, open(CACHE, "w"), ensure_ascii=False)
    ok_elix = sum(1 for r in results if r)
    print(f"Elix : {ok_elix}/{len(mots)} mots avec métadonnées")

    # construire les entrées + déplacer/renommer les vidéos
    entrees = []
    rapport = {"doublons_slug": [], "deplacements": 0}
    slugs_vus = {}
    for mot, fichiers in sorted(par_mot.items()):
        slug = slugify(mot)
        if slug in slugs_vus:
            slug = slug + "-2"
            rapport["doublons_slug"].append(mot)
        slugs_vus[slug] = mot

        fichiers_slugs = []
        for collection, chemin_relatif in fichiers:
            src = os.path.join(BASE, "videos", chemin_relatif)
            dst_dir = os.path.join(BASE, "videos", collection)
            os.makedirs(dst_dir, exist_ok=True)
            dst = os.path.join(dst_dir, slug + ".webm")
            if os.path.exists(src):
                shutil.move(src, dst)
                rapport["deplacements"] += 1
            fichiers_slugs.append({"collection": collection, "fichier": f"videos/{collection}/{slug}.webm"})

        e = cache.get(mot)
        cols = sorted({f["collection"] for f in fichiers_slugs})
        entree = {
            "id": slug,
            "mot": mot,
            "categorie": categoriser(mot),
            "collections": cols,
            "videos": fichiers_slugs,
        }
        if e:
            entree["elix"] = {
                "definition": e["definition"],
                "page": "https://dico.elix-lsf.fr/dictionnaire/" + urllib.parse.quote(mot),
            }
            if e["wordSigns"]:
                entree["elix"]["signes"] = [{"video": v["uri"], "image": v.get("image"), "auteur": v.get("author")} for v in e["wordSigns"]]
            if e["definitionSigns"]:
                entree["elix"]["defSignes"] = [{"video": v["uri"], "image": v.get("image")} for v in e["definitionSigns"]]
        entrees.append(entree)

    # entrées alphabet (26 lettres) — reconnues en direct par le modèle public
    for i, lettre in enumerate("abcdefghijklmnopqrstuvwxyz"):
        entrees.append({
            "id": "lettre-" + lettre,
            "mot": lettre.upper(),
            "categorie": "alphabet",
            "collections": [],
            "videos": [],
            "lettre": lettre,
            "dansModele": True,
            "elix": {"page": "https://dico.elix-lsf.fr/dictionnaire/" + lettre,
                     "definition": "Lettre de l'alphabet français, signée en LSF d'une configuration de main spécifique."}
        })

    categories = [
        {"id": "alphabet", "label": "Alphabet"},
        {"id": "salutations", "label": "Salutations"},
        {"id": "politesse", "label": "Politesse"},
        {"id": "famille", "label": "Famille"},
        {"id": "temps", "label": "Temps"},
        {"id": "couleurs", "label": "Couleurs"},
        {"id": "animaux", "label": "Animaux"},
        {"id": "nourriture", "label": "Nourriture"},
        {"id": "corps", "label": "Corps et santé"},
        {"id": "maison", "label": "Maison"},
        {"id": "transports", "label": "Transports"},
        {"id": "ecole", "label": "École et savoir"},
        {"id": "lieux", "label": "Lieux et voyage"},
        {"id": "activites", "label": "Activités et sport"},
        {"id": "meteo-nature", "label": "Météo et nature"},
        {"id": "verbes", "label": "Verbes courants"},
        {"id": "vocabulaire", "label": "Vocabulaire général"}
    ]

    data = {
        "meta": {
            "genere": time.strftime("%Y-%m-%d"),
            "sources": [
                {"nom": "LSF_data (Hugging Face, licence MIT)", "url": "https://huggingface.co/datasets/Langue-des-signes-francaise/LSF_data", "videos": len(vids)},
                {"nom": "Dico Elix (api.elix-lsf.fr)", "url": "https://dico.elix-lsf.fr", "role": "définitions françaises et vidéos complémentaires"}
            ],
            "classement": "Catégories attribuées automatiquement par un dictionnaire de mots-clés français (à valider par une personne signeuse).",
            "totalVidéos": len(vids)
        },
        "categories": categories,
        "entrees": entrees
    }
    js = ("/* ============================================================\n"
          "   lexique-data.js — GÉNÉRÉ PAR scripts/build_lexique.py\n"
          "   Sources réelles : LSF_data (Hugging Face, MIT) + Dico Elix.\n"
          "   Ne pas modifier à la main : régénérer avec le script.\n"
          "   ============================================================ */\n"
          "window.LSF_LEXIQUE = ") + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n"
    with open(OUT_JS, "w", encoding="utf-8") as f:
        f.write(js)
    print("écrit :", OUT_JS, f"({os.path.getsize(OUT_JS)//1024} Ko), {len(entrees)} entrées")
    json.dump(rapport, open("/tmp/lexique_report.json", "w"), ensure_ascii=False, indent=2)

if __name__ == "__main__":
    main()
