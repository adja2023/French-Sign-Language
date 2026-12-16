#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Génère le mémoire (PDF) selon la structure du modèle DIT.
Usage : python3 rapport/build_rapport.py   -> rapport/Memoire_LSF_AI.pdf
Les chiffres de l'expérience 1 sont lus dans resultats/inter_signeurs.csv (aucune saisie manuelle).
Pour ajouter VOS résultats (expériences 2 à 4), éditez le dictionnaire MES_RESULTATS plus bas."""
import csv, os
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import cm
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_JUSTIFY, TA_CENTER
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (BaseDocTemplate, PageTemplate, Frame, Paragraph, Spacer, PageBreak, Table,
                                TableStyle, Image, KeepTogether, Preformatted, NextPageTemplate)
from reportlab.platypus.tableofcontents import TableOfContents

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
OUT = os.path.join(HERE, "Memoire_LSF_AI.pdf")
FD = "/usr/share/fonts/truetype/dejavu/"
pdfmetrics.registerFont(TTFont("DV", FD + "DejaVuSans.ttf")); pdfmetrics.registerFont(TTFont("DV-B", FD + "DejaVuSans-Bold.ttf"))
pdfmetrics.registerFont(TTFont("DV-I", FD + "DejaVuSans-Oblique.ttf")); pdfmetrics.registerFont(TTFont("DV-BI", FD + "DejaVuSans-BoldOblique.ttf"))
pdfmetrics.registerFont(TTFont("DVM", FD + "DejaVuSansMono.ttf"))
pdfmetrics.registerFontFamily("DV", normal="DV", bold="DV-B", italic="DV-I", boldItalic="DV-BI")

BLUE = colors.HexColor("#1F4E79"); ORANGE = colors.HexColor("#C55A11"); GREY = colors.HexColor("#555555")
body = ParagraphStyle("body", fontName="DV", fontSize=9.6, leading=14.2, alignment=TA_JUSTIFY, spaceAfter=6)
small = ParagraphStyle("small", parent=body, fontSize=8.2, leading=11, textColor=GREY, alignment=TA_JUSTIFY)
cap = ParagraphStyle("cap", parent=body, fontName="DV-B", fontSize=8.6, alignment=TA_CENTER, spaceBefore=3, spaceAfter=10)
h1 = ParagraphStyle("h1", fontName="DV-B", fontSize=17, leading=22, textColor=BLUE, spaceBefore=4, spaceAfter=12)
h2 = ParagraphStyle("h2", fontName="DV-B", fontSize=12.2, leading=16, textColor=BLUE, spaceBefore=10, spaceAfter=5)
h3 = ParagraphStyle("h3", fontName="DV-BI", fontSize=10.4, leading=14, textColor=ORANGE, spaceBefore=8, spaceAfter=4)
bullet = ParagraphStyle("bullet", parent=body, leftIndent=14, bulletIndent=3, spaceAfter=3)
cell = ParagraphStyle("cell", fontName="DV", fontSize=8.2, leading=10.6)
cellb = ParagraphStyle("cellb", parent=cell, fontName="DV-B")
code = ParagraphStyle("code", fontName="DVM", fontSize=7, leading=8.8, backColor=colors.HexColor("#F3F3F3"), borderPadding=5, spaceAfter=8)
center = ParagraphStyle("center", parent=body, alignment=TA_CENTER)
coverT = ParagraphStyle("coverT", fontName="DV-B", fontSize=15, leading=21, alignment=TA_CENTER, spaceAfter=6)
coverS = ParagraphStyle("coverS", fontName="DV", fontSize=10.5, leading=16, alignment=TA_CENTER, spaceAfter=3)
coverSb = ParagraphStyle("coverSb", parent=coverS, fontName="DV-B")
tocL = [ParagraphStyle("t0", fontName="DV-B", fontSize=9.6, leading=14, leftIndent=0),
        ParagraphStyle("t1", fontName="DV", fontSize=9, leading=13, leftIndent=14),
        ParagraphStyle("t2", fontName="DV", fontSize=8.4, leading=12, leftIndent=28)]

# ---------- VOS résultats (à remplir après enregistrement ; laisser None tant que non mesuré) ----------
MES_RESULTATS = {
    "nb_signes": None, "nb_prises": None, "nb_signeurs": None,
    "exactitude_prise_par_prise": None, "exactitude_par_signeur": None,
    "acc_reseau": None, "acc_dtw": None, "acc_federe": None, "acc_centralise": None,
}

def P(t, s=body): return Paragraph(t, s)
def B(items): return [Paragraph(i, bullet, bulletText="•") for i in items]
def tbl(rows, widths, head=True, zebra=True):
    data = [[Paragraph(str(c), cellb if (head and r == 0) else cell) for c in row] for r, row in enumerate(rows)]
    t = Table(data, colWidths=widths, repeatRows=1 if head else 0)
    st = [("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#999999")), ("VALIGN", (0, 0), (-1, -1), "TOP"),
          ("LEFTPADDING", (0, 0), (-1, -1), 4), ("RIGHTPADDING", (0, 0), (-1, -1), 4), ("TOPPADDING", (0, 0), (-1, -1), 3), ("BOTTOMPADDING", (0, 0), (-1, -1), 3)]
    if head: st.append(("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#DCE6F2")))
    t.setStyle(TableStyle(st)); return t
def fig(path, w, caption):
    from PIL import Image as PI
    iw, ih = PI.open(path).size
    return KeepTogether([Image(path, width=w, height=w * ih / iw), P(caption, cap)])

class Doc(BaseDocTemplate):
    def __init__(self, fn, **kw):
        BaseDocTemplate.__init__(self, fn, pagesize=A4, leftMargin=2.3 * cm, rightMargin=2.3 * cm, topMargin=2.2 * cm, bottomMargin=2.2 * cm,
                                 title="Reconnaissance de signes isolés de la LSF : DTW, réseau de neurones et apprentissage fédéré simulé", author="[Prénom NOM]", **kw)
        fr = Frame(self.leftMargin, self.bottomMargin, self.width, self.height, id="f")
        self.addPageTemplates([PageTemplate(id="cover", frames=[fr], onPage=lambda c, d: None),
                               PageTemplate(id="main", frames=[fr], onPage=self.foot)])
    def _startBuild(self, filename=None, canvasmaker=None):
        self._k = 0
        BaseDocTemplate._startBuild(self, filename, canvasmaker) if canvasmaker is not None else BaseDocTemplate._startBuild(self, filename)
    def foot(self, c, d):
        c.saveState(); c.setFont("DV", 8); c.setFillColor(GREY)
        c.drawCentredString(A4[0] / 2, 1.2 * cm, "%d" % d.page); c.drawString(self.leftMargin, A4[1] - 1.4 * cm, "Dakar Institute of Technology — Projet informatique, M1 Intelligence Artificielle")
        c.restoreState()
    def afterFlowable(self, fl):
        if isinstance(fl, Paragraph):
            n = fl.style.name
            if n in ("h1", "h2", "h3"):
                lvl = {"h1": 0, "h2": 1, "h3": 2}[n]; txt = fl.getPlainText()
                self._k = getattr(self, "_k", 0) + 1; key = "h%d" % self._k
                self.canv.bookmarkPage(key); self.canv.addOutlineEntry(txt, key, lvl, 0)
                self.notify("TOCEntry", (lvl, txt, self.page, key))

def H1(t): return [PageBreak(), P(t, h1)]

S = []
# ------------------------------------------------------------------ PAGE DE GARDE
S += [Spacer(1, 0.3 * cm), P("Dakar Institute of Technology", ParagraphStyle("dit", fontName="DV-B", fontSize=19, alignment=TA_CENTER, spaceAfter=14))]
lg = os.path.join(HERE, "fig", "logo-000.png")
if os.path.exists(lg):
    from PIL import Image as PI
    iw, ih = PI.open(lg).size; w = 6 * cm; im = Image(lg, width=w, height=w * ih / iw); im.hAlign = "CENTER"; S += [im, Spacer(1, 0.5 * cm)]
S += [P("Habilitation n°3386-21 FEV.2024", coverSb), P("Domaine : Sciences et Technologies", coverSb), P("Département : Informatique", coverSb), P("Spécialité : Intelligence Artificielle", coverSb),
      Spacer(1, 0.8 * cm), P("Projet Informatique", ParagraphStyle("pi", fontName="DV-B", fontSize=14, alignment=TA_CENTER)), Spacer(1, 0.4 * cm),
      P("Présenté par :", coverS), P("[Prénom NOM]", coverSb), Spacer(1, 0.6 * cm), P("SUJET :", ParagraphStyle("su", fontName="DV-B", fontSize=13, alignment=TA_CENTER, spaceAfter=8)),
      P("Reconnaissance de signes isolés de la Langue des Signes Française à partir des points de repère de la main : comparaison DTW / réseau de neurones et apprentissage fédéré simulé, dans le navigateur", coverT),
      Spacer(1, 0.5 * cm), P("Soutenu le [jj/mm/2026]", coverS), P("Année Académique : 2025-2026", coverSb),
      NextPageTemplate("main"), PageBreak()]

# ------------------------------------------------------------------ DÉDICACE / REMERCIEMENTS
S += [P("DÉDICACE", h1), Spacer(1, 1 * cm), P("<i>À mes proches, pour leur soutien constant tout au long de mon parcours. Je leur dédie ce travail en signe de reconnaissance.</i>", body)]
S += H1("REMERCIEMENTS")
S += [P("Au terme de ce projet informatique, je tiens à exprimer ma reconnaissance à toutes les personnes qui ont contribué à sa réalisation."),
      P("Mes remerciements vont en premier lieu au corps enseignant et administratif du Dakar Institute of Technology, pour la qualité de la formation dispensée tout au long de ce Master 1 en Intelligence Artificielle et pour l'encadrement méthodologique qui a permis de mener ce travail dans de bonnes conditions."),
      P("Je remercie également mes collègues de promotion pour les échanges techniques qui ont accompagné ce projet, ainsi que mon entourage personnel pour sa patience durant les périodes de travail intense."),
      P("Je remercie enfin les personnes et les structures qui ont produit et partagé les ressources sur lesquelles ce travail s'appuie (collections de vidéos de LSF, modèles de suivi des mains), dont les crédits figurent en Annexe C.")]

# ------------------------------------------------------------------ GLOSSAIRE
S += H1("GLOSSAIRE")
gl = [["Terme", "Définition"],
      ["LSF", "Langue des Signes Française : langue visuelle et gestuelle à part entière, avec sa propre grammaire (elle n'est pas du français signé)."],
      ["Signe isolé", "Signe produit seul, avec une pause avant et après, par opposition à la langue signée continue."],
      ["MediaPipe Hands", "Bibliothèque de Google qui estime, image par image, la position de 21 points de repère (landmarks) de chaque main."],
      ["Point de repère (landmark)", "Coordonnée (x, y, z) d'une articulation de la main (poignet, phalanges, bouts de doigts)."],
      ["DTW", "Dynamic Time Warping : mesure de distance entre deux séquences qui tolère des différences de vitesse d'exécution."],
      ["Prise", "Un enregistrement d'un signe par un signeur (séquence de points de repère, sans image)."],
      ["MLP", "Perceptron multicouche : réseau de neurones simple (ici 720 → 48 → K, activation ReLU, sortie softmax)."],
      ["Top-1 / Top-5", "Part des requêtes pour lesquelles le bon mot est classé 1er / parmi les 5 premiers."],
      ["Hasard", "Performance d'un tirage aléatoire (1/N en top-1 pour N mots candidats) : repère minimal à dépasser."],
      ["Leave-one-signer-out", "Évaluation où l'on entraîne sur tous les signeurs sauf un, que l'on teste : mesure la généralisation à une personne nouvelle."],
      ["Apprentissage fédéré", "Entraînement où chaque participant garde ses données et ne partage que des mises à jour du modèle."],
      ["Agrégation sécurisée (masquage)", "Technique où chaque mise à jour est masquée par des valeurs aléatoires qui s'annulent dans la somme."],
      ["ECDH / ECDSA / AES-GCM", "Accord de clé, signature et chiffrement authentifié utilisés ici (courbe P-256) pour protéger les prises stockées et exportées."],
      ["Segmentation", "Découpage du flux vidéo en signes successifs (ici : un signe se termine quand la main est absente 0,7 s)."]]
S += [tbl(gl, [4.2 * cm, 11.9 * cm])]

# ------------------------------------------------------------------ RÉSUMÉ / ABSTRACT
S += H1("RÉSUMÉ")
S += [P("Ce projet informatique de Master 1 en Intelligence Artificielle porte sur la reconnaissance de <b>signes isolés de la Langue des Signes Française (LSF)</b>, exécutée entièrement dans le navigateur à partir des points de repère de la main. Un prototype web a été réalisé : suivi des mains par MediaPipe, reconnaissance des mots par comparaison DTW avec des prises enregistrées par l'utilisateur, réseau de neurones (MLP) entraîné dans le navigateur et pouvant, au choix, décider du mot affiché, apprentissage fédéré simulé avec masquage des mises à jour, assistant de collecte, évaluation par signeur, et chiffrement local des données."),
      P("La question de recherche est la suivante : avec peu d'exemples par signe, jusqu'où un système fondé sur les points de repère généralise-t-il à un autre signeur, et comment cette généralisation évolue-t-elle avec la taille du vocabulaire ? Une expérience reproductible a été menée sur 189 vidéos publiques de trois collections : avec <b>un seul exemple par mot et un autre signeur</b>, le meilleur résultat top-1 est de 25,4 % pour 10 mots candidats (hasard : 10 %), mais il tombe à 2–5 % pour 144 mots (hasard : 0,7 %). Un réseau de neurones entraîné sur 21 744 échantillons augmentés n'a pas fait mieux (top-1 5 %, top-5 16 %). La conclusion est que <b>l'exemple unique d'un seul signeur ne suffit pas</b> : il faut plusieurs exemples de plusieurs signeurs."),
      P("Le prototype n'a pas été évalué sur une webcam réelle avec plusieurs signeurs ; les expériences correspondantes sont décrites sous forme de protocole et signalées comme non réalisées. Le projet ne propose pas de traduction de phrases continues, problème de recherche ouvert."),
      P("<b>Mots-clés :</b> langue des signes française, reconnaissance de signes isolés, MediaPipe, DTW, réseau de neurones, apprentissage fédéré, généralisation inter-signeurs, confidentialité.")]
S += H1("ABSTRACT")
S += [P("This Master 1 Artificial Intelligence project addresses the recognition of <b>isolated signs of French Sign Language (LSF)</b>, running entirely in the browser from hand landmarks. A web prototype was built: MediaPipe hand tracking, word recognition by DTW matching against user-recorded takes, a small neural network (MLP) trained in the browser that can optionally decide the displayed word, a simulated federated learning mode with masked updates, a data-collection assistant, per-signer evaluation, and local encryption of stored data."),
      P("The research question is: with few examples per sign, how well does a landmark-based system generalise to another signer, and how does this evolve with vocabulary size? A reproducible experiment on 189 public videos from three collections shows that with <b>one example per word and a different signer</b>, the best top-1 accuracy is 25.4% for 10 candidate words (chance: 10%) and drops to 2–5% for 144 words (chance: 0.7%). A neural network trained on 21,744 augmented samples did not do better (top-1 5%, top-5 16%). One example from one signer is therefore not enough; several examples from several signers are required."),
      P("The prototype was not evaluated with a real webcam and several signers; those experiments are described as protocols and flagged as not performed. Continuous sentence translation is out of scope."),
      P("<b>Keywords:</b> French Sign Language, isolated sign recognition, MediaPipe, DTW, neural network, federated learning, cross-signer generalisation, privacy.")]

# ------------------------------------------------------------------ SOMMAIRE (TOC dynamique)
S += H1("TABLE DES MATIÈRES")
toc = TableOfContents(); toc.levelStyles = tocL; toc.dotsMinLevel = 0; S += [toc]

# ------------------------------------------------------------------ INTRODUCTION
S += H1("INTRODUCTION")
S += [P("Contexte et justification", h2),
      P("La Langue des Signes Française (LSF) est la langue de la communauté sourde en France. Les personnes sourdes signantes rencontrent encore des obstacles d'accès à l'information et aux services lorsque leur interlocuteur ne connaît pas la LSF. Les progrès récents de la vision par ordinateur, en particulier l'estimation en temps réel de la pose des mains, rendent envisageable une aide technique légère fonctionnant sur un simple ordinateur ou téléphone, sans serveur."),
      P("Il faut toutefois être lucide sur la difficulté. La LSF n'est pas du français gestué : elle combine la forme et le mouvement des mains, l'espace, l'expression du visage et la posture. Reconnaître des <b>signes isolés</b> est un problème abordable ; traduire de la langue continue reste un problème de recherche ouvert. Ce projet se limite donc volontairement aux signes isolés et à une aide à l'écriture en français, et il en mesure honnêtement les limites."),
      P("Un second enjeu est celui des données. Les vidéos de signeurs sont des données personnelles sensibles. Le projet adopte une approche « confidentialité par conception » : aucune image n'est conservée, seulement des coordonnées de points de repère, chiffrées localement, avec consentement explicite.")]
S += [P("Problématique", h2),
      P("<i>Avec quelques exemples par signe, jusqu'où un système fondé sur les points de repère des mains généralise-t-il à un autre signeur, et comment cette généralisation évolue-t-elle avec la taille du vocabulaire ?</i>")]
S += [P("Objectifs de la recherche", h2)] + B([
    "Construire un prototype de reconnaissance de signes isolés fonctionnant dans le navigateur, sans serveur et sans conserver d'image ;",
    "Comparer une méthode sans entraînement (DTW sur prises enregistrées) à un réseau de neurones entraîné dans le navigateur, et permettre à l'utilisateur de choisir laquelle décide du résultat ;",
    "Mesurer, par une expérience reproductible sur données publiques, la généralisation inter-signeurs avec un exemple par mot en fonction de la taille du vocabulaire ;",
    "Démontrer un mécanisme d'apprentissage fédéré avec masquage des mises à jour (en simulation) et de protection locale des données ;",
    "Documenter clairement ce qui fonctionne, ce qui n'a pas été testé, et ce qui ne fonctionne pas."])
S += [P("Structure du projet informatique", h2),
      P("Le Chapitre I présente l'état de l'art. Le Chapitre II traite de l'analyse des besoins, des données et de la méthodologie. Le Chapitre III détaille l'implémentation, les résultats, les tests réalisés, les limites et la mise à disposition du code. Une conclusion générale résume les apports et propose des perspectives.")]

# ------------------------------------------------------------------ CHAPITRE I
S += H1("CHAPITRE I : État de l'art")
S += [P("1. État de l'art sur le domaine d'application", h2),
      P("La reconnaissance automatique de langue des signes est un champ actif depuis plusieurs décennies. On y distingue la <b>reconnaissance de signes isolés</b> (classer un court clip parmi un vocabulaire fermé), la <b>reconnaissance de langue continue</b> (segmenter et reconnaître une suite de signes) et la <b>traduction</b> vers une langue écrite. Les revues du domaine insistent sur le fait que ces tâches ne sont pas équivalentes et que la grammaire spatiale des langues des signes (usage de l'espace, expressions faciales, signes simultanés) rend la traduction beaucoup plus difficile que la simple reconnaissance de mots<super>1</super>."),
      P("Pour la LSF, les ressources disponibles sont modestes comparées à l'anglais ou à la langue des signes américaine. Les corpus sont de petite taille, les vocabulaires restreints et les signeurs peu nombreux. La LSFB (langue des signes belge francophone) dispose du jeu de signes isolés LSFB-ISOL<super>2</super>, à ne pas confondre avec la LSF : c'est une langue voisine mais distincte.")]
S += [P("2. État de l'art sur les travaux de recherche pertinents", h2),
      P("Suivi des mains.", h3),
      P("MediaPipe Hands<super>3</super> estime en temps réel 21 points de repère 3D par main à partir d'une simple image RGB, sur ordinateur comme sur mobile. C'est la brique d'entrée du prototype : elle permet de ne conserver que des coordonnées au lieu d'images, ce qui est un avantage direct pour la confidentialité."),
      P("Mise en correspondance de séquences.", h3),
      P("Le Dynamic Time Warping<super>4</super> aligne deux séquences en autorisant des écarts de rythme ; il est classique pour la reconnaissance de gestes avec peu d'exemples, car il ne demande pas d'entraînement. Sa limite est qu'il ne reconnaît que ce qui a été enregistré, et qu'il est sensible aux différences de morphologie et de style entre signeurs."),
      P("Modèles appris.", h3),
      P("Les modèles de séquence (réseaux récurrents de type LSTM<super>5</super>, réseaux convolutifs 1D) appris sur des points de repère ou sur la vidéo atteignent de bons résultats lorsque les données sont nombreuses. Sur de grands jeux de signes isolés en langue des signes américaine, comme WLASL<super>6</super>, les performances restent nettement dépendantes de la taille du vocabulaire et du nombre d'exemples par signe, ce qui correspond à l'observation faite dans ce projet à plus petite échelle. Pour la traduction continue, on peut citer les travaux de Camgoz et al.<super>7</super>."),
      P("Apprentissage fédéré et agrégation sécurisée.", h3),
      P("L'apprentissage fédéré<super>8</super> entraîne un modèle partagé sans centraliser les données : chaque participant calcule une mise à jour locale. L'agrégation sécurisée<super>9</super> empêche le serveur de lire une mise à jour individuelle en la masquant par des valeurs aléatoires issues d'accords de clés par paire, qui s'annulent dans la somme. Le prototype en propose une <b>simulation sur un seul ordinateur</b>, qui illustre le mécanisme sans prétendre à un gain de précision.")]
S += [P("3. Zones de recherche manquantes et positionnement", h2)] + B([
    "Peu de travaux mesurent <b>explicitement</b> comment la précision chute avec la taille du vocabulaire lorsque l'on ne dispose que d'un exemple par mot et d'un autre signeur : c'est l'objet de l'expérience 1 ;",
    "Les outils existants sont rarement exécutables <b>dans le navigateur, sans serveur</b>, avec collecte consentie et chiffrement local ;",
    "Les démonstrations affichent souvent une « confiance » trompeuse : dans ce projet, la similarité brute entre deux mains valait 70 à 95 % pour presque n'importe quelle paire, ce qui donnait une fausse impression de fiabilité (corrigé, voir Chapitre III) ;",
    "La LSF dispose de peu de corpus de signes isolés multi-signeurs, ce qui limite les évaluations rigoureuses."])
S += [P("Conclusion", h2), P("L'état de l'art confirme que la reconnaissance de signes isolés est réalisable avec des points de repère, mais que la généralisation à de nouveaux signeurs exige des données nombreuses et variées. Le projet se positionne comme un prototype honnête et reproductible qui quantifie cette limite.")]

# ------------------------------------------------------------------ CHAPITRE II
S += H1("CHAPITRE II : Analyse de besoins et Méthodologie")
S += [P("I. Spécification des besoins et des données", h2), P("1. Analyse et spécification des besoins", h3),
      P("Utilisateurs visés : un étudiant ou chercheur qui veut expérimenter la reconnaissance de signes isolés, un enseignant ou apprenant de la LSF, et un évaluateur qui doit pouvoir reproduire les chiffres. Les besoins fonctionnels sont : (i) enregistrer des signes avec consentement ; (ii) reconnaître en direct un signe enregistré ; (iii) comparer deux moteurs de décision (DTW, réseau) ; (iv) évaluer par prise et par signeur ; (v) consulter un dictionnaire et traduire un texte en suite de vidéos. Les besoins non fonctionnels : exécution locale dans le navigateur (Chrome ou Edge), aucune image conservée, installation minimale (Python 3 seulement), reproductibilité des expériences par script.")]
S += [P("2. Sources de données", h3),
      P("Deux sources sont distinguées.")] + B([
    "<b>Vidéos publiques du dictionnaire</b> : 1 140 vidéos pour 1 119 entrées (jeu LSF_data, étiqueté MIT ; clips issus de trois producteurs : Éducation nationale, Laura Jauvert, Elix). Les points de repère ont été extraits de <b>189 vidéos</b> (145 de « jauvert », 33 d'« education-nationale », 11 d'« elix »), en priorisant les mots présents dans deux collections. Ces vidéos servent à l'expérience 1 et ne sont pas redistribuées avec le mémoire.",
    "<b>Prises de l'utilisateur</b> : enregistrées via la page Collecte ou Apprentissage, après consentement. Seules des coordonnées sont stockées, chiffrées localement. Un fichier de prises « intégrées » (<font name='DVM'>data/prises-integrees.json</font>) permet de partager des prises avec tous les utilisateurs du prototype ; <b>il est livré vide</b> : aucune prise personnelle n'est fournie."])
S += [P("3. Processus de collecte", h3),
      P("La collecte exige un consentement explicite avant l'ouverture de la caméra. Chaque prise dure environ 3 secondes. Un assistant qualité signale une main peu visible, un mouvement insuffisant ou une prise très différente des précédentes du même signe (distance DTW supérieure au double de la dispersion habituelle). Un champ « Signeur » (pseudo) permet l'évaluation par signeur ; il est essentiel d'utiliser des pseudos différents pour des personnes différentes. Le protocole d'enregistrement en solo (10 mots, deux sessions, environ 30 minutes) est fourni dans <font name='DVM'>PROTOCOLE_ENREGISTREMENT.md</font>.")]
S += [P("4. Pré-processing", h3),
      P("Pour chaque image, MediaPipe fournit 21 points (x, y, z). Les coordonnées sont centrées sur le poignet et normalisées par la taille de la main (distance poignet–base du majeur), ce qui donne 63 valeurs ; le prototype en retient 60 caractéristiques par image pour le DTW et le réseau. Les prises de moins de 8 images exploitables sont rejetées. Les parties immobiles en début et fin de prise sont rognées. Chaque séquence est ensuite ré-échantillonnée à 24 images. Pour l'expérience 1, une variante invariante à la rotation (210 distances entre points, normalisées) est aussi testée.")]

S += [P("II. Méthodologie", h2), P("1. Choix des algorithmes et modèles", h3),
      fig(os.path.join(HERE, "fig", "architecture.png"), 14.5 * cm, "Figure 1 : Architecture du prototype (tout s'exécute dans le navigateur)"),
      P("<b>DTW</b> (fenêtre de Sakoe-Chiba de 6, séquences à 24 images) : choisi comme base de référence sans entraînement, adaptée au peu d'exemples. Le seuil d'acceptation d'un signe est sa dispersion interne (distance moyenne la plus élevée entre ses prises) multipliée par un coefficient de sensibilité réglable ; un second candidat doit être au moins 15 % plus éloigné, sinon le résultat est rejeté."),
      P("<b>Réseau de neurones (MLP)</b> : 720 entrées (12 images × 60 caractéristiques), une couche cachée de 48 neurones ReLU, sortie softmax sur K signes, optimiseur Adam<super>10</super>, régularisation L2 de 1e-4. Il est écrit en JavaScript pur pour s'exécuter dans le navigateur sans bibliothèque. L'augmentation de données (vitesse ±15 %, décalage temporel, bruit gaussien) compense le faible nombre de prises. Le choix d'un MLP, et non d'un LSTM, est assumé : c'est la plus petite architecture qui s'entraîne en quelques secondes dans le navigateur ; un modèle séquentiel est listé en perspective."),
      P("<b>Choix du moteur de décision</b> (ajout de cette version) : l'utilisateur choisit, sur la page Reconnaissance, si le mot affiché vient du DTW (par défaut) ou du réseau entraîné. En mode réseau, le mot n'est accepté que si sa probabilité atteint 80 % <i>et</i> dépasse de 15 points celle du deuxième candidat, sur au moins une des trois fenêtres temporelles (1,2 s, 2 s, 3 s). Sinon le système affiche « signe incertain ». Si aucun réseau n'a été enregistré, le DTW reste actif."),
      P("<b>Apprentissage fédéré simulé</b> : chaque signeur est un participant ; seules les mises à jour du modèle sont agrégées. Chaque mise à jour est masquée par des masques dérivés d'un secret ECDH P-256 partagé par paire (les masques s'annulent dans la somme) et signée ECDSA. La comparaison au centralisé se fait sur les mêmes données. Les participants sont simulés sur une seule machine.")]
S += [P("2. Justification des choix", h3),
      P("Le DTW et le MLP sont comparés sur les mêmes prises et le même protocole d'évaluation, afin d'attribuer les écarts au moteur de décision et non aux données. L'évaluation « par signeur » est jugée plus importante que l'évaluation prise par prise : elle seule mesure la capacité à reconnaître une personne nouvelle.")]
S += [P("3. Paramètres et configuration", h3),
      tbl([["Paramètre", "Valeur"], ["Points de repère par main", "21 (MediaPipe Hands)"], ["Images par séquence (DTW)", "24"], ["Fenêtre DTW (Sakoe-Chiba)", "6"], ["Sensibilité DTW (défaut)", "1,5 (réglable 1,2 à 4)"],
           ["Marge sur le 2e candidat (DTW)", "× 1,15"], ["Entrée du MLP", "12 images × 60 caractéristiques = 720"], ["Couche cachée", "48 neurones, ReLU"], ["Optimiseur / pas / lot", "Adam / 0,003 / 32"], ["Époques (défaut)", "40"],
           ["Seuil de décision (mode réseau)", "p ≥ 0,80 et marge ≥ 0,15"], ["Segmentation", "main absente 0,7 s = fin de signe"], ["Chiffrement local", "ECDH P-256 + HKDF-SHA-256 + AES-256-GCM"], ["Signature des exports", "ECDSA P-256"]],
          [7 * cm, 9.1 * cm])]
S += [Spacer(1, 6), P("4. Évaluation et métriques", h3),
      P("Deux protocoles sont utilisés. <b>Expérience 1 (réalisée)</b> : références = 144 mots signés par « jauvert » ; requêtes = le même mot signé par un autre signeur (43 requêtes : 32 « education-nationale », 11 « elix »). Pour chaque taille de vocabulaire candidat N (10, 20, 40, 80, 144), 40 tirages aléatoires de N−1 distracteurs sont effectués et on relève le rang du bon mot. Métriques : top-1 et top-5, à comparer au hasard (1/N et 5/N). <b>Expériences 2 à 4 (protocoles, non réalisées)</b> : « leave-one-take-out » et « leave-one-signer-out » sur les prises de l'utilisateur avec matrice de confusion (page Résultats) ; comparaison réseau / DTW ; comparaison fédéré / centralisé.")]
S += [P("Conclusion", h2), P("La méthodologie privilégie la comparaison contrôlée et l'honnêteté sur les limites : tout résultat est mesuré par script reproductible, et les chiffres d'essai obtenus sur des données de pratique artificielles sont explicitement exclus des résultats.")]

# ------------------------------------------------------------------ CHAPITRE III
S += H1("CHAPITRE III : Implémentation")
S += [P("Résultats", h2), P("Description du prototype", h3),
      P("Le prototype est un site de 9 pages (HTML, CSS, JavaScript), servi localement (<font name='DVM'>python3 -m http.server</font> ou <font name='DVM'>LANCER.bat</font>), sans dépendance à installer. Fonctions principales :")]
S += [tbl([["Page / module", "Fonction", "Statut"],
           ["Dictionnaire", "1 119 entrées, 1 140 vidéos, recherche et filtres", "Testé"],
           ["Traducteur", "Texte → suite de vidéos LSF, mot à mot (pas une traduction grammaticale)", "Testé"],
           ["Collecte", "Enregistrement consenti, assistant qualité, annulation de prise, pack de base de 29 mots, export chiffré et signé", "Testé (caméra simulée)"],
           ["Reconnaissance", "Alphabet (modèle tiers), mots (DTW ou réseau au choix), segmentation, phrase mot à mot, « Pourquoi ce mot ? »", "Testé (caméra simulée)"],
           ["Apprentissage", "Enregistrer un mot, entraîner le MLP, comparer au DTW, simulation fédérée", "Testé (données de pratique)"],
           ["Résultats", "Évaluation par prise et par signeur, matrice de confusion, courbe d'apprentissage", "Testé (données de pratique)"],
           ["Sécurité", "Chiffrement local, exports signés, serveur HTTPS ECDSA optionnel", "Testé"]], [3.2 * cm, 9.6 * cm, 3.3 * cm]), Spacer(1, 6)]
S += [P("Expérience 1 : généralisation inter-signeurs avec un exemple par mot", h3),
      P("L'expérience est entièrement reproductible (script <font name='DVM'>entrainement/experiences_inter_signeurs.py</font>, environ 10 secondes). Elle a été ré-exécutée lors de la rédaction et reproduit à l'identique les fichiers de résultats.", ParagraphStyle("left", parent=body, alignment=0))]
rows = list(csv.reader(open(os.path.join(ROOT, "resultats", "inter_signeurs.csv"), encoding="utf-8")))[1:]
meth = []
for r in rows:
    if r[0] not in meth: meth.append(r[0])
Ns = sorted({int(r[1]) for r in rows}); get = {(r[0], int(r[1])): r for r in rows}
t1 = [["Méthode (top-1 / top-5, %)"] + ["N = %d" % n for n in Ns]]
for m in meth: t1.append([m] + ["%s / %s" % (get[(m, n)][2], get[(m, n)][3]) for n in Ns])
t1.append(["Hasard (top-1 / top-5)"] + ["%s / %s" % (get[(meth[0], n)][4], get[(meth[0], n)][5]) for n in Ns])
S += [tbl(t1, [4.6 * cm] + [2.3 * cm] * len(Ns)), P("Tableau 1 : exactitude inter-signeurs avec un exemple par mot (43 requêtes, 40 tirages de distracteurs par taille N)", cap),
      fig(os.path.join(HERE, "fig", "inter_signeurs.png"), 14.5 * cm, "Figure 2 : top-1 et top-5 en fonction de la taille du vocabulaire (sortie du script)"),
      P("<b>Lecture.</b> Pour 10 mots candidats, la meilleure méthode atteint 25,4 % en top-1 contre 10 % au hasard, soit environ 2,5 fois mieux : l'information de forme de main se transmet partiellement d'un signeur à l'autre. Mais la performance s'effondre quand le vocabulaire grandit : à 144 mots, le top-1 est de 2 à 5 % (hasard : 0,7 %) et le top-5 de 5 à 16 % (hasard : 3,5 %). Les trois représentations testées se valent à peu près ; aucune ne résout le problème. Un réseau de neurones entraîné sur 21 744 échantillons augmentés (rotation, échelle, vitesse, miroir, bruit) n'a pas fait mieux dans un essai préliminaire : top-1 5 %, top-5 16 % pour 144 mots. L'augmentation de données ne remplace donc pas la diversité réelle des signeurs."),
      P("<b>Limites de cette expérience.</b> Seulement 43 requêtes, donc des intervalles de confiance larges ; un seul signeur de référence ; une seule main ; qualité de vidéo hétérogène ; et les références et requêtes viennent de producteurs différents (conditions de tournage différentes), ce qui mélange effet « signeur » et effet « conditions de prise de vue » sans pouvoir les séparer."),
      P("<b>Conclusion de l'expérience.</b> Un exemple par mot d'un seul signeur ne suffit pas à reconnaître une autre personne ; c'est une limite de données, pas un défaut de code.")]
S += [P("Tests fonctionnels", h3),
      P("Le prototype a été testé dans un navigateur automatisé (Chromium sans interface) avec une caméra simulée alimentée par de vraies vidéos de signes. Ces tests vérifient que le code fonctionne ; <b>ils ne mesurent pas la précision de reconnaissance</b>.")]
S += [tbl([["Test", "Résultat"],
           ["Chargement des 9 pages, absence d'erreur JavaScript ou de fichier local manquant", "Réussi"],
           ["Dictionnaire (recherche, filtres, lecture vidéo) et traducteur texte → LSF", "Réussi"],
           ["Chargement de MediaPipe hors ligne", "Défaut corrigé : l'URL du module était erronée (404) puis repli silencieux sur un CDN"],
           ["Collecte : stockage de vraies séquences, rejet d'une prise à trop peu d'images", "Réussi (prises de 16 à 20 images)"],
           ["Données stockées chiffrées (IndexedDB ne contient que du texte chiffré) et déchiffrement local", "Réussi"],
           ["Signature ECDSA d'un export ; export falsifié rejeté", "Réussi"],
           ["Serveur HTTPS ECDSA (TLS 1.2 et 1.3), politique de sécurité compatible avec caméra et MediaPipe", "Réussi"],
           ["Reconnaissance personnelle (3 prises de « papa », puis le même signe)", "14 images sur 89 sorties « papa » ; aucun mot faux avec confiance"],
           ["Signe différent (« merci ») : « papa » doit rester absent", "0 image « papa » ; 5 images « J » (bruit du modèle alphabet)"],
           ["Option « le réseau décide » (cette version) : chargement du modèle, décision sur fenêtre glissante", "Réussi sur données synthétiques (test de chemin de code uniquement)"]], [9.2 * cm, 6.9 * cm]), Spacer(1, 6)]
S += [P("Corrections de fiabilité", h3),
      P("Deux défauts trompeurs ont été corrigés. (1) Le « pourcentage de confiance » était la similarité cosinus brute entre deux poses de main, presque toujours entre 70 et 95 % : il est désormais plafonné à 85 % pour les mots de référence, soumis à un seuil de 0,90 et à une marge sur le deuxième candidat, et un résultat doit être stable sur 5 des 8 dernières images, sinon « signe incertain » est affiché. (2) La page Collecte annonçait ne conserver que des coordonnées alors qu'elle ne stockait rien (elle ne faisait qu'incrémenter un compteur) ; elle stocke maintenant de vraies séquences de points de repère, chiffrées. Les résultats de mots de référence sont étiquetés « Expérimental · 1 exemple par mot ».")]
S += [P("Ce qui n'a pas été fait ou ne fonctionne pas", h3)] + B([
    "<b>Aucune évaluation sur webcam réelle ni avec plusieurs signeurs.</b> Les tests ont utilisé des caméras simulées et des données de pratique artificielles dont les pourcentages ne sont <b>pas</b> des résultats scientifiques et sont exclus de ce mémoire ;",
    "<b>Les expériences 2 à 4 sont des protocoles, pas des résultats</b> : exactitude sur enregistrements réels, réseau contre DTW, fédéré contre centralisé. Elles nécessitent les enregistrements de l'auteur (environ 30 minutes, voir le protocole) et au moins deux pseudos ;",
    "<b>L'apprentissage à partir des seules vidéos du dictionnaire ne fonctionne pas</b> pour reconnaître un autre signeur (expérience 1) ;",
    "<b>Pas de traduction de phrases continues</b> ;",
    "<b>L'apprentissage fédéré est une simulation</b> sur une seule machine : il démontre le mécanisme de masquage et de signature, pas un gain de précision ni une résistance à des attaquants réels ;",
    "Le modèle d'alphabet est un modèle tiers dont la précision annoncée par son auteur n'a pas été vérifiée ;",
    "Le fichier de prises intégrées est livré vide : sans enregistrements, seules les lettres sont reconnues."])
S += [P("Discussion", h2),
      P("Les résultats répondent à la question posée de façon nette : avec un exemple par mot d'un seul signeur, la généralisation à un autre signeur est faible et se dégrade rapidement avec la taille du vocabulaire. Cela ne prouve pas qu'un système fondé sur les points de repère ne puisse pas y parvenir : cela montre que la quantité et la diversité des signeurs sont le facteur limitant, avant le choix de l'algorithme. Le DTW reste pertinent comme base de référence et pour un usage personnel (même signeur, mots enregistrés), alors que le réseau devrait montrer son intérêt avec davantage de prises ; ce point reste à mesurer (expérience 3). La possibilité de laisser le réseau décider du mot affiché, ajoutée dans cette version, permet précisément de comparer les deux moteurs en conditions réelles."),
      P("Les biais méthodologiques doivent être gardés en tête : une évaluation prise par prise d'un même signeur est optimiste ; l'évaluation par signeur n'est pas une évaluation sur une personne extérieure ; et la LSF utilise le visage, l'espace et la deuxième main, informations que ce prototype ignore.")]
S += [P("Comparaison avec la littérature", h2),
      P("Les ordres de grandeur sont cohérents avec ce que rapporte la littérature sur les signes isolés : les performances dépendent fortement du nombre d'exemples par signe et de la taille du vocabulaire<super>6</super>. Les chiffres de ce projet ne sont pas comparables en valeur absolue à ceux de jeux de données de grande taille, car le protocole (un exemple par mot, signeurs et conditions différents) est volontairement plus difficile.")]

S += [P("Expériences 2 à 4 : protocole et emplacement des résultats", h2)]
mr = MES_RESULTATS
if all(v is None for v in mr.values()):
    S += [P("Ces expériences ne figurent pas encore avec des résultats. Procédure : (1) enregistrer 10 mots × 5 prises sous le pseudo <font name='DVM'>moi-s1</font>, puis 10 mots × 5 prises sous <font name='DVM'>moi-s2</font> à un autre moment ; (2) page Résultats, « Calculer l'évaluation » : relever l'exactitude prise par prise, l'exactitude inter-sessions et la matrice de confusion ; (3) page Apprentissage : entraîner le réseau, relever l'exactitude du réseau et du DTW sur les mêmes prises de test ; (4) lancer la simulation fédérée (6 rondes) et relever les exactitudes fédérée et centralisée. Le test inter-sessions d'un même signeur est plus faible qu'un test avec une autre personne et doit être présenté comme tel.")]
else:
    S += [tbl([["Mesure", "Valeur"]] + [[k.replace("_", " "), str(v)] for k, v in mr.items() if v is not None], [8 * cm, 8.1 * cm])]

S += [P("II. Outils de développement et de déploiement", h2), P("Environnement et technologies", h3)] + B([
    "JavaScript (sans framework) pour le site, <b>MediaPipe Hands</b> (modèle et WebAssembly fournis localement, fonctionnement hors ligne) ;",
    "<b>WebCrypto</b> : ECDH P-256, HKDF-SHA-256, AES-256-GCM, ECDSA P-256 ; <b>IndexedDB</b> pour les prises chiffrées ;",
    "Python 3 : NumPy et Matplotlib pour l'expérience reproductible ; Playwright pour les tests de navigateur ; notebook Jupyter d'entraînement ;",
    "Service FastAPI optionnel (non fourni avec un modèle) pour brancher plus tard un modèle de langue de reformulation ; par défaut, des règles locales simples."])
S += [P("Architecture et déploiement", h3),
      P("Le déploiement est local : un serveur HTTP statique de Python 3 suffit ; une variante HTTPS avec certificat ECDSA est fournie. La couche <font name='DVM'>LSFService</font> isole l'accès aux données pour permettre de brancher un service distant ultérieurement. Il n'existe pas de déploiement public : les vidéos du dictionnaire proviennent de tiers et ne doivent pas être publiées sans autorisation écrite (voir Annexe C).")]
S += [P("Conclusion", h2), P("Le prototype est fonctionnel pour l'enregistrement et la reconnaissance de signes personnels, et il offre un cadre d'évaluation honnête. Sa valeur scientifique actuelle réside dans l'expérience 1 et dans l'outillage qui permettra de mesurer les expériences 2 à 4.")]

# ------------------------------------------------------------------ CONCLUSION GÉNÉRALE
S += H1("CONCLUSION GÉNÉRALE")
S += [P("Bilan de l'étude", h2),
      P("Ce projet a produit un prototype de reconnaissance de signes isolés de la LSF, exécuté dans le navigateur à partir des points de repère de la main, avec collecte consentie, chiffrement local, comparaison DTW / réseau de neurones au choix de l'utilisateur et simulation d'apprentissage fédéré avec masquage. L'expérience reproductible menée sur 189 vidéos publiques répond à la problématique : <b>avec un seul exemple par mot et un autre signeur, la performance, au-dessus du hasard pour de petits vocabulaires (25,4 % contre 10 % à N = 10), s'effondre pour de grands vocabulaires (2 à 5 % à N = 144)</b>, et l'augmentation de données ne compense pas le manque de signeurs."),
      P("Les points forts sont la transparence (limites et corrections documentées), la reproductibilité et la confidentialité par conception. Les points faibles sont l'absence d'évaluation sur webcam réelle et multi-signeurs, la taille réduite de l'échantillon de requêtes et l'absence de traduction continue."),
      P("Perspectives", h2)] + B([
    "Réaliser les expériences 2 à 4 avec plusieurs signeurs et 20 à 30 mots, évaluation séparée par signeur ;",
    "Comparer un LSTM ou un réseau convolutif 1D au DTW sur des séquences complètes ;",
    "Intégrer des corpus publics adaptés (MEDIAPI-SKEL pour la LSF, LSFB-ISOL pour la LSFB en le signalant) ;",
    "Ajouter la deuxième main et le visage, puis la segmentation continue et une reformulation par modèle de langue ;",
    "Faire valider le prototype par des locuteurs de la LSF, en particulier des personnes sourdes ;",
    "Remplacer la simulation fédérée par un protocole réel entre appareils."])

# ------------------------------------------------------------------ BIBLIO
S += H1("BIBLIOGRAPHIE")
refs = [
 "Bragg, D., Koller, O., Bellard, M., et al. (2019). Sign language recognition, generation, and translation: an interdisciplinary perspective. Proceedings of ACM ASSETS.",
 "Fink, J., Frénay, B., Meurant, L., & Cleve, A. (2021). LSFB-CONT and LSFB-ISOL: Two new datasets for vision-based sign language recognition. International Joint Conference on Neural Networks (IJCNN).",
 "Zhang, F., Bazarevsky, V., Vakunov, A., et al. (2020). MediaPipe Hands: On-device real-time hand tracking. arXiv:2006.10214.",
 "Sakoe, H., & Chiba, S. (1978). Dynamic programming algorithm optimization for spoken word recognition. IEEE Transactions on Acoustics, Speech, and Signal Processing, 26(1), 43-49.",
 "Hochreiter, S., & Schmidhuber, J. (1997). Long short-term memory. Neural Computation, 9(8), 1735-1780.",
 "Li, D., Rodriguez, C., Yu, X., & Li, H. (2020). Word-level deep sign language recognition from video: A new large-scale dataset and methods comparison. IEEE Winter Conference on Applications of Computer Vision (WACV).",
 "Camgoz, N. C., Hadfield, S., Koller, O., Ney, H., & Bowden, R. (2018). Neural sign language translation. IEEE Conference on Computer Vision and Pattern Recognition (CVPR).",
 "McMahan, B., Moore, E., Ramage, D., Hampson, S., & Agüera y Arcas, B. (2017). Communication-efficient learning of deep networks from decentralized data. AISTATS.",
 "Bonawitz, K., Ivanov, V., Kreuter, B., et al. (2017). Practical secure aggregation for privacy-preserving machine learning. ACM CCS.",
 "Kingma, D. P., & Ba, J. (2015). Adam: A method for stochastic optimization. International Conference on Learning Representations (ICLR)."]
S += [P("<super>%d</super> %s" % (i + 1, r), small) for i, r in enumerate(refs)]
S += [P("<i>Les numéros ci-dessus correspondent aux appels en exposant du texte. Les références doivent être vérifiées par l'auteur (volumes, pages) avant dépôt.</i>", small)]
S += [P("WEBOGRAPHIE", h1)]
S += [P(x, small) for x in ["MediaPipe, documentation Hand Landmarker : https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker",
                            "Web Cryptography API (MDN) : https://developer.mozilla.org/docs/Web/API/Web_Crypto_API",
                            "Jeu de données LSF_data (Hugging Face), licence indiquée MIT ; voir les crédits en Annexe C.",
                            "Modèle d'alphabet LSF public (CodeEliott/lsf-alphabet) : précision annoncée par son auteur, non vérifiée."]]

# ------------------------------------------------------------------ ANNEXES
S += H1("ANNEXES")
S += [P("Annexe A : Extrait du DTW du prototype (js/perso.js)", h2),
      Preformatted("""function dtw(A, B) {
  var n = A.length, m = B.length, INF = 1e9, D = [], i, j;
  for (i = 0; i <= n; i++) { D.push(new Array(m + 1).fill(INF)); }
  D[0][0] = 0;
  for (i = 1; i <= n; i++) {
    for (j = Math.max(1, i - BANDE); j <= Math.min(m, i + BANDE); j++) {
      D[i][j] = dist(A[i-1], B[j-1]) + Math.min(D[i-1][j], D[i][j-1], D[i-1][j-1]);
    }
  }
  return D[n][m] / (n + m);
}""", code),
      P("Annexe B : Option « le réseau décide » (js/perso.js, ajoutée dans cette version)", h2),
      Preformatted("""function decisionReseau() {
  // pour chaque fenêtre (1,2 s / 2 s / 3 s) : ré-échantillonner à 24 images, prédire, garder la meilleure
  ...
  if (meilleur.p >= reglages.seuilReseau && meilleur.p - meilleur.p2 >= 0.15) {
    return { signeId: id, mot: mot, confiance: Math.max(60, Math.min(95, Math.round(meilleur.p * 100))),
             moteur: 'reseau' };
  }
  return null;   // sinon : « signe incertain »
}""", code),
      P("Annexe C : Données, licences et éthique", h2),
      P("Les vidéos du dictionnaire proviennent du jeu LSF_data (étiqueté MIT) ; les clips originaux sont produits par des tiers (Éducation nationale, Laura Jauvert, Elix). Une étiquette de licence sur un jeu de données ne donne pas automatiquement les droits des créateurs d'origine : ces vidéos ne doivent pas être publiées en ligne sans autorisation écrite. MEDIAPI-SKEL est sous licence CC BY-NC 4.0 (recherche et enseignement uniquement). Aucune vidéo de caméra n'est enregistrée ni transmise ; seules des coordonnées sont stockées, chiffrées, avec consentement explicite et suppression complète à la demande. Les prédictions peuvent être erronées et ne constituent pas une traduction ; le prototype n'a pas été validé par des locuteurs de la LSF."),
      P("Annexe D : Reproduire les résultats", h2),
      Preformatted("""python3 -m pip install numpy matplotlib
python3 entrainement/experiences_inter_signeurs.py     # ~10 s -> resultats/inter_signeurs.{csv,md,png}
python3 rapport/build_rapport.py                        # régénère ce mémoire (PDF)""", code)]

doc = Doc(OUT)
doc.multiBuild(S)
print("OK ->", OUT)
