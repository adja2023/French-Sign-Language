"""Service optionnel de reformulation (FastAPI). Lancer :  pip install fastapi uvicorn  puis  uvicorn lm_service:app --port 8001
Le site l'appelle seulement si js/config.js contient  lmEndpoint: "http://localhost:8001/reformuler".
Reçoit UNIQUEMENT une liste de mots (jamais d'image). Par défaut : règles simples (aucun modèle externe).
Pour utiliser un vrai modèle de langue, remplacez le corps de reformuler_llm() (non fourni ni testé ici) :
construisez un prompt « Réécris ces mots en une phrase française correcte sans rien ajouter d'autre que les mots de liaison », appelez votre fournisseur, et GARDEZ l'étiquette « à vérifier »."""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

app = FastAPI(title="LSF AI — reformulation")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:8000"], allow_methods=["POST"], allow_headers=["*"])

class Requete(BaseModel):
    mots: list[str]

def reformuler_regles(mots):
    texte = " ".join(mots).strip()
    return (texte[:1].upper() + texte[1:] + ".") if texte else ""

def reformuler_llm(mots):          # à implémenter si vous branchez un modèle de langue
    raise NotImplementedError

@app.post("/reformuler")
def reformuler(req: Requete):
    try:
        return {"texte": reformuler_llm(req.mots), "source": "modèle de langue (à vérifier)"}
    except NotImplementedError:
        return {"texte": reformuler_regles(req.mots), "source": "règles du service (aucun modèle branché)"}
