"""DJ set : la soirée, coupée en parties ; chacune a son enregistrement d'ambiance, ses vidéos et sa tracklist.

data/djset.json : {"titre", "dj", "date", "texte", "modifie", "modifie_par",
                   "parties": [{"id", "nom", "ambiance": id ou "", "videos": [ids],
                                "pistes": [{"debut": secondes ou None, "artiste", "titre", "lien"}]}]}

- Tout le monde regarde, le staff écrit. Un seul DJ set : celui du séjour.
- La tracklist se saisit d'un bloc, un morceau par ligne (« 1:02:30 Daft Punk - Around the World https://... »), pour la
  coller telle que le DJ l'envoie. Elle est découpée ici, et la page la remet en texte pour la modifier.
- Les vidéos et l'enregistrement sont des fichiers de la drop box du staff (depot.py) : ici, seulement leurs id. Les mettre
  dans l'état donne leur adresse à tous, donc les rend lisibles par tous, eux et pas le reste du dossier.
- « debut » est compté depuis le début de l'enregistrement de sa partie : toucher un morceau y fait avancer le lecteur.
"""
import re
from datetime import date

import comptes_donnees as cd
import depot
from donnees import DJSET
from extensions import partie_etat
from requetes import Refus, texte
from routes import route
from stockage import ecrire_json, lire_json, maintenant, nouvel_id

MAX_PISTES = 500
MAX_CHAMP = 200
MAX_VIDEOS = 50           # par partie
MAX_PARTIES = 20
NUMERO = re.compile(r"#?\d{1,3}[.)]\s+")                                    # « 12. », « 3) » : le rang se recompte seul
TEMPS = re.compile(r"[\[(]?(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)[\])]?(?=\s|$)")   # « 4:05 », « [1:02:30] », « 75:10 »
LIEN = re.compile(r"(?:^|\s)(https?://\S+)$")
SEPARATEUR = re.compile(r"\s+[-\u2013\u2014]\s+")                               # tiret court, moyen ou long, entre deux espaces


def lire():
    donnees = lire_json(DJSET, {})
    for cle in ("titre", "dj", "date", "texte", "modifie", "modifie_par"):
        donnees.setdefault(cle, "")
    donnees.setdefault("parties", [])
    return donnees


def piste(ligne):
    """Un morceau d'après sa ligne. Sans tiret, tout est le titre."""
    reste = NUMERO.sub("", ligne.strip(), count=1)
    debut = None
    temps = TEMPS.match(reste)
    if temps:
        heures, minutes, secondes = (int(x or 0) for x in temps.groups())
        if temps[1] and minutes > 59:
            raise Refus(f"heure impossible : {ligne.strip()[:60]}")
        debut = heures * 3600 + minutes * 60 + secondes
        reste = re.sub(r"^\s*[-\u2013\u2014]\s+", "", reste[temps.end():])   # « 4:05 - Artiste - Titre »
    lien = LIEN.search(reste)
    if lien:
        reste = reste[:lien.start()]
    morceaux = SEPARATEUR.split(reste.strip(), maxsplit=1)
    artiste, titre = morceaux if len(morceaux) == 2 else ("", morceaux[0])
    if not titre:
        raise Refus(f"il manque le titre : {ligne.strip()[:60]}")
    if max(len(artiste), len(titre)) > MAX_CHAMP or (lien and len(lien[1]) > 500):
        raise Refus(f"ligne trop longue : {ligne.strip()[:60]}...")
    return {"debut": debut, "artiste": artiste, "titre": titre, "lien": lien[1] if lien else ""}


def decouper(brut):
    lignes = [l for l in brut.splitlines() if l.strip()]
    if len(lignes) > MAX_PISTES:
        raise Refus(f"{MAX_PISTES} morceaux au plus")
    return [piste(l) for l in lignes]


def fichier(ident):
    """Ce que la page montre d'un fichier : ni son dossier, ni qui l'a envoyé, qui ne regardent que le staff."""
    f = depot.fichier(ident) if ident else None
    return f and {cle: f[cle] for cle in ("id", "nom", "genre", "octets", "adresse", "apercu")}


@partie_etat
def vue(nom, config, est_staff):
    donnees = lire()
    return {"djset": {**donnees, "parties": [{**p, "ambiance": fichier(p["ambiance"]), "videos": [f for f in map(fichier, p["videos"]) if f]}
                                            for p in donnees["parties"]]}}


@depot.utilisation
def utilise(ident):
    """La drop box refuse d'effacer un fichier montré ici."""
    return "le DJ set" if any(ident == p["ambiance"] or ident in p["videos"] for p in lire()["parties"]) else ""


def noter(d, donnees):
    ecrire_json(DJSET, {**donnees, "modifie": maintenant(), "modifie_par": d.nom})


def trouver(donnees, d):
    partie = next((p for p in donnees["parties"] if p["id"] == d.corps.get("partie")), None)
    if not partie:
        raise Refus("cette partie n'existe plus", "404 Not Found")
    return partie


@route("/api/djset/enregistrer")
def enregistrer(d):
    d.exiger_staff()
    jour = texte(d.corps, "date", 10)
    try:
        jour = date.fromisoformat(jour).isoformat() if jour else ""
    except ValueError:
        raise Refus("date invalide")
    noter(d, {**lire(), "titre": texte(d.corps, "titre", 80), "dj": texte(d.corps, "dj", 80), "date": jour, "texte": texte(d.corps, "texte", 2000)})


@route("/api/djset/partie/ajouter")
def ajouter_partie(d):
    """Une partie vide, à la fin."""
    d.exiger_staff()
    donnees = lire()
    if len(donnees["parties"]) >= MAX_PARTIES:
        raise Refus(f"{MAX_PARTIES} parties au plus")
    donnees["parties"].append({"id": nouvel_id(), "nom": f"Partie {len(donnees['parties']) + 1}", "ambiance": "", "videos": [], "pistes": []})
    noter(d, donnees)


@route("/api/djset/partie/modifier")
def modifier_partie(d):
    d.exiger_staff()
    donnees = lire()
    trouver(donnees, d).update(nom=texte(d.corps, "titre", 80, requis=True), pistes=decouper(texte(d.corps, "tracklist", 200_000)))
    noter(d, donnees)


@route("/api/djset/partie/supprimer")
def supprimer_partie(d):
    """Ses fichiers restent dans la drop box."""
    d.exiger_staff()
    donnees = lire()
    donnees["parties"].remove(trouver(donnees, d))
    noter(d, donnees)


@route("/api/djset/ambiance")
def changer_ambiance(d):
    """`fichier` : l'id d'un son de la drop box, ou "" pour le retirer (le fichier y reste)."""
    d.exiger_staff()
    ident = texte(d.corps, "fichier", 100)
    if ident:
        du_genre(ident, "audio")
    donnees = lire()
    trouver(donnees, d)["ambiance"] = ident
    noter(d, donnees)


@route("/api/djset/video")
def changer_video(d):
    """Ajoute une vidéo de la drop box à la fin, ou la retire (`retirer`). Une par une : deux staffs peuvent en ajouter
    en même temps."""
    d.exiger_staff()
    ident = texte(d.corps, "fichier", 100, requis=True)
    donnees = lire()
    partie = trouver(donnees, d)
    partie["videos"] = [v for v in partie["videos"] if v != ident]
    if d.corps.get("retirer") is not True:
        du_genre(ident, "video")
        if len(partie["videos"]) >= MAX_VIDEOS:
            raise Refus(f"{MAX_VIDEOS} vidéos au plus")
        partie["videos"].append(ident)
    noter(d, donnees)


def du_genre(ident, genre):
    f = depot.fichier(ident)
    if not f:
        raise Refus("ce fichier n'est plus dans la drop box")
    if f["genre"] != genre:
        raise Refus("il faut un son" if genre == "audio" else "il faut une vidéo")


@cd.renommage
def renommer(ancien, nouveau):
    cd.renommer_fichier(DJSET, ancien, nouveau, {"modifie_par"})
