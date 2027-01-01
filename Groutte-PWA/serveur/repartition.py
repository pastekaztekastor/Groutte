"""Qui modifie quoi, quand l'appli tourne à deux endroits : le site, et le serveur local de la salle, sans internet (lieu.py).

Les deux ne se parlent pas : la base voyage à la main, dans un fichier (Staff > Site et salle). Chaque type de données (un
« domaine ») a donc un seul propriétaire à la fois, le site ou la salle. L'autre côté le montre et refuse de le modifier :
il n'y a jamais deux versions à départager.

- reglages/partage.json dit où va chaque domaine ; ici, de quoi il est fait (fichiers, champs) et quelles actions l'écrivent.
- data/partage.json : {"id", "actif": bool, "depuis", "par", "proprietaires": {domaine: "site" | "local"}, "arrete",
  "empreinte", "anciens": les id des partages d'avant}. Écrit par le site seulement, il voyage avec la base. Absent ou inactif, le site garde tous ses droits.
  La répartition y est recopiée au démarrage : changer le réglage en cours de route ne donne pas deux propriétaires.
- « id » reconnaît le partage : le site refuse la base d'un partage qu'il n'a pas démarré, et prévient si ce n'est pas le dernier.

La salle, avant son premier chargement, n'est pas bridée : elle n'a encore rien à protéger. Chargée mais sans partage
actif, elle ne modifie rien.

Une nouvelle action se range dans ACTIONS (ou TOUJOURS), un nouveau fichier dans FICHIERS_DE (ou il ne voyage pas) :
tests/test_repartition.py vérifie que toutes les actions sont rangées, et une action oubliée est refusée pendant le partage.
"""
import copy
import hashlib
import json

import comptes_donnees as cd
import lieu
import staff
from extensions import avant_action, partie_etat
from requetes import Refus
from routes import route
from stockage import DOSSIER_DONNEES, REGLAGES, ecrire_json, lire_json, maintenant, nouvel_id

SITE, LOCAL = "site", "local"
REGLAGE = REGLAGES / "partage.json"
PARTAGE = DOSSIER_DONNEES / "partage.json"

# Le nom de chaque domaine, comme on l'écrit à un plouc.
DOMAINES = {
    "comptes": "les comptes, les codes et les fiches",
    "argent": "l'argent",
    "sejour": "les dates, les lits, les repas et les menus",   # ensemble : changer ses dates modifie les trois autres
    "tournois": "les tournois",
    "forum": "le forum",
    "annonces": "les annonces",
    "souvenirs": "les photos, les vidéos et le DJ set",   # rien ne voyage : ces fichiers restent sur le site
}

# Les fichiers de data/ qui voyagent, et leur domaine. Ce qui n'est pas ici reste où il est : les jetons et les clés
# (acces, vapid, abonnements), et ce que chaque serveur tient pour lui (lus, pings, journal-staff, taches, reglages-llm).
FICHIERS_DE = {
    "comptes.json": "comptes", "profils.json": "comptes",
    "gite-salle.json": "argent", "creances.json": "argent", "depenses.json": "argent", "categories.json": "argent",
    "reglages-compta.json": "argent", "remboursements.json": "argent", "dettes-manuelles.json": "argent",
    "presences.json": "sejour", "lits.json": "sejour", "repas.json": "sejour", "menus.json": "sejour",
    "tournois.json": "tournois", "forum.json": "forum", "annonces.json": "annonces",
}
FICHIERS = (*FICHIERS_DE, PARTAGE.name)
# Les champs qui ne sont pas du domaine de leur fichier. Dans profils.json, ce sont ceux de chaque personne.
CHAMPS = {
    "profils.json": {"tournois": "tournois", "matelas": "sejour", "duvets": "sejour", "categories": "argent"},
    "gite-salle.json": {"lits": "sejour", "salle_couchage": "sejour", "literie": "sejour"},
}

# Ce que chaque action écrit : le début de son adresse, et ses domaines. Le début le plus long l'emporte.
ACTIONS = {
    "/api/inscription": ("comptes",), "/api/code/": ("comptes",), "/api/roles/": ("comptes",), "/api/avatar/": ("comptes",),
    "/api/paiement": ("comptes",), "/api/notifs/prefs": ("comptes",), "/api/staff/": ("comptes",),
    "/api/staff/desactiver": ("comptes", "argent"),   # ses dettes sont effacées
    "/api/staff/renommer": tuple(DOMAINES),           # un nom est écrit partout
    "/api/argent/": ("argent",), "/api/creances/": ("argent",), "/api/comptes/": ("argent",), "/api/compta/": ("argent",),
    "/api/depenses/": ("argent",), "/api/suivi/": ("argent",), "/api/llm/": ("argent",), "/api/gite/": ("argent",),
    "/api/gite/accepter": ("comptes",),
    "/api/gite/lit": ("sejour",), "/api/gite/literie": ("sejour",), "/api/gite/salle-couchage": ("sejour",),
    "/api/presence": ("sejour",), "/api/lits/": ("sejour",), "/api/repas": ("sejour",), "/api/menu/": ("sejour",),
    "/api/tournois/": ("tournois",),
    "/api/forum/": ("forum",),
    "/api/annonces/": ("annonces",), "/api/contact/": ("annonces",),
    "/api/depot/": ("souvenirs",),
}
# Ce qui n'écrit que ce que chaque serveur garde pour lui : permis partout.
TOUJOURS = ("/api/lu", "/api/pings/", "/api/notifs/abonner", "/api/notifs/desabonner", "/api/notifs/test", "/api/partage/",
             "/api/echange/",   # l'export et le chargement de la base
             "/api/rediffusions/",   # les vidéos des matchs : hors de tournois.json, que la base de la salle remplace
             "/api/horloge")    # l'heure donnée à la Raspberry de la salle


# --- Où l'on est, et ce qu'on peut y modifier -----------------------------------------------------------

def ici():
    return LOCAL if lieu.LOCAL else SITE


def reglage():
    """{domaine: "site" | "local"} de reglages/partage.json. Une valeur absente ou mal écrite : le site."""
    brut = lire_json(REGLAGE, {})
    return {d: LOCAL if brut.get(d) == LOCAL else SITE for d in DOMAINES}


def lire():
    return lire_json(PARTAGE, {})


def proprietaires(partage):
    return {d: partage.get("proprietaires", {}).get(d, SITE) for d in DOMAINES}


def modifiable(domaine):
    """Ce domaine se modifie-t-il sur ce serveur, en ce moment ?"""
    partage = lire()
    if not partage.get("actif"):
        return not lieu.LOCAL or not (PARTAGE.exists() or lieu.IMPORT.exists())
    return proprietaires(partage)[domaine] == ici()


def domaines_de(chemin, corps):
    """Les domaines qu'écrit cette action, ou None si elle n'est rangée nulle part."""
    if chemin.startswith(TOUJOURS):
        return ()
    if chemin == "/api/profil":   # les champs envoyés décident ; le guide déjà vu se note partout
        return tuple({CHAMPS["profils.json"].get(cle, "comptes") for cle in corps if cle not in ("nom", "guide_vu")})
    if chemin == "/api/televerser":   # une image ou un fichier ne compte qu'avec l'action qui le joint, vérifiée à son tour
        return ("comptes",) if corps.get("type") == "avatar" else ()
    debuts = [d for d in ACTIONS if chemin.startswith(d)]
    return ACTIONS[max(debuts, key=len)] if debuts else None


@avant_action
def verifier(config, chemin, corps):
    domaines = domaines_de(chemin, corps)
    if chemin == "/api/televerser" and lieu.LOCAL and not cd.lire_comptes(config).get(corps.get("nom"), {}).get("staff"):
        domaines = ("comptes", "forum", "argent")   # en salle, seul le staff envoie un fichier : la base à charger
    ailleurs = [d for d in (domaines if domaines is not None else DOMAINES) if not modifiable(d)]
    if not ailleurs:
        return
    if not lire().get("actif"):
        raise Refus("ici on regarde seulement : le partage avec la salle n'est pas démarré, tout se modifie sur le site")
    if chemin == "/api/staff/renommer":
        raise Refus("aucun compte ne se renomme pendant le partage avec la salle : arrête-le d'abord (Site et salle)")
    if domaines is None:
        raise Refus("cette action n'est pas prévue pendant le partage avec la salle")
    quoi = " et ".join(DOMAINES[d] for d in ailleurs)
    raise Refus(f"en ce moment, {quoi}, ça se modifie {'sur le site, avec internet' if lieu.LOCAL else 'dans la salle, sur son wifi'}")


# --- Réunir deux bases ----------------------------------------------------------------------------------
# Ces fonctions ne lisent et n'écrivent aucun fichier : {nom de fichier: contenu} en entrée comme en sortie.

def _melanger(fichier, ici, recu, prendre):
    """Le contenu à écrire : de `recu` pour les domaines `prendre`, d'`ici` pour les autres. None : pas de fichier."""
    domaine, champs = FICHIERS_DE[fichier], CHAMPS.get(fichier)
    if not champs:
        return recu if domaine in prendre and recu is not None else ici

    def reunir(ici, recu):
        base, autre = (recu, ici) if domaine in prendre else (ici, recu)
        resultat = {cle: v for cle, v in base.items() if champs.get(cle, domaine) == domaine}
        for cle, d in champs.items():
            source = recu if d in prendre else ici
            if cle in source:
                resultat[cle] = source[cle]
        if base.get("guide_vu") or autre.get("guide_vu"):
            resultat["guide_vu"] = True
        return resultat

    if ici is None and recu is None:
        return None
    ici, recu = ici or {}, recu or {}
    if fichier != "profils.json":
        return reunir(ici, recu)
    # Une personne absente de l'autre base (inscrite sur le site depuis la dernière copie) garde ce qu'elle a. Connue
    # seulement de l'autre (un compte neuf, sans profil sur le site, qui s'inscrit à un tournoi dans la salle), elle
    # garde ce que l'autre possède d'elle.
    base = recu if domaine in prendre else ici
    profils = {n: base[n] if n in base and n not in (ici if base is recu else recu) else reunir(ici.get(n, {}), recu.get(n, {}))
               for n in dict.fromkeys([*base, *ici, *recu])}
    return {n: p for n, p in profils.items() if p or n in base}


def noms_cites(base):
    """Les personnes que citent les fichiers qui peuvent appartenir à la salle : tournois et séjour."""
    noms = {*base.get("presences.json", {}), *base.get("profils.json", {})}
    noms |= {r["nom"] for r in base.get("lits.json", {}).get("reservations", [])}
    repas = base.get("repas.json", {})
    noms |= {r["nom"] for r in [*repas.get("choix", []), *repas.get("decoches", [])]}
    for m in base.get("menus.json", {}).get("menus", []):
        noms |= {m["auteur"], *m.get("inscrits", [])}
    for t in base.get("tournois.json", {}).values():
        equipes = t.get("equipes", {})
        ids = {e["id"] for liste in equipes.values() for e in liste}   # un tirage par équipe liste des équipes, pas des noms
        noms |= {*(set(t.get("joueurs", [])) - ids), *t.get("ajustements", {}), *(n for r in t.get("resultats", {}).values() for n in r)}
        noms |= {n for liste in equipes.values() for e in liste for n in e["membres"]}
        noms |= {n for jeu, liste in t.get("duels", {}).items() if not equipes.get(jeu) for m in liste for n in (m["gagnant"], m["perdant"])}
    return noms


def fusionner(ici, recu, origine):
    """La base à écrire ici, d'après celle d'ici et celle reçue de l'autre côté (`origine` : d'où vient le fichier).

    - du site vers la salle : tout est pris, sauf ce que la salle possède, si c'est toujours le même partage ;
    - de la salle vers le site : seulement ce que la salle possède.
    Les arguments ne sont pas modifiés. Lève Refus si les deux bases ne vont pas ensemble."""
    p_ici, p_recu = ici.get(PARTAGE.name) or {}, recu.get(PARTAGE.name) or {}
    meme = bool(p_ici.get("id")) and p_ici["id"] == p_recu.get("id")
    if origine == LOCAL:
        if not p_ici.get("actif"):
            raise Refus("le partage est arrêté : démarre-le (Site et salle), puis recharge ce fichier")
        if not meme and p_recu.get("id") not in p_ici.get("anciens", []):
            raise Refus("ce fichier vient d'un ancien partage avec la salle : il écraserait des données plus récentes")
        inconnus = sorted(noms_cites(recu) - set(ici.get("comptes.json") or {}))
        if inconnus:
            raise Refus(f"ce fichier cite des comptes que le site ne connaît pas : {', '.join(inconnus)}")
        prendre = {d for d, l in proprietaires(p_ici).items() if l == LOCAL}
        partage = p_ici
    elif origine == SITE:
        garde = {d for d, l in proprietaires(p_ici).items() if l == LOCAL} if meme and p_ici.get("actif") and p_recu.get("actif") else set()
        prendre = set(DOMAINES) - garde
        partage = p_recu or {"actif": False}
    else:
        raise Refus("ce fichier ne dit pas d'où il vient")
    resultat = {f: _melanger(f, ici.get(f), recu.get(f), prendre) for f in FICHIERS_DE}
    if partage:
        resultat[PARTAGE.name] = partage
    return copy.deepcopy({f: contenu for f, contenu in resultat.items() if contenu is not None})


def alleger(donnees, origine):
    """Ce qui part dans le fichier. Le site envoie tout ; la salle, seulement ce qu'elle possède : aucun code n'en sort."""
    if origine == SITE:
        return copy.deepcopy({f: c for f, c in donnees.items() if f in FICHIERS})
    partage = donnees.get(PARTAGE.name) or {}
    a_moi = {d for d, l in proprietaires(partage).items() if l == LOCAL}
    resultat = {PARTAGE.name: partage}
    for f, domaine in FICHIERS_DE.items():
        contenu, champs = donnees.get(f), CHAMPS.get(f, {})
        if contenu is None:
            continue
        if not champs:
            if domaine in a_moi:
                resultat[f] = contenu
            continue
        trier = lambda x: {c: v for c, v in x.items() if c == "guide_vu" or champs.get(c, domaine) in a_moi}  # noqa: B023,E731
        resultat[f] = {n: trier(p) for n, p in contenu.items()} if f == "profils.json" else trier(contenu)
    return copy.deepcopy(resultat)


# --- Démarrer et arrêter (Staff > Site et salle), sur le site seulement ---------------------------------

def empreinte(repartition):
    """Une empreinte de ce que la salle possède, tel que le site le connaît."""
    donnees = {f: lire_json(DOSSIER_DONNEES / f, None) for f in FICHIERS_DE}
    donnees = {f: c for f, c in donnees.items() if c is not None}
    contenu = alleger({**donnees, PARTAGE.name: {"proprietaires": repartition}}, LOCAL)
    for p in contenu.get("profils.json", {}).values():
        p.pop("guide_vu", None)
    # Un profil sans rien de la salle ne compte pas : une inscription ne change pas ce que la salle possède.
    contenu["profils.json"] = {n: p for n, p in contenu.get("profils.json", {}).items() if p}
    return hashlib.sha256(json.dumps(contenu, sort_keys=True).encode("utf-8")).hexdigest()


def exiger_site(d):
    d.exiger_staff()
    if lieu.LOCAL:
        raise Refus("le partage se démarre et s'arrête sur le site")


@route("/api/partage/demarrer")
def demarrer(d):
    """Dès maintenant, ce que possède la salle ne se modifie plus sur le site. Un partage arrêté par erreur reprend tel
    quel si rien de tout ça n'a bougé depuis : la base de la salle reste valable."""
    exiger_site(d)
    ancien, repartition = lire(), reglage()
    if ancien.get("actif"):
        raise Refus("le partage est déjà démarré")
    if LOCAL not in repartition.values():
        raise Refus("aucune donnée n'est confiée à la salle (reglages/partage.json)")
    reprise = proprietaires(ancien) == repartition and ancien.get("empreinte") == empreinte(repartition)
    # Arrêté par erreur, puis un tournoi modifié sur le site : la base de la salle se reprend encore, après un avertissement.
    anciens = ancien.get("anciens", []) if reprise else [*ancien.get("anciens", []), *([ancien["id"]] if ancien.get("id") else [])]
    ecrire_json(PARTAGE, {"id": ancien["id"] if reprise else nouvel_id(), "actif": True, "depuis": maintenant(), "par": d.nom,
                          "proprietaires": repartition, "anciens": anciens})
    staff.noter(d, "partage-demarre")
    return {"partage_repris": reprise}


@route("/api/partage/arreter")
def arreter(d):
    """Le site reprend tous ses droits. Ce qui a été saisi en salle depuis la dernière copie n'y est pas."""
    exiger_site(d)
    partage = lire()
    if not partage.get("actif"):
        raise Refus("le partage n'est pas démarré")
    partage.update(actif=False, arrete=maintenant(), empreinte=empreinte(proprietaires(partage)))
    ecrire_json(PARTAGE, partage)
    staff.noter(d, "partage-arrete")


@partie_etat
def vue(nom, config, est_staff):
    partage = lire()
    resultat = {"actif": bool(partage.get("actif")), "local": lieu.LOCAL, "ici": {d: modifiable(d) for d in DOMAINES}}
    if est_staff:
        repartition = proprietaires(partage) if resultat["actif"] else reglage()
        resultat.update(depuis=partage.get("depuis", ""), par=partage.get("par", ""),
                        domaines=[{"id": d, "nom": n, "lieu": repartition[d]} for d, n in DOMAINES.items()],
                        # Un code provisoire se change sur le site : ces ploucs resteraient à la porte dans la salle.
                        codes_a_changer=sorted(n for n, c in cd.lire_comptes(config).items()
                                               if not c["desactive"] and (c["code_provisoire"] or not c["code"])))
    return {"partage": resultat}
