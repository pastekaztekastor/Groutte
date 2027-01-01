"""Tournois > Revoir les matchs : où revoir chaque match casté, dans une vidéo de la dropbox du staff (depot.py), et ce que
tout le monde en dit : des réactions, et des commentaires posés à un moment de la vidéo.

Une vidéo contient un match ou toute une soirée : chaque match dit son fichier, et le moment où il y commence.

data/rediffusions.json : {
    "matchs": {id du match: {"fichier": id dans la dropbox, "debut": secondes}},
    "avis": {id du match: {"reactions": {réaction: [noms]},
                           "commentaires": [{"id", "auteur", "texte", "moment": secondes dans la vidéo, "cree_le"}]}}}

Ce n'est pas rangé dans data/tournois.json exprès : charger la base de la salle remplace ce fichier en entier, et les
vidéos ajoutées sur le site avec. Le fichier ne voyage pas (repartition.TOUJOURS). L'id d'un match, lui, est le même des deux
côtés. Un tirage refait donne de nouveaux matchs : les anciens renvois restent écrits, sans rien montrer.
"""
import comptes_donnees as cd
import depot
import tournois
from donnees import REDIFFUSIONS, TOURNOIS, lire_reactions
from extensions import partie_etat
from notifications import extrait, mentionnes, notifier_mentions
from requetes import Refus, interdit, texte
from routes import route
from stockage import ecrire_json, lire_json, maintenant, nouvel_id

DEBUT_MAX = 48 * 3600
COMMENTAIRES_MAX = 300     # par match : ils partent avec l'état
LONGUEUR_MAX = 500


def lire():
    return {"matchs": {}, "avis": {}, **lire_json(REDIFFUSIONS, {})}


def matchs_joues():
    """{id du match: (id, nom) de son tournoi}."""
    donnees = lire_json(TOURNOIS, {})
    return {m["id"]: (t["id"], t["nom"]) for t in tournois.lire() if t["format"] == "rondes" for m in donnees.get(t["id"], {}).get("matchs", [])}


@partie_etat
def vue(nom, config, est_staff):
    """{id du match: sa vidéo, et ce qu'on en dit}, pour tous : c'est ce qui donne à chacun l'adresse du fichier, que seul le staff a sinon.
    Un match effacé par un nouveau tirage ne la donne plus."""
    connus, donnees, fichiers, resultat = matchs_joues(), lire(), {}, {}
    for match, r in donnees["matchs"].items():
        if match not in connus:
            continue
        ident = r["fichier"]
        if ident not in fichiers:   # une soirée entière sert à beaucoup de matchs
            fichiers[ident] = depot.fichier(ident)
        f = fichiers[ident]
        if f:
            resultat[match] = {"fichier": ident, "nom": f["nom"], "adresse": f["adresse"], "debut": r["debut"],
                                **avis_de(donnees, match)}
    return {"rediffusions": resultat}


def avis_de(donnees, match):
    return {"reactions": {}, "commentaires": [], **donnees["avis"].get(match, {})}


@depot.utilisation
def utilisation(ident):
    """La dropbox refuse d'effacer une vidéo qui sert ici."""
    connus = matchs_joues()
    return next((f"un match de {connus[m][1]}" for m, r in lire()["matchs"].items() if r["fichier"] == ident and m in connus), "")


@route("/api/rediffusions/match")
def rattacher(d):
    """Dit où revoir `match` : dans `fichier`, à partir de `debut` (secondes). Sans fichier, il n'a plus de vidéo."""
    d.exiger_staff()
    donnees, match, ident, debut = lire(), d.corps.get("match"), d.corps.get("fichier"), d.corps.get("debut", 0)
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
        ancien = donnees["matchs"].get(match)
        if ancien and ancien["fichier"] != ident:   # une autre vidéo : les commentaires gardent leur place dans le match
            for c in avis_de(donnees, match)["commentaires"]:
                c["moment"] = max(0, c["moment"] - ancien["debut"] + debut)
        donnees["matchs"][match] = {"fichier": ident, "debut": debut}
    else:
        donnees["matchs"].pop(match, None)   # ses commentaires restent, s'il en retrouve une
    ecrire_json(REDIFFUSIONS, donnees)


# --- Réagir et commenter : tout le monde ----------------------------------------------------------------

def ouvrir_avis(d):
    """(toutes les données, ce qu'on dit de ce match), pour un match qu'on peut revoir."""
    donnees, match = lire(), d.corps.get("match")
    if not isinstance(match, str) or match not in donnees["matchs"] or match not in matchs_joues():
        raise Refus("ce match n'a plus de vidéo", "404 Not Found")
    donnees["avis"][match] = avis_de(donnees, match)
    return donnees, donnees["avis"][match]


@route("/api/rediffusions/reagir")
def reagir(d):
    """Une réaction en texte (reactions.json), ou la retirer."""
    d.exiger_parole()
    donnees, avis = ouvrir_avis(d)
    reaction = d.corps.get("reaction")
    if reaction not in lire_reactions():
        raise Refus("réaction inconnue")
    noms = avis["reactions"].setdefault(reaction, [])
    if d.nom in noms:
        noms.remove(d.nom)
    else:
        noms.append(d.nom)
    if not noms:
        del avis["reactions"][reaction]
    ecrire_json(REDIFFUSIONS, donnees)


@route("/api/rediffusions/commenter")
def commenter(d):
    """Pose un commentaire à `moment` (secondes dans la vidéo). Seules les personnes citées avec @ sont prévenues."""
    d.exiger_parole()
    donnees, avis = ouvrir_avis(d)
    message, moment = texte(d.corps, "texte", LONGUEUR_MAX, requis=True), d.corps.get("moment")
    if type(moment) is not int or not 0 <= moment <= DEBUT_MAX:
        raise Refus("moment invalide")
    if len(avis["commentaires"]) >= COMMENTAIRES_MAX:
        raise Refus("ce match a trop de commentaires")
    avis["commentaires"].append({"id": nouvel_id(), "auteur": d.nom, "texte": message, "moment": moment, "cree_le": maintenant()})
    ecrire_json(REDIFFUSIONS, donnees)
    match = d.corps["match"]
    tournoi, nom = matchs_joues()[match]
    notifier_mentions(d.config, d.nom, mentionnes(d.config, message), f"{d.nom} t'a mentionné : {nom}", extrait(message),
                      f"#tournoi-revoir/{tournoi}/{match}/{moment}")


@route("/api/rediffusions/supprimer")
def supprimer(d):
    """Un commentaire, par son auteur ou le staff."""
    donnees, avis = ouvrir_avis(d)
    commentaire = next((c for c in avis["commentaires"] if c["id"] == d.corps.get("commentaire")), None)
    if not commentaire:
        raise Refus("commentaire introuvable", "404 Not Found")
    if commentaire["auteur"] != d.nom and not d.staff:
        raise interdit("seuls l'auteur et le staff peuvent supprimer ce commentaire")
    avis["commentaires"].remove(commentaire)
    ecrire_json(REDIFFUSIONS, donnees)


@cd.renommage
def renommer(ancien, nouveau):
    donnees = lire()
    for avis in donnees["avis"].values():
        avis["reactions"] = {r: [nouveau if n == ancien else n for n in noms] for r, noms in avis.get("reactions", {}).items()}
        for c in avis.get("commentaires", []):
            c["auteur"] = nouveau if c["auteur"] == ancien else c["auteur"]
    if REDIFFUSIONS.is_file():
        ecrire_json(REDIFFUSIONS, donnees)
