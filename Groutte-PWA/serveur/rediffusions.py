"""Tournois > Revoir les matchs : où revoir chaque match casté, dans une vidéo de la dropbox du staff (depot.py).

Une vidéo contient un match ou toute une soirée : chaque match dit son fichier, et le moment où il y commence.

data/rediffusions.json : {id du match: {"fichier": id dans la dropbox, "debut": secondes}}

Ce n'est pas rangé dans data/tournois.json exprès : charger la base de la salle remplace ce fichier en entier, et les
vidéos ajoutées sur le site avec. Le fichier ne voyage pas (repartition.TOUJOURS). L'id d'un match, lui, est le même des deux
côtés. Un tirage refait donne de nouveaux matchs : les anciens renvois restent écrits, sans rien montrer.
"""
import depot
import tournois
from donnees import REDIFFUSIONS, TOURNOIS
from extensions import partie_etat
from requetes import Refus
from routes import route
from stockage import ecrire_json, lire_json

DEBUT_MAX = 48 * 3600


def matchs_joues():
    """{id du match: nom de son tournoi}."""
    donnees = lire_json(TOURNOIS, {})
    return {m["id"]: t["nom"] for t in tournois.lire() if t["format"] == "rondes" for m in donnees.get(t["id"], {}).get("matchs", [])}


@partie_etat
def vue(nom, config, est_staff):
    """{id du match: sa vidéo}, pour tous : c'est ce qui donne à chacun l'adresse du fichier, que seul le staff a sinon.
    Un match effacé par un nouveau tirage ne la donne plus."""
    connus, fichiers, resultat = matchs_joues(), {}, {}
    for match, r in lire_json(REDIFFUSIONS, {}).items():
        if match not in connus:
            continue
        ident = r["fichier"]
        if ident not in fichiers:   # une soirée entière sert à beaucoup de matchs
            fichiers[ident] = depot.fichier(ident)
        f = fichiers[ident]
        if f:
            resultat[match] = {"fichier": ident, "nom": f["nom"], "adresse": f["adresse"], "debut": r["debut"]}
    return {"rediffusions": resultat}


@depot.utilisation
def utilisation(ident):
    """La dropbox refuse d'effacer une vidéo qui sert ici."""
    connus = matchs_joues()
    return next((f"un match de {connus[m]}" for m, r in lire_json(REDIFFUSIONS, {}).items() if r["fichier"] == ident and m in connus), "")


@route("/api/rediffusions/match")
def rattacher(d):
    """Dit où revoir `match` : dans `fichier`, à partir de `debut` (secondes). Sans fichier, il n'a plus de vidéo."""
    d.exiger_staff()
    donnees, match, ident, debut = lire_json(REDIFFUSIONS, {}), d.corps.get("match"), d.corps.get("fichier"), d.corps.get("debut", 0)
    if not isinstance(match, str) or match not in matchs_joues():
        raise Refus("ce match n'existe plus : les rencontres ont été retirées au sort", "404 Not Found")
    if ident:
        f = depot.fichier(ident) if isinstance(ident, str) else None
        if not f:
            raise Refus("cette vidéo n'est plus dans la dropbox")
        if f["genre"] != "video":
            raise Refus("ce fichier n'est pas une vidéo")
        if type(debut) is not int or not 0 <= debut <= DEBUT_MAX:
            raise Refus("moment invalide")
        donnees[match] = {"fichier": ident, "debut": debut}
    else:
        donnees.pop(match, None)
    ecrire_json(REDIFFUSIONS, donnees)
