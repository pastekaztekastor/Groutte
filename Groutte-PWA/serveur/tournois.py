"""Tournois > Inscription : les tournois proposés (reglages/tournois.json, dans le dépôt, modifié par le webmaster) et qui s'y
inscrit (data/profils.json, « tournois » : [id]). Chaque tournoi donne un rôle à ses inscrits, comme Chef ou
Hébergeur : un rôle automatique, affiché dans le carnet d'adresses, sans aucun droit sur l'appli.

« taille_equipe » : un tournoi « rondes » se joue alors entre équipes fixes de ce nombre de joueurs (Dragon Ball), que le
staff compose parmi les inscrits (competitions.py). L'id « kingoffighters » est celui de Dragon Ball, qui l'a remplacé :
le changer ferait perdre les inscriptions.

Un tournoi « scores » (Multijeux) prend ses jeux dans les réglages, puis dans data/tournois.json : ceux que le staff a
ajoutés, modifiés ou retirés depuis l'appli (competitions.py). Ils voyagent donc avec la base, vers la salle et retour.
"""
import json

from requetes import Refus
from routes import route
from donnees import TOURNOIS
from stockage import PROFILS, REGLAGES, ecrire_json, lire_json

FICHIER = REGLAGES / "tournois.json"
FORMATS = ("rondes", "scores")
MODES = ("score", "duel", "equipe")   # comment se joue un jeu d'un tournoi « scores » (competitions.py)
STEAM = "https://store.steampowered.com/"


def jeux_du_staff(jeux, changes):
    """Les jeux des réglages, avec ce que le staff a changé (`changes` : {id: champs}), puis ceux qu'il a ajoutés."""
    connus = {j["id"]: j for j in jeux}
    return [{"id": i, "nom": i, "steam": "", "mode": "score", "retire": False, **connus.get(i, {}), **changes.get(i, {}), "ajoute": i not in connus}
            for i in dict.fromkeys([*connus, *changes])]


def lire():
    """[{"id", "nom", "role": {"id", "nom"}, "description", "prerequis": [..], "jeux": [{"id", "nom", "steam"}],
    "format", "manches_gagnantes", "taille_equipe" (0 : chacun pour soi)}] ; au format « scores », un jeu a aussi son « mode », et « retires » liste ceux que le
    staff a mis de côté ; les entrées invalides sont ignorées, comme pour roles.json. « format » : comment
    le tournoi se joue dans l'appli (competitions.py), vide s'il n'a que son inscription."""
    try:
        brut = json.loads(FICHIER.read_text(encoding="utf-8"))
    except (FileNotFoundError, ValueError):
        return []
    tournois = []
    for t in brut.get("tournois", []) if isinstance(brut, dict) else []:
        role = t.get("role") if isinstance(t, dict) else None
        if not (isinstance(t.get("id"), str) and isinstance(t.get("nom"), str) and isinstance(role, dict)
                and isinstance(role.get("id"), str) and isinstance(role.get("nom"), str)):
            continue
        tournois.append({
            "id": t["id"], "nom": t["nom"], "role": {"id": role["id"], "nom": role["nom"]},
            "description": t.get("description", "") if isinstance(t.get("description"), str) else "",
            "prerequis": [p for p in t.get("prerequis", []) if isinstance(p, str)],
            "jeux": [{"id": j["id"] if isinstance(j.get("id"), str) else j["nom"], "nom": j["nom"], "steam": j.get("steam", "") if str(j.get("steam", "")).startswith("https://") else ""}
                     for j in t.get("jeux", []) if isinstance(j, dict) and isinstance(j.get("nom"), str)],
            "format": t.get("format") if t.get("format") in FORMATS else "",
            "manches_gagnantes": t["manches_gagnantes"] if type(t.get("manches_gagnantes")) is int and t["manches_gagnantes"] > 0 else 3,
            "taille_equipe": t["taille_equipe"] if type(t.get("taille_equipe")) is int and t["taille_equipe"] > 1 and t.get("format") == "rondes" else 0,
        })
        if tournois[-1]["format"] == "scores":
            tous = jeux_du_staff(tournois[-1]["jeux"], lire_json(TOURNOIS, {}).get(t["id"], {}).get("jeux", {}))
            tournois[-1].update(jeux=[j for j in tous if not j["retire"]], retires=[j for j in tous if j["retire"]])
    return tournois


def inscrits(profils, tournois=None):
    """{id du tournoi: [noms]}."""
    return {t["id"]: sorted(n for n, p in profils.items() if t["id"] in p.get("tournois", []))
            for t in (tournois if tournois is not None else lire())}


def roles(tournois=None):
    """Les rôles des tournois, au format de roles.json (automatiques)."""
    return [{"id": t["role"]["id"], "nom": t["role"]["nom"], "type": "automatique", "source": "tournois"}
            for t in (tournois if tournois is not None else lire())]


def automatiques(profils):
    """{id du rôle: noms des inscrits}, pour les cartes des comptes (etat.py)."""
    tournois = lire()
    par_tournoi = inscrits(profils, tournois)
    return {t["role"]["id"]: set(par_tournoi[t["id"]]) for t in tournois}


@route("/api/tournois/inscription")
def inscription(d):
    """Je m'inscris (`inscrit` : true) ou me désinscris d'un tournoi."""
    ident = d.corps.get("tournoi")
    if not any(t["id"] == ident for t in lire()):
        raise Refus("tournoi inconnu")
    profils = lire_json(PROFILS, {})
    profil = profils.setdefault(d.nom, {})
    miens = [x for x in profil.get("tournois", []) if x != ident]
    profil["tournois"] = miens + [ident] if d.corps.get("inscrit") else miens
    ecrire_json(PROFILS, profils)


def vue(profils):
    """Les tournois, chacun avec ses inscrits."""
    tournois = lire()
    par_tournoi = inscrits(profils, tournois)
    return [dict(t, inscrits=par_tournoi[t["id"]]) for t in tournois]
