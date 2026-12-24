"""Tournois > une page par tournoi joué dans l'appli : les rencontres et le classement, saisis par le staff.

Le « format » d'un tournoi (reglages/tournois.json) dit comment il se joue ; sans format, il n'a que son inscription.
- « rondes » (Guilty Gear) : tous contre tous. Le tirage au sort fait les rencontres ; un match se gagne en
  « manches_gagnantes » manches. Battre quelqu'un rapporte sa valeur (1 par défaut).
- « scores » (Multijeux) : un résultat par joueur et par jeu. Les trois meilleurs prennent 3, 2 et 1 points, et le staff
  ajoute ou retire des points à la main.

data/tournois.json : {id du tournoi: {
    "joueurs": [noms, dans l'ordre du tirage], "tirage": date, "valeurs": {nom: n},
    "preferes": {nom: id du perso proposé d'office à la saisie de ses matchs},
    "matchs": [{"id", "ronde", "a", "b", "manches": ["a" | "b", dans l'ordre], "perso_a", "perso_b",
                "fini": date de la manche décisive, vide avant,
                "sans_ordre": true si seul le score final a été noté : l'ordre des manches n'est alors pas connu}],
    "sens": {id du jeu: "bas" | "haut"}, "resultats": {id du jeu: {nom: {"texte", "millis"}}}, "ajustements": {nom: n}}}
Les points ne sont jamais enregistrés : ils se recalculent (classement_rondes, classement_scores).
"""
import json
import random
import re

import comptes_donnees as cd
import tournois
from donnees import TOURNOIS
from notifications import notifier
from requetes import Refus
from routes import route
from stockage import PROFILS, REGLAGES, STATIQUE_PROJET, ecrire_json, lire_json, maintenant, nouvel_id

FICHIER_PERSOS = REGLAGES / "persos.json"
ICONES_PERSOS = STATIQUE_PROJET / "icones" / "persos"
POINTS = (3, 2, 1)       # Multijeux : le 1er, le 2e et le 3e de chaque jeu
VALEUR_MAX = 99
AJUSTEMENT_MAX = 999
# Un score (« 12 500 »), des secondes (« 83,5 ») ou un temps (« 1:23,45 », « 1:02:03 »).
RESULTAT = re.compile(r"(?:(?:(\d{1,3}):)?(\d{1,3}):)?(\d{1,15})(?:[.,](\d{1,3}))?")


# --- Lecture ------------------------------------------------------------------------------------------

def lire(ident):
    """(toutes les données, celles de ce tournoi, complétées)."""
    donnees = lire_json(TOURNOIS, {})
    t = donnees.setdefault(ident, {})
    for cle, vide in (("joueurs", list), ("tirage", str), ("valeurs", dict), ("preferes", dict), ("matchs", list),
                      ("sens", dict), ("resultats", dict), ("ajustements", dict)):
        t.setdefault(cle, vide())
    for m in t["matchs"]:
        m.setdefault("fini", "")   # les tirages d'avant la page En direct ne l'ont pas
        m.setdefault("sans_ordre", False)
    return donnees, t


def persos():
    """Les personnages (reglages/persos.json), avec leur image si static/icones/persos/<id>.png (ou .webp) existe."""
    try:
        liste = json.loads(FICHIER_PERSOS.read_text(encoding="utf-8")).get("persos", [])
    except (FileNotFoundError, ValueError, AttributeError):
        return []
    images = {f.stem: f.name for f in ICONES_PERSOS.glob("*") if f.suffix in (".png", ".webp")}
    return [{"id": p["id"], "nom": p["nom"], "image": f"static/icones/persos/{images[p['id']]}" if p["id"] in images else ""}
            for p in liste if isinstance(p, dict) and isinstance(p.get("id"), str) and isinstance(p.get("nom"), str)]


# --- Tous contre tous ---------------------------------------------------------------------------------

def rondes(joueurs):
    """Les rencontres de tous contre tous, ronde par ronde : [[(a, b)]] (méthode du cercle : le premier reste en place,
    les autres tournent). Chacun joue au plus une fois par ronde ; à un nombre impair, un joueur est exempt."""
    cercle = list(joueurs) + ([None] if len(joueurs) % 2 else [])
    n = len(cercle)
    resultat = []
    for _ in range(n - 1):
        paires = [(cercle[i], cercle[n - 1 - i]) for i in range(n // 2)]
        resultat.append([p for p in paires if None not in p])
        cercle = [cercle[0], cercle[-1], *cercle[1:-1]]
    return resultat


def vainqueur(match, manches_gagnantes):
    """« a », « b », ou « » tant que personne n'a assez de manches."""
    return next((cote for cote in ("a", "b") if match["manches"].count(cote) >= manches_gagnantes), "")


def classer(lignes, cles):
    """Trie du meilleur au moins bon et pose le rang ; à égalité sur toutes les `cles`, le même rang."""
    lignes.sort(key=lambda l: (*(-l[c] for c in cles), l["nom"].casefold()))
    for i, l in enumerate(lignes):
        precedent = lignes[i - 1] if i else None
        l["rang"] = precedent["rang"] if precedent and all(precedent[c] == l[c] for c in cles) else i + 1
    return lignes


def classement_rondes(t, manches_gagnantes):
    """Les points d'abord (la valeur de chaque adversaire battu), puis les victoires. Quand tout le monde vaut 1, c'est
    exactement l'ordre des victoires."""
    lignes = {n: {"nom": n, "points": 0, "victoires": 0, "defaites": 0, "valeur": t["valeurs"].get(n, 1)} for n in t["joueurs"]}
    for m in t["matchs"]:
        cote = vainqueur(m, manches_gagnantes)
        if not cote:
            continue
        gagnant, perdant = lignes[m[cote]], lignes[m["b" if cote == "a" else "a"]]
        gagnant["victoires"] += 1
        gagnant["points"] += perdant["valeur"]
        perdant["defaites"] += 1
    return classer(list(lignes.values()), ("points", "victoires"))


# --- Scores -------------------------------------------------------------------------------------------

def lire_resultat(texte):
    """Un résultat tapé, en millièmes (secondes pour un temps), pour comparer sans arrondi."""
    m = RESULTAT.fullmatch(re.sub(r"\s", "", texte))
    if not m:
        raise Refus("résultat illisible : tape un score (12500) ou un temps (1:23,45)")
    heures, minutes, unites, decimales = m.groups()
    if minutes is not None and int(unites) > 59 or heures is not None and int(minutes) > 59:
        raise Refus("temps invalide : pas plus de 59 après les deux-points")
    secondes = int(heures or 0) * 3600 + int(minutes or 0) * 60 + int(unites)
    return secondes * 1000 + int((decimales or "").ljust(3, "0"))


def points_jeu(resultats, sens):
    """{nom: {"rang", "points"}} pour un jeu. Des ex æquo ont le même rang et les mêmes points, et le rang suivant est
    sauté (deux premiers : 3 points chacun, puis un troisième)."""
    valeurs = [r["millis"] for r in resultats.values()]
    detail = {}
    for nom, r in resultats.items():
        rang = 1 + sum(1 for v in valeurs if (v > r["millis"] if sens == "haut" else v < r["millis"]))
        detail[nom] = {"rang": rang, "points": POINTS[rang - 1] if rang <= len(POINTS) else 0}
    return detail


def classement_scores(t, joueurs, jeux):
    lignes = {n: {"nom": n, "points": t["ajustements"].get(n, 0), "ajustement": t["ajustements"].get(n, 0)} for n in joueurs}
    for jeu in jeux:
        for nom, p in points_jeu(t["resultats"].get(jeu, {}), t["sens"].get(jeu, "bas")).items():
            lignes[nom]["points"] += p["points"]
    return classer(list(lignes.values()), ("points",))


def joueurs_scores(t, inscrits, jeux):
    """Les inscrits, et ceux qui se sont désinscrits avec un résultat ou des points : rien ne disparaît en silence."""
    return sorted({*inscrits, *t["ajustements"], *(n for j in jeux for n in t["resultats"].get(j, {}))}, key=str.casefold)


# --- Ce que voit chaque compte ------------------------------------------------------------------------

def vue(config, profils):
    """{id du tournoi: sa page}, pour les tournois qui ont un format. Tout le monde voit tout."""
    actifs = cd.noms_actifs(config)
    resultat = {}
    for conf in tournois.lire():
        if not conf["format"]:
            continue
        _, t = lire(conf["id"])
        inscrits = [n for n in tournois.inscrits(profils, [conf])[conf["id"]] if n in actifs]
        if conf["format"] == "rondes":
            matchs = [dict(m, vainqueur=vainqueur(m, conf["manches_gagnantes"])) for m in t["matchs"]]
            resultat[conf["id"]] = {
                "tirage": t["tirage"], "joueurs": t["joueurs"], "matchs": matchs,
                "classement": classement_rondes(t, conf["manches_gagnantes"]), "preferes": t["preferes"],
                "absents": [n for n in inscrits if n not in t["joueurs"]] if t["tirage"] else [],
            }
        else:
            ids = [j["id"] for j in conf["jeux"]]
            joueurs = joueurs_scores(t, inscrits, ids)
            jeux = {}
            for j in ids:
                resultats, sens = t["resultats"].get(j, {}), t["sens"].get(j, "bas")
                detail = points_jeu(resultats, sens)
                jeux[j] = {"sens": sens, "resultats": {n: dict(detail[n], texte=r["texte"]) for n, r in resultats.items()}}
            resultat[conf["id"]] = {"joueurs": joueurs, "jeux": jeux, "classement": classement_scores(t, joueurs, ids)}
    return resultat


# --- Actions du staff ---------------------------------------------------------------------------------

def ouvrir(d, format_voulu):
    """(réglages du tournoi, toutes les données, celles du tournoi) pour une action du staff."""
    d.exiger_staff()
    conf = next((t for t in tournois.lire() if t["id"] == d.corps.get("tournoi")), None)
    if not conf or conf["format"] != format_voulu:
        raise Refus("tournoi inconnu")
    return (conf, *lire(conf["id"]))


def joueur(d, noms):
    qui = d.corps.get("qui")
    if not isinstance(qui, str) or qui not in noms:
        raise Refus("cette personne ne joue pas ce tournoi")
    return qui


def jeu_demande(d, conf):
    ident = d.corps.get("jeu")
    if not any(j["id"] == ident for j in conf["jeux"]):
        raise Refus("jeu inconnu")
    return ident


@route("/api/tournois/tirage")
def tirer(d):
    """Mélange les inscrits et refait toutes les rencontres. S'il y a déjà des résultats, `effacer` : true confirme
    qu'ils sont perdus. Les valeurs des joueurs restent."""
    conf, donnees, t = ouvrir(d, "rondes")
    actifs = cd.noms_actifs(d.config)
    noms = [n for n in tournois.inscrits(lire_json(PROFILS, {}), [conf])[conf["id"]] if n in actifs]
    if len(noms) < 2:
        raise Refus("il faut au moins deux inscrits")
    if any(m["manches"] for m in t["matchs"]) and d.corps.get("effacer") is not True:
        raise Refus("des matchs sont déjà joués : confirme pour effacer les résultats")
    random.shuffle(noms)
    t.update(joueurs=noms, tirage=maintenant(), matchs=[
        {"id": nouvel_id(), "ronde": i, "a": a, "b": b, "manches": [], "perso_a": "", "perso_b": "", "fini": "", "sans_ordre": False}
        for i, ronde in enumerate(rondes(noms), 1) for a, b in ronde])
    ecrire_json(TOURNOIS, donnees)
    notifier(d.config, "tournois", conf["nom"], f"Le tirage au sort est fait : {len(t['matchs'])} matchs. Regarde qui tu affrontes !",
             "#direct", destinataires=set(noms), sauf=d.nom)


@route("/api/tournois/valeur")
def regler_valeur(d):
    """Ce que rapporte `qui` à celui qui le bat."""
    _, donnees, t = ouvrir(d, "rondes")
    qui = joueur(d, t["joueurs"])
    valeur = d.corps.get("valeur")
    if type(valeur) is not int or not 0 <= valeur <= VALEUR_MAX:
        raise Refus(f"la valeur est un nombre entier, de 0 à {VALEUR_MAX}")
    t["valeurs"][qui] = valeur
    ecrire_json(TOURNOIS, donnees)


@route("/api/tournois/perso-prefere")
def regler_perso(d):
    """Le perso proposé d'office pour `qui` ; vide, il n'en a plus. Les matchs déjà saisis ne changent pas."""
    _, donnees, t = ouvrir(d, "rondes")
    qui = joueur(d, t["joueurs"])
    perso = d.corps.get("perso")
    if not isinstance(perso, str) or perso not in {"", *(p["id"] for p in persos())}:
        raise Refus("perso inconnu")
    if perso:
        t["preferes"][qui] = perso
    else:
        t["preferes"].pop(qui, None)
    ecrire_json(TOURNOIS, donnees)


@route("/api/tournois/match")
def saisir_match(d):
    """Les manches dans l'ordre (« a » ou « b » : qui la gagne) et les persos. Un match en cours s'enregistre aussi.
    `sans_ordre` : le score final a été noté d'un coup, la page n'affichera pas d'ordre."""
    conf, donnees, t = ouvrir(d, "rondes")
    m = next((x for x in t["matchs"] if x["id"] == d.corps.get("match")), None)
    if not m:
        raise Refus("ce match n'existe plus : les rencontres ont été retirées au sort", "404 Not Found")
    manches = d.corps.get("manches")
    if not isinstance(manches, list) or any(x not in ("a", "b") for x in manches):
        raise Refus("manches invalides")
    if vainqueur({"manches": manches[:-1]}, conf["manches_gagnantes"]):
        raise Refus(f"le match s'arrête à {conf['manches_gagnantes']} manches gagnées")
    connus = {"", *(p["id"] for p in persos())}
    choisis = {cle: d.corps.get(cle, "") for cle in ("perso_a", "perso_b")}
    if any(not isinstance(p, str) or p not in connus for p in choisis.values()):
        raise Refus("perso inconnu")
    # Une correction garde l'heure de fin : la course aux points (page En direct) ne change pas d'ordre.
    fini = (m["fini"] or maintenant()) if vainqueur({"manches": manches}, conf["manches_gagnantes"]) else ""
    m.update(choisis, manches=manches, fini=fini, sans_ordre=bool(fini) and d.corps.get("sans_ordre") is True)
    ecrire_json(TOURNOIS, donnees)


@route("/api/tournois/sens")
def regler_sens(d):
    """Ce qui gagne à ce jeu : la valeur la plus basse (un temps) ou la plus haute (un score)."""
    conf, donnees, t = ouvrir(d, "scores")
    jeu = jeu_demande(d, conf)
    if d.corps.get("sens") not in ("bas", "haut"):
        raise Refus("sens invalide")
    t["sens"][jeu] = d.corps["sens"]
    ecrire_json(TOURNOIS, donnees)


@route("/api/tournois/resultat")
def saisir_resultat(d):
    """Le résultat de `qui` à un jeu ; vide, il est retiré."""
    conf, donnees, t = ouvrir(d, "scores")
    jeu = jeu_demande(d, conf)
    inscrits = tournois.inscrits(lire_json(PROFILS, {}), [conf])[conf["id"]]
    qui = joueur(d, joueurs_scores(t, inscrits, [j["id"] for j in conf["jeux"]]))
    texte = d.corps.get("valeur")
    if not isinstance(texte, str) or len(texte) > 30:
        raise Refus("résultat invalide")
    texte = " ".join(texte.split())
    resultats = t["resultats"].setdefault(jeu, {})
    if texte:
        resultats[qui] = {"texte": texte, "millis": lire_resultat(texte)}
    else:
        resultats.pop(qui, None)
    ecrire_json(TOURNOIS, donnees)


@route("/api/tournois/ajuster")
def ajuster(d):
    """Ajoute (`delta` : 1) ou retire (-1) un point à la main."""
    conf, donnees, t = ouvrir(d, "scores")
    inscrits = tournois.inscrits(lire_json(PROFILS, {}), [conf])[conf["id"]]
    qui = joueur(d, joueurs_scores(t, inscrits, [j["id"] for j in conf["jeux"]]))
    delta = d.corps.get("delta")
    if type(delta) is not int or delta not in (1, -1):
        raise Refus("ajustement invalide")
    total = t["ajustements"].get(qui, 0) + delta
    if abs(total) > AJUSTEMENT_MAX:
        raise Refus("trop de points ajoutés à la main")
    if total:
        t["ajustements"][qui] = total
    else:
        t["ajustements"].pop(qui, None)
    ecrire_json(TOURNOIS, donnees)


@cd.renommage
def renommer(ancien, nouveau):
    """Tournoi par tournoi, et seulement là où il y a des noms : un compte peut s'appeler comme un jeu ou une clé."""
    donnees = lire_json(TOURNOIS, {})
    for t in donnees.values():
        t["joueurs"] = [nouveau if n == ancien else n for n in t.get("joueurs", [])]
        for m in t.get("matchs", []):
            for cote in ("a", "b"):
                if m[cote] == ancien:
                    m[cote] = nouveau
        for par_nom in (t.get("valeurs", {}), t.get("preferes", {}), t.get("ajustements", {}), *t.get("resultats", {}).values()):
            if ancien in par_nom:
                par_nom[nouveau] = par_nom.pop(ancien)
    if donnees:
        ecrire_json(TOURNOIS, donnees)
