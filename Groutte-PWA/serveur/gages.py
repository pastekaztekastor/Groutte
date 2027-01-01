"""Les gages de 2027 : ce que chacun s'est promis, la grille de bingo de chaque plouc, et la dead pool (qui craquera en
premier). Aucun argent ici.

data/gages.json : {"gages": [{"id", "texte", "qui", "cree", "par", "echec": None ou {"qui", "le", "note", "par"}}],
                   "grilles": {nom: {"taille", "cases": [id de gage ou ""]}},
                   "paris": {nom: {"sur", "quand"}},
                   "reglages": {"taille", "limite", "prix"}}

- « qui » : la personne qui s'est fixé le gage, ou "" pour un gage de tout le groupe. « echec » dit qui a craqué et quel
  jour ; « note » est le moment où le staff l'a enregistré.
- Le staff crée les gages et enregistre les échecs. Chacun range les gages dans sa grille comme il veut : une case se
  coche quand son gage est raté, et une ligne, une colonne ou une diagonale entière fait un bingo.
- Jusqu'à la date limite comprise, on remplit sa grille et on parie. Après, tout est figé, la liste des gages aussi.
- Un gage déjà raté ne se place plus et ne se déplace plus : on ne remplit pas sa grille en connaissant la réponse. Pour
  la même raison, la dead pool ferme dès le premier échec, même avant la date limite.
- Avant la fermeture, personne ne voit les grilles ni les paris des autres, staff compris : lui aussi joue.
- Rien de ce qui se calcule (bingos, gagnants) n'est enregistré : annuler un échec remet tout d'aplomb.
"""
from datetime import date

import comptes_donnees as cd
import staff
from donnees import GAGES
from extensions import partie_etat
from notifications import notifier
from requetes import Refus, compte, texte
from routes import route
from stockage import aujourdhui, ecrire_json, lire_json, maintenant, nouvel_id

TAILLES = (3, 4, 5)
REGLAGES_DEPART = {"taille": 4, "limite": "2027-01-15", "prix": ""}
MAX_GAGES = 100
LIEN = "#gages"


def lire():
    donnees = lire_json(GAGES, {})
    donnees.setdefault("gages", [])
    donnees.setdefault("grilles", {})
    donnees.setdefault("paris", {})
    donnees["reglages"] = {**REGLAGES_DEPART, **donnees.get("reglages", {})}
    return donnees


def trouver(donnees, ident):
    g = next((x for x in donnees["gages"] if x["id"] == ident), None)
    if not g:
        raise Refus("ce gage n'existe plus", "404 Not Found")
    return g


# --- Ce qui se calcule ----------------------------------------------------------------------------------

def figees(donnees):
    return aujourdhui() > donnees["reglages"]["limite"]


def paris_fermes(donnees):
    return figees(donnees) or any(g["echec"] for g in donnees["gages"])


def cases(donnees, nom):
    """La grille de `nom`, à la taille actuelle. Une grille faite à une autre taille garde ses cases au même endroit ;
    celles qui dépassent sont perdues, et un gage supprimé laisse une case vide."""
    n = donnees["reglages"]["taille"]
    grille = donnees["grilles"].get(nom)
    resultat = [""] * (n * n)
    if grille:
        connus = {g["id"] for g in donnees["gages"]}
        for i, ident in enumerate(grille["cases"]):
            ligne, colonne = divmod(i, grille["taille"])
            if ligne < n and colonne < n and ident in connus:
                resultat[ligne * n + colonne] = ident
    return resultat


def lignes(n):
    """Toutes les façons de faire un bingo : lignes, colonnes, puis les deux diagonales."""
    return ([[i * n + j for j in range(n)] for i in range(n)] + [[i * n + j for i in range(n)] for j in range(n)]
            + [[i * (n + 1) for i in range(n)], [(i + 1) * (n - 1) for i in range(n)]])


def bingos(donnees, nom):
    """Les lignes entières de sa grille : [[index des cases]]."""
    rates = {g["id"] for g in donnees["gages"] if g["echec"]}
    grille = cases(donnees, nom)
    return [l for l in lignes(donnees["reglages"]["taille"]) if all(grille[i] in rates for i in l)]


def premiers(donnees):
    """Ceux qui ont craqué le premier jour où quelqu'un a craqué : plusieurs le même jour comptent tous."""
    echecs = [g["echec"] for g in donnees["gages"] if g["echec"]]
    jour = min((e["le"] for e in echecs), default="")
    return sorted({e["qui"] for e in echecs if e["le"] == jour})


def gagnants(donnees):
    """Ceux qui avaient parié sur l'un des premiers à craquer."""
    perdants = premiers(donnees)
    return {n for n, p in donnees["paris"].items() if p["sur"] in perdants}


def pariables(donnees, config):
    """Ceux sur qui on peut parier : qui a un gage à lui, ou tout le monde s'il y a un gage du groupe."""
    actifs = set(cd.noms_actifs(config))
    concernes = {g["qui"] for g in donnees["gages"]}
    return sorted(actifs if "" in concernes else actifs & concernes)


@partie_etat
def vue(nom, config, est_staff):
    donnees = lire()
    fige, ferme = figees(donnees), paris_fermes(donnees)
    actifs = set(cd.noms_actifs(config))
    resultat = {
        "liste": donnees["gages"], "reglages": donnees["reglages"], "fige": fige, "paris_fermes": ferme,
        "grille": cases(donnees, nom), "bingos": bingos(donnees, nom),
        "pari": donnees["paris"].get(nom, {}).get("sur", ""), "nb_paris": len(actifs & set(donnees["paris"])),
        "pariables": pariables(donnees, config), "premiers": premiers(donnees),
    }
    if fige:
        resultat["grilles"] = {n: {"cases": cases(donnees, n), "bingos": bingos(donnees, n)}
                               for n in sorted(actifs) if any(cases(donnees, n))}
    if ferme:
        resultat["paris"] = {n: p["sur"] for n, p in donnees["paris"].items() if n in actifs}
    return {"gages": resultat}


# --- Chacun : sa grille et son pari ---------------------------------------------------------------------

@route("/api/gages/grille")
def ranger(d):
    """`cases` : toute la grille, ligne par ligne, un identifiant de gage ou "" par case."""
    donnees = lire()
    if figees(donnees):
        raise Refus("les grilles sont figées")
    voulues, actuelles = d.corps.get("cases"), cases(donnees, d.nom)
    if not isinstance(voulues, list) or len(voulues) != len(actuelles) or not all(isinstance(x, str) for x in voulues):
        raise Refus("la taille des grilles vient de changer : recharge la page")
    places = [x for x in voulues if x]
    if len(places) != len(set(places)):
        raise Refus("un gage ne va que dans une seule case")
    rates = {g["id"] for g in donnees["gages"] if g["echec"]}
    for avant, apres in zip(actuelles, voulues):
        if avant != apres and (avant in rates or apres in rates):
            raise Refus("un gage déjà raté ne se place plus et ne se déplace plus")
    if set(places) - {g["id"] for g in donnees["gages"]}:
        raise Refus("un de ces gages n'existe plus")
    donnees["grilles"][d.nom] = {"taille": donnees["reglages"]["taille"], "cases": voulues}
    ecrire_json(GAGES, donnees)


@route("/api/gages/parier")
def parier(d):
    """`qui` : celui qui craquera en premier, ou "" pour retirer son pari."""
    donnees = lire()
    if paris_fermes(donnees):
        raise Refus("la dead pool est fermée")
    if d.corps.get("qui") == "":
        donnees["paris"].pop(d.nom, None)
    else:
        qui = compte(d.config, d.corps, "qui")
        if qui == d.nom:
            raise Refus("pas sur toi : ce serait trop facile de perdre exprès")
        if qui not in pariables(donnees, d.config):
            raise Refus(f"{qui} n'a pas de gage")
        donnees["paris"][d.nom] = {"sur": qui, "quand": maintenant()}
    ecrire_json(GAGES, donnees)


# --- Staff : les gages, les échecs, les réglages --------------------------------------------------------

def exiger_ouvert(donnees):
    if figees(donnees):
        raise Refus("les grilles sont figées : repousse d'abord la date limite")


@route("/api/gages/enregistrer")
def enregistrer(d):
    """Créer un gage, ou modifier celui de `id`. `qui` : la personne, ou "" pour tout le groupe."""
    d.exiger_staff()
    donnees = lire()
    contenu = texte(d.corps, "texte", 120, requis=True)
    ident = d.corps.get("id")
    g = trouver(donnees, ident) if ident else None
    qui = d.corps.get("qui", "")
    if qui != "" and not (g and qui == g["qui"]):   # un compte désactivé depuis garde son gage
        qui = compte(d.config, d.corps, "qui")
    if g:
        if qui != g["qui"]:
            exiger_ouvert(donnees)
            if g["echec"]:
                raise Refus("ce gage est raté : annule d'abord l'échec")
        g.update(texte=contenu, qui=qui)
        oublier_paris_impossibles(d.config, donnees)
    else:
        exiger_ouvert(donnees)
        if len(donnees["gages"]) >= MAX_GAGES:
            raise Refus("trop de gages")
        donnees["gages"].append({"id": nouvel_id(), "texte": contenu, "qui": qui, "cree": maintenant(), "par": d.nom, "echec": None})
    ecrire_json(GAGES, donnees)


def oublier_paris_impossibles(config, donnees):
    """Un pari sur quelqu'un qui n'a plus de gage ne peut plus être gagné : il s'efface, et son auteur est prévenu."""
    if paris_fermes(donnees):
        return
    possibles = set(pariables(donnees, config))
    perdus = {n: p["sur"] for n, p in donnees["paris"].items() if p["sur"] not in possibles}
    for nom, sur in perdus.items():
        del donnees["paris"][nom]
        notifier(config, "gages", "Dead pool", f"{sur} n'a plus de gage : ton pari est annulé, choisis quelqu'un d'autre.",
                 LIEN + "/deadpool", destinataires={nom})


@route("/api/gages/supprimer")
def supprimer(d):
    d.exiger_staff()
    donnees = lire()
    exiger_ouvert(donnees)
    g = trouver(donnees, d.corps.get("id"))
    if g["echec"]:
        raise Refus("ce gage est raté : annule d'abord l'échec")
    donnees["gages"].remove(g)
    oublier_paris_impossibles(d.config, donnees)
    ecrire_json(GAGES, donnees)
    staff.noter(d, "gage-supprime", g["qui"], g["texte"])


@route("/api/gages/echec")
def echouer(d):
    """Un gage est raté : `le` est le jour (aujourd'hui au plus tard), `qui` la personne si c'est un gage du groupe."""
    d.exiger_staff()
    donnees = lire()
    g = trouver(donnees, d.corps.get("id"))
    if g["echec"]:
        raise Refus("cet échec est déjà enregistré")
    jour = jour_valide(d.corps.get("le"))
    if jour > aujourdhui():
        raise Refus("ce jour n'est pas encore arrivé")
    qui = g["qui"] or compte(d.config, d.corps, "qui")
    avant = {n: len(bingos(donnees, n)) for n in donnees["grilles"]}
    deja = gagnants(donnees)
    g["echec"] = {"qui": qui, "le": jour, "note": maintenant(), "par": d.nom}
    ecrire_json(GAGES, donnees)
    staff.noter(d, "gage-echec", qui, g["texte"])
    actifs = set(cd.noms_actifs(d.config))
    paris_gagnes = (gagnants(donnees) - deja) & actifs
    nouveaux = {n for n, nombre in avant.items() if len(bingos(donnees, n)) > nombre} & actifs
    notifier(d.config, "gages", "Gage raté", f"{qui} a craqué : {g['texte']}", LIEN + "/liste",
             destinataires=actifs - paris_gagnes - nouveaux, sauf=d.nom)
    # Une notification par personne : le bingo et le pari gagné d'un coup tiennent dans la même.
    for nom in sorted(paris_gagnes | nouveaux):
        gains = [nom in nouveaux and "tu as un bingo", nom in paris_gagnes and "tu gagnes la dead pool"]
        notifier(d.config, "gages", "Bingo !" if nom in nouveaux else "Dead pool gagnée",
                 f"{qui} a craqué ({g['texte']}) : {' et '.join(x for x in gains if x)} !",
                 LIEN + ("/grille" if nom in nouveaux else "/deadpool"), destinataires={nom})


@route("/api/gages/annuler")
def annuler(d):
    """L'échec était une erreur : la case se décoche, et la dead pool rouvre si c'était le seul avant la date limite."""
    d.exiger_staff()
    donnees = lire()
    g = trouver(donnees, d.corps.get("id"))
    if not g["echec"]:
        raise Refus("ce gage n'est pas raté")
    qui, g["echec"] = g["echec"]["qui"], None
    ecrire_json(GAGES, donnees)
    staff.noter(d, "gage-annule", qui, g["texte"])


def jour_valide(valeur):
    try:
        return date.fromisoformat(valeur).isoformat()
    except (TypeError, ValueError):
        raise Refus("date invalide")


@route("/api/gages/reglages")
def regler(d):
    """`taille` des grilles, `limite` (dernier jour pour les remplir et parier), `prix` du bon parieur."""
    d.exiger_staff()
    donnees = lire()
    r = donnees["reglages"]
    taille = d.corps.get("taille", r["taille"])
    limite = jour_valide(d.corps.get("limite", r["limite"]))
    prix = texte({"prix": r["prix"], **d.corps}, "prix", 120)
    if isinstance(taille, bool) or taille not in TAILLES:
        raise Refus("taille inconnue")
    if taille != r["taille"]:
        exiger_ouvert(donnees)
        # Les grilles déjà faites passent à la nouvelle taille pour de bon : ce qui dépasse ne revient pas plus tard.
        donnees["reglages"] = {**r, "taille": taille}
        donnees["grilles"] = {n: {"taille": taille, "cases": cases(donnees, n)} for n in donnees["grilles"]}
    nouveau = {"taille": taille, "limite": limite, "prix": prix}
    if nouveau == r:
        return
    donnees["reglages"] = nouveau
    ecrire_json(GAGES, donnees)
    staff.noter(d, "gage-reglages", "", f"{taille} x {taille}, jusqu'au {limite[8:10]}/{limite[5:7]}")


@cd.renommage
def renommer(ancien, nouveau):
    cd.renommer_fichier(GAGES, ancien, nouveau, {"qui", "par", "sur"})
