"""Tournois > une page par tournoi joué dans l'appli : les rencontres et le classement, saisis par le staff.

Le « format » d'un tournoi (reglages/tournois.json) dit comment il se joue ; sans format, il n'a que son inscription.
- « rondes » (Guilty Gear) : tous contre tous. Le tirage au sort fait les rencontres ; un match se gagne en
  « manches_gagnantes » manches. Battre quelqu'un rapporte sa valeur (1 par défaut). Avec « taille_equipe » (Dragon Ball),
  la même chose entre équipes fixes : le tirage, les matchs et les valeurs portent des id d'équipes, que `vue` traduit.
- « scores » (Multijeux) : plusieurs jeux, que le staff ajoute et retire. Chacun a son « mode » :
  « score », un résultat par joueur (temps, points) ; « duel », des matchs avec un gagnant et un perdant, classés par une
  note Elo propre au jeu ; « equipe », la même chose entre équipes. Un jeu rapporte d'autant plus qu'il a de joueurs
  (points_place), et le staff ajoute ou retire des points à la main.

data/tournois.json : {id du tournoi: {
    "joueurs": [noms, dans l'ordre du tirage], "tirage": date, "valeurs": {nom: n},
    "preferes": {nom: id du perso proposé d'office à la saisie de ses matchs},
    "matchs": [{"id", "ronde", "a", "b", "manches": ["a" | "b", dans l'ordre], "perso_a", "perso_b",
                "persos_a", "persos_b": par équipe seulement, {nom du joueur: id de son perso},
                "fini": date de la manche décisive, vide avant,
                "sans_ordre": true si seul le score final a été noté : l'ordre des manches n'est alors pas connu}],
    "sens": {id du jeu: "bas" | "haut"}, "resultats": {id du jeu: {nom: {"texte", "millis"}}}, "ajustements": {nom: n},
    "jeux": {id du jeu: {"nom", "steam", "mode", "retire"}, ce que le staff a changé ou ajouté (tournois.jeux_du_staff)},
    "equipes": {id du jeu, ou du tournoi s'il se joue par équipe: [{"id", "nom": vide si elle n'en a pas, "membres": [noms]}]},
    "duels": {id du jeu: [{"id", "gagnant", "perdant": des noms, ou des id d'équipes, "quand"}, dans l'ordre joué]}}}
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
ELO_DEPART = 1000
ELO_PAS = 32             # ce qu'un match déplace au plus
JEUX_MAX = 40
MEMBRES_MAX = 20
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
                      ("sens", dict), ("resultats", dict), ("ajustements", dict),
                      ("jeux", dict), ("equipes", dict), ("duels", dict)):
        t.setdefault(cle, vide())
    for m in t["matchs"]:
        m.setdefault("fini", "")   # les tirages d'avant la page En direct ne l'ont pas
        m.setdefault("sans_ordre", False)
    return donnees, t


def persos():
    """Les personnages de chaque tournoi (reglages/persos.json), avec leur image si static/icones/persos/<id>.png (ou .webp)
    existe."""
    try:
        par_tournoi = json.loads(FICHIER_PERSOS.read_text(encoding="utf-8"))["persos"].items()
    except (FileNotFoundError, ValueError, AttributeError, KeyError, TypeError):
        return []
    images = {f.stem: f.name for f in ICONES_PERSOS.glob("*") if f.suffix in (".png", ".webp")}
    return [{"id": p["id"], "nom": p["nom"], "tournoi": tournoi, "image": f"static/icones/persos/{images[p['id']]}" if p["id"] in images else ""}
            for tournoi, liste in par_tournoi for p in liste if isinstance(p, dict) and isinstance(p.get("id"), str) and isinstance(p.get("nom"), str)]


def persos_connus(conf):
    """Les id permis dans ce tournoi, et « » : pas choisi."""
    return {"", *(p["id"] for p in persos() if p["tournoi"] == conf["id"])}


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


def points_place(rang, nb_joueurs):
    """Le barème du Multijeux, tout entier ici : le 1er prend autant de points que le jeu a de joueurs, puis un de moins
    par place. Le changer demande de changer aussi les textes de regles-tournois.js et de competitions.js."""
    return max(0, nb_joueurs - rang + 1)


def points_jeu(resultats, sens):
    """{nom: {"rang", "points"}} pour un jeu à score. Des ex æquo ont le même rang et les mêmes points, et le rang suivant
    est sauté."""
    valeurs = [r["millis"] for r in resultats.values()]
    detail = {}
    for nom, r in resultats.items():
        rang = 1 + sum(1 for v in valeurs if (v > r["millis"] if sens == "haut" else v < r["millis"]))
        detail[nom] = {"rang": rang, "points": points_place(rang, len(valeurs))}
    return detail


def nom_equipe(equipe):
    return equipe["nom"] or " et ".join(filter(None, [", ".join(equipe["membres"][:-1]), equipe["membres"][-1]]))


def classement_elo(duels):
    """[{"id", "elo", "victoires", "defaites", "rang"}], du meilleur au moins bon : ceux qui ont joué au moins un match.
    Elo : battre plus fort que soi rapporte plus, et le perdant perd ce que le gagnant prend. Les matchs comptent dans
    l'ordre. La note est arrondie avant de classer : deux notes affichées égales donnent le même rang."""
    lignes = {}
    for m in duels:
        gagnant, perdant = (lignes.setdefault(m[c], {"id": m[c], "nom": m[c], "elo": ELO_DEPART, "victoires": 0, "defaites": 0})
                            for c in ("gagnant", "perdant"))
        gain = ELO_PAS * (1 - 1 / (1 + 10 ** ((perdant["elo"] - gagnant["elo"]) / 400)))
        gagnant["elo"] += gain
        perdant["elo"] -= gain
        gagnant["victoires"] += 1
        perdant["defaites"] += 1
    for l in lignes.values():
        l["elo"] = round(l["elo"])
    return classer(list(lignes.values()), ("elo",))


def detail_jeu(t, jeu):
    """Un jeu du Multijeux. Dans tous les modes, « resultats » : {nom: {"rang", "points", "texte"}} pour chaque personne
    qui y a joué. Un duel ajoute « classement » et « duels » ; par équipe, aussi « equipes ». En équipe, on compte les
    personnes, pas les équipes, et chaque membre prend les points de son équipe."""
    ident, mode = jeu["id"], jeu["mode"]
    if mode == "score":
        resultats, sens = t["resultats"].get(ident, {}), t["sens"].get(ident, "bas")
        detail = points_jeu(resultats, sens)
        return {"mode": mode, "sens": sens, "resultats": {n: dict(detail[n], texte=r["texte"]) for n, r in resultats.items()}}
    duels = t["duels"].get(ident, [])
    classement = classement_elo(duels)
    equipes = {e["id"]: e for e in t["equipes"].get(ident, [])} if mode == "equipe" else {}
    for l in classement:
        l["membres"] = equipes[l["id"]]["membres"] if equipes else [l["id"]]
        l["nom"] = nom_equipe(equipes[l["id"]]) if equipes else l["id"]
    classement.sort(key=lambda l: (l["rang"], l["nom"].casefold()))
    nb = sum(len(l["membres"]) for l in classement)
    resultats = {}
    for l in classement:
        l["points"] = points_place(l["rang"], nb)
        for n in l["membres"]:
            resultats[n] = {"rang": l["rang"], "points": l["points"], "texte": f"{l['nom']}, Elo {l['elo']}" if equipes else f"Elo {l['elo']}"}
    detail = {"mode": mode, "resultats": resultats, "classement": classement, "duels": duels}
    if mode == "equipe":
        detail["equipes"] = [dict(e, titre=nom_equipe(e)) for e in equipes.values()]
    return detail


def classement_scores(t, joueurs, jeux):
    lignes = {n: {"nom": n, "points": t["ajustements"].get(n, 0), "ajustement": t["ajustements"].get(n, 0)} for n in joueurs}
    for jeu in jeux:
        for nom, p in detail_jeu(t, jeu)["resultats"].items():
            lignes[nom]["points"] += p["points"]
    return classer(list(lignes.values()), ("points",))


def joueurs_scores(t, inscrits, jeux):
    """Les inscrits, et ceux qui se sont désinscrits avec un résultat ou des points : rien ne disparaît en silence."""
    return sorted({*inscrits, *t["ajustements"], *(n for j in jeux for n in detail_jeu(t, j)["resultats"])}, key=str.casefold)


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
            if conf["taille_equipe"]:
                resultat[conf["id"]].update(vue_equipes(conf, t, matchs, resultat[conf["id"]]["classement"], inscrits))
        else:
            joueurs = joueurs_scores(t, inscrits, conf["jeux"])
            resultat[conf["id"]] = {"joueurs": joueurs, "jeux": {j["id"]: detail_jeu(t, j) for j in conf["jeux"]},
                                    "classement": classement_scores(t, joueurs, conf["jeux"])}
    return resultat


def vue_equipes(conf, t, matchs, classement, inscrits):
    """Ce qui change quand un tournoi « rondes » se joue par équipe : la page lit des noms d'équipes à la place des id.
    « absents » : les équipes sans match ; « sans_equipe » : les inscrits que personne n'a pris."""
    equipes = [dict(e, titre=nom_equipe(e)) for e in t["equipes"].get(conf["id"], [])]
    par_id = {e["id"]: e for e in equipes}
    lignes = [dict(l, id=l["nom"], nom=par_id[l["nom"]]["titre"], membres=par_id[l["nom"]]["membres"]) for l in classement]
    pris = {n for e in equipes for n in e["membres"]}
    return {
        "equipes": equipes, "joueurs": [par_id[i]["titre"] for i in t["joueurs"]],
        "matchs": [dict(m, a=par_id[m["a"]]["titre"], b=par_id[m["b"]]["titre"]) for m in matchs],
        "classement": sorted(lignes, key=lambda l: (l["rang"], l["nom"].casefold())),
        "absents": [e["titre"] for e in equipes if e["id"] not in t["joueurs"]] if t["tirage"] else [],
        "sans_equipe": [n for n in inscrits if n not in pris],
    }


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


def jeu_demande(d, conf, *modes):
    """L'id du jeu demandé. `modes` : ceux où l'action a un sens (tous, sans précision)."""
    jeu = next((j for j in conf["jeux"] if j["id"] == d.corps.get("jeu")), None)
    if not jeu:
        raise Refus("jeu inconnu")
    if modes and jeu["mode"] not in modes:
        raise Refus("ce jeu ne se joue pas comme ça : la page a changé, relis-la")
    return jeu["id"]


def joueurs_du_tournoi(conf, t):
    return joueurs_scores(t, tournois.inscrits(lire_json(PROFILS, {}), [conf])[conf["id"]], conf["jeux"])


def titre_demande(d, maxi, vide_permis=False):
    """Le nom d'un jeu ou d'une équipe. Dans la requête c'est « titre » : « nom » est toujours le compte qui agit."""
    titre = d.corps.get("titre")
    titre = " ".join(titre.split()) if isinstance(titre, str) else ""
    if not titre and not vide_permis:
        raise Refus("il manque un nom")
    if len(titre) > maxi:
        raise Refus(f"le nom est trop long, {maxi} caractères au plus")
    return titre


@route("/api/tournois/tirage")
def tirer(d):
    """Mélange les inscrits, ou les équipes, et refait toutes les rencontres. S'il y a déjà des résultats, `effacer` : true confirme
    qu'ils sont perdus. Les valeurs des joueurs restent."""
    conf, donnees, t = ouvrir(d, "rondes")
    actifs = cd.noms_actifs(d.config)
    noms = [n for n in tournois.inscrits(lire_json(PROFILS, {}), [conf])[conf["id"]] if n in actifs]
    a_prevenir = set(noms)
    if conf["taille_equipe"]:
        equipes = t["equipes"].get(conf["id"], [])
        noms, a_prevenir = [e["id"] for e in equipes], {n for e in equipes for n in e["membres"]}
    if len(noms) < 2:
        raise Refus("il faut au moins deux équipes" if conf["taille_equipe"] else "il faut au moins deux inscrits")
    if any(m["manches"] for m in t["matchs"]) and d.corps.get("effacer") is not True:
        raise Refus("des matchs sont déjà joués : confirme pour effacer les résultats")
    random.shuffle(noms)
    t.update(joueurs=noms, tirage=maintenant(), matchs=[
        {"id": nouvel_id(), "ronde": i, "a": a, "b": b, "manches": [], "perso_a": "", "perso_b": "", "fini": "", "sans_ordre": False}
        for i, ronde in enumerate(rondes(noms), 1) for a, b in ronde])
    ecrire_json(TOURNOIS, donnees)
    notifier(d.config, "tournois", conf["nom"], f"Le tirage au sort est fait : {len(t['matchs'])} matchs. Regarde qui tu affrontes !",
             "#direct", destinataires=a_prevenir, sauf=d.nom)


@route("/api/tournois/valeur")
def regler_valeur(d):
    """Ce que rapporte `qui` (par équipe, un id d'équipe) à celui qui le bat."""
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
    conf, donnees, t = ouvrir(d, "rondes")
    qui = joueur(d, [n for e in t["equipes"].get(conf["id"], []) for n in e["membres"]] if conf["taille_equipe"] else t["joueurs"])
    perso = d.corps.get("perso")
    if not isinstance(perso, str) or perso not in persos_connus(conf):
        raise Refus("perso inconnu")
    if perso:
        t["preferes"][qui] = perso
    else:
        t["preferes"].pop(qui, None)
    ecrire_json(TOURNOIS, donnees)


@route("/api/tournois/match")
def saisir_match(d):
    """Les manches dans l'ordre (« a » ou « b » : qui la gagne) et les persos. Un match en cours s'enregistre aussi.
    Par équipe, les persos sont dans `persos_a` et `persos_b` : {joueur: perso}. `sans_ordre` : le score final a été noté d'un coup, la page n'affichera pas d'ordre."""
    conf, donnees, t = ouvrir(d, "rondes")
    m = next((x for x in t["matchs"] if x["id"] == d.corps.get("match")), None)
    if not m:
        raise Refus("ce match n'existe plus : les rencontres ont été retirées au sort", "404 Not Found")
    manches = d.corps.get("manches")
    if not isinstance(manches, list) or any(x not in ("a", "b") for x in manches):
        raise Refus("manches invalides")
    if vainqueur({"manches": manches[:-1]}, conf["manches_gagnantes"]):
        raise Refus(f"le match s'arrête à {conf['manches_gagnantes']} manches gagnées")
    connus = persos_connus(conf)
    if conf["taille_equipe"]:
        membres = {e["id"]: e["membres"] for e in t["equipes"][conf["id"]]}
        choisis = {"persos_" + cote: d.corps.get("persos_" + cote, {}) for cote in ("a", "b")}
        if any(not isinstance(c, dict) or not set(c) <= set(membres[m[cle[-1]]]) for cle, c in choisis.items()):
            raise Refus("ces joueurs ne sont pas dans l'équipe : la page a changé, relis-la")
        a_verifier = [p for c in choisis.values() for p in c.values()]
        choisis = {cle: {n: p for n, p in c.items() if p} for cle, c in choisis.items()}
    else:
        choisis = {cle: d.corps.get(cle, "") for cle in ("perso_a", "perso_b")}
        a_verifier = choisis.values()
    if any(not isinstance(p, str) or p not in connus for p in a_verifier):
        raise Refus("perso inconnu")
    # Une correction garde l'heure de fin : la course aux points (page En direct) ne change pas d'ordre.
    fini = (m["fini"] or maintenant()) if vainqueur({"manches": manches}, conf["manches_gagnantes"]) else ""
    m.update(choisis, manches=manches, fini=fini, sans_ordre=bool(fini) and d.corps.get("sans_ordre") is True)
    ecrire_json(TOURNOIS, donnees)


@route("/api/tournois/sens")
def regler_sens(d):
    """Ce qui gagne à ce jeu : la valeur la plus basse (un temps) ou la plus haute (un score)."""
    conf, donnees, t = ouvrir(d, "scores")
    jeu = jeu_demande(d, conf, "score")
    if d.corps.get("sens") not in ("bas", "haut"):
        raise Refus("sens invalide")
    t["sens"][jeu] = d.corps["sens"]
    ecrire_json(TOURNOIS, donnees)


@route("/api/tournois/resultat")
def saisir_resultat(d):
    """Le résultat de `qui` à un jeu ; vide, il est retiré."""
    conf, donnees, t = ouvrir(d, "scores")
    jeu = jeu_demande(d, conf, "score")
    qui = joueur(d, joueurs_du_tournoi(conf, t))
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
    qui = joueur(d, joueurs_du_tournoi(conf, t))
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


@route("/api/tournois/jeu")
def enregistrer_jeu(d):
    """Ajoute un jeu, ou modifie `jeu`. Un jeu déjà joué garde son mode : ses résultats n'auraient plus de sens."""
    conf, donnees, t = ouvrir(d, "scores")
    ancien = next(j for j in conf["jeux"] if j["id"] == jeu_demande(d, conf)) if d.corps.get("jeu") else None
    titre, mode, sens, steam = titre_demande(d, 40), d.corps.get("mode"), d.corps.get("sens", "bas"), d.corps.get("steam", "")
    if mode not in tournois.MODES or sens not in ("bas", "haut"):
        raise Refus("choisis comment ce jeu se joue")
    steam = steam.strip() if isinstance(steam, str) else ""
    if steam and (not steam.startswith(tournois.STEAM) or len(steam) > 300):
        raise Refus(f"le lien doit commencer par {tournois.STEAM}")
    for j in conf["jeux"] + conf["retires"]:
        if j["nom"].casefold() == titre.casefold() and j is not ancien:
            raise Refus("ce jeu est dans les jeux retirés : remets-le" if j["retire"] else "ce jeu existe déjà")
    if ancien and mode != ancien["mode"] and joue(t, ancien["id"]):
        raise Refus("ce jeu a déjà des résultats ou des équipes : il garde sa façon de jouer")
    if not ancien and len(conf["jeux"]) >= JEUX_MAX:
        raise Refus(f"{JEUX_MAX} jeux au plus")
    ident = ancien["id"] if ancien else nouvel_id()
    t["jeux"][ident] = {"nom": titre, "steam": steam, "mode": mode, "retire": False}
    if mode == "score":
        t["sens"][ident] = sens
    ecrire_json(TOURNOIS, donnees)


def joue(t, jeu):
    return any(t[cle].get(jeu) for cle in ("resultats", "duels", "equipes"))


@route("/api/tournois/jeu-retirer")
def retirer_jeu(d):
    """Met un jeu de côté : il ne compte plus, mais ses résultats restent. `remettre` : true le fait revenir."""
    conf, donnees, t = ouvrir(d, "scores")
    remettre = d.corps.get("remettre") is True
    liste = conf["retires"] if remettre else conf["jeux"]
    jeu = jeu_demande(d, dict(conf, jeux=liste))
    if not remettre and not joue(t, jeu) and next(j["ajoute"] for j in liste if j["id"] == jeu):
        t["jeux"].pop(jeu, None)   # ajouté par erreur, jamais joué : rien à garder
        t["sens"].pop(jeu, None)
    else:
        t["jeux"].setdefault(jeu, {})["retire"] = not remettre
    ecrire_json(TOURNOIS, donnees)


def ouvrir_equipes(d):
    """(réglages, toutes les données, celles du tournoi, la clé de ses équipes, le nombre de membres au plus). Les équipes
    sont celles d'un jeu du Multijeux, ou celles de tout le tournoi (« taille_equipe »)."""
    d.exiger_staff()
    conf = next((t for t in tournois.lire() if t["id"] == d.corps.get("tournoi")), None)
    if conf and conf["taille_equipe"]:
        return (conf, *lire(conf["id"]), conf["id"], conf["taille_equipe"])
    conf, donnees, t = ouvrir(d, "scores")
    return conf, donnees, t, jeu_demande(d, conf, "equipe"), MEMBRES_MAX


def matchs_de(t, equipe):
    return [m for m in t["matchs"] if equipe in (m["a"], m["b"])]


@route("/api/tournois/equipe")
def enregistrer_equipe(d):
    """Ajoute une équipe, ou modifie `equipe`. Son nom est facultatif : sans lui, on lit ses membres. Dans un tournoi par
    équipe, elle est fixe : dès son premier match, seul son nom change."""
    conf, donnees, t, jeu, maxi = ouvrir_equipes(d)
    equipes = t["equipes"].setdefault(jeu, [])
    ident = d.corps.get("equipe")
    equipe = next((e for e in equipes if e["id"] == ident), None)
    if ident and not equipe:
        raise Refus("cette équipe n'existe plus")
    titre, membres = titre_demande(d, 30, vide_permis=True), d.corps.get("membres")
    inscrits = tournois.inscrits(lire_json(PROFILS, {}), [conf])[conf["id"]] if conf["taille_equipe"] else joueurs_du_tournoi(conf, t)
    permis = {*inscrits, *(equipe["membres"] if equipe else ())}   # un désinscrit reste dans son équipe
    if isinstance(membres, list) and len(membres) > maxi:
        raise Refus(f"{maxi} joueurs au plus par équipe")
    if not isinstance(membres, list) or not membres or any(not isinstance(n, str) or n not in permis for n in membres):
        raise Refus("choisis les membres parmi les inscrits au tournoi")
    membres = sorted(set(membres), key=str.casefold)
    pris = sorted({n for e in equipes if e is not equipe for n in e["membres"]} & set(membres))
    if pris:
        raise Refus(f"déjà dans une autre équipe : {', '.join(pris)}")
    ecrit = nom_equipe({"nom": titre, "membres": membres}).casefold()   # la page reconnaît une équipe à ce qu'elle affiche
    if any(e is not equipe and nom_equipe(e).casefold() == ecrit for e in equipes):
        raise Refus("une autre équipe porte déjà ce nom")
    if equipe:
        if conf["taille_equipe"] and set(membres) != set(equipe["membres"]):
            if any(m["manches"] for m in matchs_de(t, ident)):
                raise Refus("cette équipe a déjà joué : ses joueurs ne changent plus")
            for m in matchs_de(t, ident):   # des persos ont pu être choisis avant le match
                m["persos_a" if m["a"] == ident else "persos_b"] = {}
        equipe.update(nom=titre, membres=membres)
    else:
        equipes.append({"id": nouvel_id(), "nom": titre, "membres": membres})
    ecrire_json(TOURNOIS, donnees)


@route("/api/tournois/equipe-retirer")
def retirer_equipe(d):
    """Dans un tournoi par équipe, ses matchs pas joués partent avec elle, et les autres rencontres restent."""
    conf, donnees, t, jeu, _ = ouvrir_equipes(d)
    ident = d.corps.get("equipe")
    if conf["taille_equipe"]:
        siens = matchs_de(t, ident)
        if any(m["manches"] for m in siens):
            raise Refus("cette équipe a joué : efface d'abord ses résultats")
        t["matchs"] = [m for m in t["matchs"] if m not in siens]
        t["joueurs"] = [i for i in t["joueurs"] if i != ident]
        t["valeurs"].pop(ident, None)
        if len(t["joueurs"]) < 2:
            t.update(joueurs=[], matchs=[], tirage="")
    if any(ident in (m["gagnant"], m["perdant"]) for m in t["duels"].get(jeu, [])):
        raise Refus("cette équipe a joué : supprime d'abord ses matchs")
    t["equipes"][jeu] = [e for e in t["equipes"].get(jeu, []) if e["id"] != ident]
    ecrire_json(TOURNOIS, donnees)


@route("/api/tournois/duel")
def saisir_duel(d):
    """Note un match (`gagnant`, `perdant`), ou corrige `duel` : il garde sa place, puisque l'Elo dépend de l'ordre."""
    conf, donnees, t = ouvrir(d, "scores")
    jeu = jeu_demande(d, conf, "duel", "equipe")
    duels, ident = t["duels"].setdefault(jeu, []), d.corps.get("duel")
    duel = next((m for m in duels if m["id"] == ident), None)
    if ident and not duel:
        raise Refus("ce match n'existe plus")
    mode = next(j["mode"] for j in conf["jeux"] if j["id"] == jeu)
    permis = ({e["id"] for e in t["equipes"].get(jeu, [])} if mode == "equipe"
              else {*joueurs_du_tournoi(conf, t), *([duel["gagnant"], duel["perdant"]] if duel else [])})
    camps = {c: d.corps.get(c) for c in ("gagnant", "perdant")}
    if any(not isinstance(c, str) or c not in permis for c in camps.values()):
        raise Refus("choisis qui a gagné et qui a perdu")
    if camps["gagnant"] == camps["perdant"]:
        raise Refus("le gagnant et le perdant sont les mêmes")
    if duel:
        duel.update(camps)
    else:
        duels.append({"id": nouvel_id(), **camps, "quand": maintenant()})
    ecrire_json(TOURNOIS, donnees)


@route("/api/tournois/duel-retirer")
def retirer_duel(d):
    conf, donnees, t = ouvrir(d, "scores")
    jeu = jeu_demande(d, conf, "duel", "equipe")
    t["duels"][jeu] = [m for m in t["duels"].get(jeu, []) if m["id"] != d.corps.get("duel")]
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
        for e in (e for liste in t.get("equipes", {}).values() for e in liste):
            e["membres"] = [nouveau if n == ancien else n for n in e["membres"]]
        for m in (m for jeu, liste in t.get("duels", {}).items() if not t.get("equipes", {}).get(jeu) for m in liste):
            for camp in ("gagnant", "perdant"):   # par équipe, ce sont des id d'équipes
                if m[camp] == ancien:
                    m[camp] = nouveau
        persos_joues = [m[cle] for m in t.get("matchs", []) for cle in ("persos_a", "persos_b") if cle in m]
        for par_nom in (*persos_joues, t.get("valeurs", {}), t.get("preferes", {}), t.get("ajustements", {}), *t.get("resultats", {}).values()):
            if ancien in par_nom:
                par_nom[nouveau] = par_nom.pop(ancien)
    if donnees:
        ecrire_json(TOURNOIS, donnees)
