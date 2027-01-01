"""Staff > Site et salle : exporter la base dans un fichier, et charger celle de l'autre serveur.

Le site en ligne et le serveur de la salle (lieu.py) ne se parlent jamais : un staff exporte d'un côté, transporte le
fichier, et le charge de l'autre. Du site vers la salle, les téléphones le font aussi tout seuls (relais.py). Ce que chacun possède, et le mélange des deux, c'est repartition.py ; ici, le fichier,
ses contrôles, la sauvegarde, l'écriture et le retour en arrière.

Le fichier est un zip :
    manifeste.json      {"type", "format", "id", "origine": "site" | "local", "provenance" (en clair), "installation",
                         "pour": installation dont venaient les données de la salle, ou "", "numero", "exporte_le", "par",
                         "fichiers": {nom dans le zip: {"octets", "sha256"}},
                         "cle": du site seulement, la clé qui protège ce que portent les téléphones (relais.py)}
    donnees/<nom>.json  les fichiers de repartition.FICHIERS
    medias/<nom>        les photos que ces données citent, du site vers la salle seulement (la salle n'en reçoit aucune)
Il contient les fiches de chacun et les empreintes des codes. Un code n'a que 4 chiffres : son empreinte se retrouve en
essayant les 10 000. Le fichier se garde donc comme un secret. N'y vont jamais : les connexions (acces.json), les
abonnements aux notifications, les clés (JAMAIS).

« installation » est tirée au hasard sur chaque serveur : le site ne reprend que ce qui est parti de lui, et un essai fait
avec le site de test n'entre pas en production. « numero » compte les exports d'un serveur : l'horloge de la salle, sans
internet, peut se tromper, donc « plus ancien » se juge au numéro, pas à la date.

Un chargement passe en entier ou ne change rien : tout est contrôlé avant, une sauvegarde est faite, puis l'état de chaque
compte est recalculé ; à la moindre erreur, la sauvegarde revient. Le serveur coupé en pleine écriture laisse
data/echange/en-cours.json, et la sauvegarde revient au démarrage suivant (reparer).

- data/echange.json : {"installation", "racine", "numero", "cle" (sur le site)}. Une copie de data/ dans un autre dossier (le site de test) se
  voit à « racine » : elle prend une nouvelle installation.
- data/import.json : le dernier chargement, {"id", "installation", "numero", "origine", "provenance", "exporte_le",
  "charge_le", "par"}. Lu aussi par lieu.py, pour la date affichée à la salle.
- data/relais.json : ce que ce serveur sait du transport par les téléphones (relais.py). Il ne voyage pas.
- data/echange/ : l'export préparé et le fichier reçu (effacés après une heure), et sauvegardes/, les dernières.

Le fichier voyage par morceaux, dans les deux sens : ni l'hébergeur ni la mémoire du serveur ne limitent alors sa taille.
"""
import base64
import copy
import hashlib
import json
import os
import re
import secrets
import shutil
import sys
import time
import traceback
import zipfile
import zlib
from datetime import datetime

import acces
import comptes_donnees as cd
import lieu
import medias
import notifications
import repartition
from environnement import environnement
from etat import etat
from extensions import au_chargement, partie_etat, route_get
from requetes import Refus, interdit
from routes import route
from staff import noter
from stockage import DOSSIER_DONNEES, RACINE, ecrire_json, lire_config, lire_json, maintenant, verrou

TYPE = "groutte-base"
FORMAT = 1                      # à augmenter quand les données ne se lisent plus avec l'ancien code : l'autre serveur refuse
SUIVI = DOSSIER_DONNEES / "echange.json"
IMPORT = lieu.IMPORT
RELAIS = DOSSIER_DONNEES / "relais.json"
DOSSIER = DOSSIER_DONNEES / "echange"
SAUVEGARDES = DOSSIER / "sauvegardes"
EN_COURS = DOSSIER / "en-cours.json"
JAMAIS = {"acces.json", "abonnements.json", "vapid.json", "secrets.json", "echange.json", "import.json", "relais.json"}
MORCEAU = 4_000_000             # octets par morceau, dans les deux sens
TAILLE_MAX = 1_000_000_000      # le fichier entier
JSON_MAX = 50_000_000           # un fichier de données
SAUVEGARDES_MAX = 10
SAUVEGARDES_AUTO_MAX = 3        # celles des chargements par les téléphones, à part : elles ne chassent pas les autres
DUREE_TEMPORAIRE = 3600
IDENT = re.compile(r"[0-9a-f]{16}")
NOM_SAUVEGARDE = re.compile(r"\d{6}")   # un numéro, pas une date : l'horloge de la salle peut reculer
CITATION = re.compile(r"(?<![0-9a-f])[0-9a-f]{16}\.[a-z0-9]{1,8}")
LIBELLES = {
    "comptes.json": "Comptes", "profils.json": "Fiches des ploucs", "forum.json": "Forum", "presences.json": "Présences",
    "lits.json": "Lits", "repas.json": "Repas pris", "menus.json": "Menus", "gite-salle.json": "Gîte et salle",
    "creances.json": "Paiements du gîte et de la salle", "depenses.json": "Dépenses", "categories.json": "Catégories",
    "reglages-compta.json": "Réglages compta", "remboursements.json": "Remboursements",
    "dettes-manuelles.json": "Dettes manuelles", "tournois.json": "Tournois", "annonces.json": "Annonces",
    "djset.json": "DJ set",
    "partage.json": "Partage entre le site et la salle",
}


# --- Ce serveur ---------------------------------------------------------------------------------------

def origine_ici():
    return "local" if lieu.LOCAL else "site"


def provenance(environ):
    if lieu.LOCAL:
        return "la salle"
    env = environnement(environ)
    return {None: "le site", "test": "le site de test"}.get(env and env["id"], "un serveur d'essai")


def _suivi():
    """Sous le verrou : l'identité de ce serveur, créée au premier besoin."""
    suivi = lire_json(SUIVI, {})
    if not suivi.get("installation") or suivi.get("racine") != str(RACINE):
        suivi = {"installation": secrets.token_hex(8), "racine": str(RACINE), "numero": 0}
        ecrire_json(SUIVI, suivi)
    if not lieu.LOCAL and not suivi.get("cle"):
        suivi["cle"] = secrets.token_hex(32)
        ecrire_json(SUIVI, suivi)
    return suivi


def _numero_suivant():
    """Sous le verrou : (ce serveur, avec son nouveau numéro d'export)."""
    suivi = _suivi()
    suivi["numero"] += 1
    ecrire_json(SUIVI, suivi)
    return suivi


def dernier_chargement():
    """Le dernier chargement réussi sur ce serveur (data/import.json), ou None."""
    try:
        dernier = lire_json(IMPORT, None)
    except ValueError:
        return None
    return dernier if isinstance(dernier, dict) and dernier.get("installation") else None


def _donnees_ici():
    return {nom: lire_json(DOSSIER_DONNEES / nom, None) for nom in _fichiers() if (DOSSIER_DONNEES / nom).is_file()}


def _fichiers():
    return [nom for nom in repartition.FICHIERS if nom not in JAMAIS]


def _nettoyer():
    """Les fichiers de passage de plus d'une heure : un export pris, un envoi abandonné."""
    limite = time.time() - DUREE_TEMPORAIRE
    for fichier in [*DOSSIER.glob("export-*"), *DOSSIER.glob("recu-*"), *medias.MEDIAS.glob("*.morceau")]:
        if fichier.stat().st_mtime < limite:
            medias.supprimer_fichier(fichier)


def _identifiant(corps, cle):
    ident = corps.get(cle)
    if not isinstance(ident, str) or not IDENT.fullmatch(ident):
        raise Refus("fichier inconnu : recommence")
    return ident


# --- Exporter -----------------------------------------------------------------------------------------

def _medias_cites(donnees):
    """Les photos citées par les données, avec leurs aperçus. Un média que rien ne cite plus ne voyage pas."""
    cites = set(CITATION.findall(json.dumps(donnees)))
    fichiers = set()
    for nom in cites:
        fichiers.update(f for f in (medias.MEDIAS / nom, *medias.MEDIAS.glob(nom.split(".")[0] + "-a.*")) if f.is_file())
    return sorted(fichiers)


def _ecrire_zip(chemin, manifeste, donnees, photos):
    with zipfile.ZipFile(chemin, "w", zipfile.ZIP_DEFLATED) as archive:
        def ajouter(nom, octets, methode):
            archive.writestr(nom, octets, methode)
            manifeste["fichiers"][nom] = {"octets": len(octets), "sha256": hashlib.sha256(octets).hexdigest()}

        for nom, contenu in donnees.items():
            ajouter("donnees/" + nom, json.dumps(contenu, ensure_ascii=False).encode("utf-8"), zipfile.ZIP_DEFLATED)
        for photo in photos:
            try:
                octets = photo.read_bytes()
            except FileNotFoundError:   # supprimée depuis la lecture des données
                continue
            ajouter("medias/" + photo.name, octets, zipfile.ZIP_STORED)
        archive.writestr("manifeste.json", json.dumps(manifeste, ensure_ascii=False))


def _manifeste(suivi, ident, d_ou, exporte_le, par, pour=""):
    return {"type": TYPE, "format": FORMAT, "id": ident, "origine": origine_ici(), "provenance": d_ou, "installation": suivi["installation"],
            "pour": pour, "numero": suivi["numero"], "exporte_le": exporte_le, "par": par, "fichiers": {}}


@route("/api/echange/preparer", sans_verrou=True)
def preparer(d):
    """Prépare le fichier et renvoie de quoi le télécharger. Les données sont lues d'un coup, sous le verrou ; les photos,
    qui ne changent jamais, après."""
    d.exiger_staff()
    ident = secrets.token_hex(8)
    DOSSIER.mkdir(parents=True, exist_ok=True)
    with verrou():
        _reparer()
        _nettoyer()
        suivi = _numero_suivant()
        donnees = _donnees_ici()
        dernier = dernier_chargement()
        noter(d, "echange-export")
    if "comptes.json" not in donnees:
        raise Refus("il n'y a encore rien à exporter")
    donnees = repartition.alleger(donnees, origine_ici())
    exporte_le = maintenant()
    manifeste = _manifeste(suivi, ident, provenance(d.environ), exporte_le, d.nom, dernier["installation"] if lieu.LOCAL and dernier else "")
    if not lieu.LOCAL:
        manifeste["cle"] = suivi["cle"]
    chemin = DOSSIER / f"export-{ident}.zip"
    try:
        _ecrire_zip(chemin, manifeste, donnees, [] if lieu.LOCAL else _medias_cites(donnees))
    except OSError:
        medias.supprimer_fichier(chemin)
        raise Refus("plus assez de place sur le serveur pour préparer le fichier")
    octets = chemin.stat().st_size
    if octets > TAILLE_MAX:
        medias.supprimer_fichier(chemin)
        raise Refus(f"la base est trop grosse ({octets // 1_000_000} Mo)")
    nom = f"groutte-{'salle' if lieu.LOCAL else 'site'}-{exporte_le[:16].replace(':', 'h').replace('T', '-')}.zip"
    return {"echange_export": {"id": ident, "nom": nom, "octets": octets, "morceaux": -(-octets // MORCEAU)}}


@route_get("/api/echange/partie")
def partie(nom, parametre):
    """Un morceau de l'export préparé, en base64 : la route demande le jeton d'un staff, sans rien mettre dans l'adresse."""
    if not cd.est_staff(lire_config(), nom):
        raise interdit("réservé au staff")
    chemin = DOSSIER / f"export-{_identifiant({'id': parametre('id')}, 'id')}.zip"
    rang = parametre("rang")
    if not chemin.is_file() or not re.fullmatch(r"\d{1,4}", rang):
        raise Refus("cet export n'est plus là : recommence")
    with open(chemin, "rb") as fichier:
        fichier.seek(int(rang) * MORCEAU)
        return {"octets": base64.b64encode(fichier.read(MORCEAU)).decode("ascii")}


# --- Recevoir et contrôler ----------------------------------------------------------------------------

def _recu(ident):
    return DOSSIER / f"recu-{ident}.zip"


@route("/api/echange/morceau")
def morceau(d):
    """Ajoute au fichier reçu un morceau que /api/televerser vient de ranger dans les médias. `position` : les octets déjà
    envoyés, pour ne jamais coller deux fois le même morceau ni en sauter un. `transfert` désigne le fichier
    reçu : pas `envoi`, que le socle garde pour les actions renvoyées par un téléphone (envois.py)."""
    nom, position = d.corps.get("fichier"), d.corps.get("position")
    # L'extension empêche de désigner une vraie photo, que cette action ferait disparaître.
    fichier = medias.chemin(nom) if isinstance(nom, str) and nom.endswith(".morceau") else None
    try:
        d.exiger_staff()
        chemin = _recu(_identifiant(d.corps, "transfert"))
        if not fichier or type(position) is not int:
            raise Refus("morceau introuvable : recommence")
        DOSSIER.mkdir(parents=True, exist_ok=True)
        if position == 0:
            _nettoyer()
            medias.supprimer_fichier(chemin)
        deja = chemin.stat().st_size if chemin.is_file() else 0
        if deja != position:
            raise Refus("l'envoi s'est interrompu : recommence")
        if deja + fichier.stat().st_size > TAILLE_MAX:
            raise Refus(f"fichier trop gros ({TAILLE_MAX // 1_000_000} Mo max)")
        with open(chemin, "ab") as recu, open(fichier, "rb") as source:
            shutil.copyfileobj(source, recu)
    finally:
        if fichier:
            medias.supprimer_fichier(fichier)


ABIME = "ce fichier est abîmé, ou n'est pas une base de la Groutte"


def _lire_manifeste(archive):
    if archive.getinfo("manifeste.json").file_size > JSON_MAX:
        raise Refus(ABIME)
    m = json.loads(archive.read("manifeste.json"))
    if not isinstance(m, dict) or m.get("type") != TYPE:
        raise Refus(ABIME)
    if m.get("format") != FORMAT:
        raise Refus("ce fichier vient d'une autre version de l'appli : mets les deux serveurs à la même version")
    textes = ("id", "origine", "provenance", "installation", "pour", "exporte_le", "par")
    if any(not isinstance(m.get(cle), str) for cle in textes) or type(m.get("numero")) is not int:
        raise Refus(ABIME)
    datetime.fromisoformat(m["exporte_le"])
    if m["origine"] not in ("site", "local") or not m["installation"] or not isinstance(m.get("fichiers"), dict):
        raise Refus(ABIME)
    return m


def _nom_permis(nom):
    dossier, _, reste = nom.partition("/")
    if dossier == "donnees":
        return reste in _fichiers()
    return dossier == "medias" and bool(medias.NOM_MEDIA.fullmatch(reste)) and not reste.endswith(".morceau")


def _lire_archive(archive):
    """(manifeste, données) : chaque fichier est là, permis, entier, et rien d'autre n'est dans le zip."""
    m = _lire_manifeste(archive)
    infos = archive.infolist()
    noms = [i.filename for i in infos]
    if len(set(noms)) != len(noms) or set(noms) != {*m["fichiers"], "manifeste.json"}:
        raise Refus(ABIME)
    if sum(i.file_size for i in infos) > TAILLE_MAX:
        raise Refus(ABIME)
    donnees = {}
    for info in infos:
        nom = info.filename
        if nom == "manifeste.json":
            continue
        if not _nom_permis(nom):
            raise Refus(f"ce fichier contient des données inconnues ({nom[:60]}) : mets les deux serveurs à la même version")
        json_ = nom.startswith("donnees/")
        if json_ and info.file_size > JSON_MAX:
            raise Refus(ABIME)
        empreinte, morceaux = hashlib.sha256(), []
        with archive.open(info) as source:
            while bloc := source.read(1 << 20):
                empreinte.update(bloc)
                if json_:
                    morceaux.append(bloc)
        if m["fichiers"][nom] != {"octets": info.file_size, "sha256": empreinte.hexdigest()}:
            raise Refus(ABIME)
        if json_:
            contenu = json.loads(b"".join(morceaux))
            if not isinstance(contenu, (dict, list)):
                raise Refus(ABIME)
            donnees[nom.removeprefix("donnees/")] = contenu
    return m, donnees


def _verifier_sens(m):
    """Le bon sens et le bon serveur."""
    if m["origine"] == origine_ici():
        raise Refus("ce fichier vient de la salle, où tu es déjà : ici, on charge celui du site" if lieu.LOCAL
                    else "ce fichier vient d'un site en ligne : ici, on charge celui de la salle")
    if not lieu.LOCAL and m["pour"] != lire_json(SUIVI, {}).get("installation"):
        raise Refus("les données de cette salle ne sont pas parties de ce site (un essai ?) : elles ne peuvent pas y entrer")


def _ouvrir(ident):
    """(manifeste, données) d'un fichier reçu, contrôlé en entier."""
    chemin = _recu(ident)
    if not chemin.is_file():
        raise Refus("ce fichier n'est plus sur le serveur : recommence")
    return ouvrir_zip(chemin)


def ouvrir_zip(source):
    """(manifeste, données) d'un zip (son chemin, ou un fichier en mémoire), contrôlé en entier."""
    try:
        with zipfile.ZipFile(source) as archive:
            m, donnees = _lire_archive(archive)
    except Refus:
        raise
    except (zipfile.BadZipFile, zlib.error, KeyError, ValueError, TypeError, EOFError, OSError, NotImplementedError,
            RuntimeError, RecursionError):
        raise Refus(ABIME)
    _verifier_sens(m)
    return m, donnees


def _calculer(m, recu, avant, remplacer):
    """(les données après le chargement, tout est-il remplacé ?). À la salle, le premier chargement, ou un fichier d'un
    autre site que le précédent, remplace tout : rien de ce qui est là ne vient de ce site."""
    dernier = dernier_chargement()
    neuf = lieu.LOCAL and (not dernier or dernier["installation"] != m["installation"])
    if neuf or (lieu.LOCAL and remplacer):
        if "comptes.json" not in recu:
            raise Refus(ABIME)
        return recu, True
    try:
        apres = repartition.fusionner(copy.deepcopy(avant), copy.deepcopy(recu), m["origine"])
    except (KeyError, TypeError, AttributeError, ValueError):   # des données bien formées, mais pas celles qu'on attend
        raise Refus(ABIME)
    return {**avant, **{nom: contenu for nom, contenu in apres.items() if nom in _fichiers()}}, False


def _avertissements(m, avant, recu, complet):
    ancien, nouveau = (base.get(repartition.PARTAGE.name) or {} for base in (avant, recu))
    if lieu.LOCAL and not complet and ancien.get("actif") and not (nouveau.get("actif") and nouveau.get("id") == ancien.get("id")):
        return ["Le partage a été arrêté ou redémarré sur le site : ce qui a été saisi à la salle sera remplacé. "
                "Charge d'abord la base de la salle sur le site si tu veux le garder."]
    dernier = dernier_chargement()
    if not dernier or dernier["installation"] != m["installation"]:
        return []
    if m["id"] == dernier["id"]:
        return ["Ce fichier a déjà été chargé."]
    if m["numero"] <= dernier["numero"]:
        return ["Ce fichier est plus ancien que le dernier chargé : tu reviendrais en arrière."]
    return []


def _avertissements_a_la_main(m, avant, recu, complet):
    """Ceux de _avertissements, et ce qu'un staff doit lire dans la fenêtre avant de charger. Un téléphone n'en a pas besoin :
    relais.py refuse un autre site, et un paquet d'avant le partage sera remplacé par le suivant."""
    avertissements, dernier = _avertissements(m, avant, recu, complet), dernier_chargement()
    ici, dans_fichier = (base.get(repartition.PARTAGE.name) or {} for base in (avant, recu))
    autre = bool(dernier) and dernier["installation"] != m["installation"]
    if lieu.LOCAL and autre and ici.get("actif"):
        avertissements.append(f"Ce fichier vient d'un autre site ({m['provenance']}) que la base d'ici ({dernier['provenance']}) : "
                              "tout ce qui a été saisi à la salle sera effacé.")
    if lieu.LOCAL and not dans_fichier.get("actif"):
        avertissements.append("Le partage n'était pas démarré quand ce fichier a été exporté : on ne pourra rien saisir à la salle. "
                              "Sur le site, démarre le partage, puis refais un export.")
    if not lieu.LOCAL and autre:
        avertissements.append("Cette base vient d'un autre serveur de la salle que la dernière chargée : ses tournois remplaceront ceux d'ici.")
    if not lieu.LOCAL and dans_fichier.get("id") != ici.get("id"):
        avertissements.append("Le partage a été arrêté puis redémarré depuis : ce qui a changé dans les tournois sur le site entre les deux sera remplacé.")
    return avertissements


def _elements(contenu):
    """{clé: contenu} des éléments d'un fichier (une dépense, un compte, un post), pour compter ce qui change."""
    def cle(prefixe, x):
        if isinstance(x, dict) and isinstance(x.get("id"), str):
            return prefixe + x["id"]
        return prefixe + json.dumps(x, sort_keys=True)

    if isinstance(contenu, list):
        return {cle("", x): x for x in contenu}
    elements = {}
    for nom, valeur in (contenu or {}).items():
        if isinstance(valeur, list):
            elements.update({cle(nom + "/", x): x for x in valeur})
        else:
            elements[nom] = valeur
    return elements


def _changements(avant, apres):
    lignes = []
    for nom in _fichiers():
        a, b = _elements(avant.get(nom)), _elements(apres.get(nom))
        ligne = {"quoi": LIBELLES.get(nom, nom.removesuffix(".json")), "ajoutes": len(b.keys() - a.keys()),
                 "modifies": sum(a[c] != b[c] for c in a.keys() & b.keys()), "retires": len(a.keys() - b.keys())}
        if ligne["ajoutes"] or ligne["modifies"] or ligne["retires"]:
            lignes.append(ligne)
    return lignes


@route("/api/echange/controler", sans_verrou=True)
def controler(d):
    """Contrôle le fichier reçu et dit ce qui changerait, sans rien changer. `remplacer` : la salle repart du fichier."""
    d.exiger_staff()
    ident = _identifiant(d.corps, "transfert")
    try:
        m, recu = _ouvrir(ident)
        with verrou():
            _reparer()
            avant = _donnees_ici()
        apres, complet = _calculer(m, recu, avant, d.corps.get("remplacer") is True)
    except Refus:
        medias.supprimer_fichier(_recu(ident))
        raise
    photos = [n for n in m["fichiers"] if n.startswith("medias/") and not (medias.MEDIAS / n[len("medias/"):]).is_file()]
    return {"echange_controle": {
        "transfert": ident, "provenance": m["provenance"], "exporte_le": m["exporte_le"], "par": m["par"],
        "complet": complet, "changements": _changements(avant, apres), "photos": len([p for p in photos if "-a." not in p]),
        "avertissements": _avertissements_a_la_main(m, avant, recu, complet)}}


# --- Sauvegarder, écrire, revenir en arrière ------------------------------------------------------------

def _graver(*chemins):
    """Attend que ces fichiers et leur dossier soient vraiment sur le disque : la Raspberry peut être débranchée."""
    for chemin in {*chemins, *(c.parent for c in chemins)}:
        descripteur = os.open(chemin, os.O_RDONLY)
        try:
            os.fsync(descripteur)
        finally:
            os.close(descripteur)


def _sauvegarder(par, motif, auto=False):
    """Copie les données qu'un chargement peut changer. Renvoie le nom de la sauvegarde. Les photos n'y sont pas : un
    chargement en ajoute, sans jamais en changer ni en supprimer."""
    nom = f"{int((_liste_sauvegardes() or [0])[0]) + 1:06d}"
    dossier = SAUVEGARDES / ("." + nom)
    shutil.rmtree(dossier, ignore_errors=True)   # commencée puis coupée
    dossier.mkdir(parents=True)
    presents, absents = [], []
    for fichier in [*_fichiers(), IMPORT.name]:
        source = DOSSIER_DONNEES / fichier
        if source.is_file():
            shutil.copyfile(source, dossier / fichier)
            presents.append(fichier)
        else:
            absents.append(fichier)
    ecrire_json(dossier / "sauvegarde.json", {"quand": maintenant(), "par": par, "motif": motif, "auto": auto,
                                              "fichiers": presents, "absents": absents})
    _graver(*(dossier / f for f in (*presents, "sauvegarde.json")))
    dossier.rename(SAUVEGARDES / nom)   # sous son vrai nom seulement une fois entière
    _graver(SAUVEGARDES / nom)
    return nom


def _restaurer(nom):
    dossier = SAUVEGARDES / nom
    contenu = lire_json(dossier / "sauvegarde.json", {})
    for fichier in contenu["fichiers"]:
        temporaire = (DOSSIER_DONNEES / fichier).with_suffix(".tmp")
        shutil.copyfile(dossier / fichier, temporaire)
        _graver(temporaire)
        os.replace(temporaire, DOSSIER_DONNEES / fichier)
    for fichier in contenu["absents"]:
        medias.supprimer_fichier(DOSSIER_DONNEES / fichier)
    _graver(DOSSIER_DONNEES)


def _reparer():
    """Sous le verrou : un chargement coupé en pleine écriture (le verrou est libre, mais il se dit en cours) est annulé."""
    en_cours = lire_json(EN_COURS, None)
    if en_cours:
        _restaurer(en_cours["sauvegarde"])
        medias.supprimer_fichier(EN_COURS)
        print(f"chargement interrompu : retour à la sauvegarde {en_cours['sauvegarde']}", file=sys.stderr)


@au_chargement
def reparer(config=None):
    if EN_COURS.is_file():
        with verrou():
            _reparer()


def _verifier_staff(config, par, auto):
    if auto:   # personne ne charge : il suffit que quelqu'un puisse encore ouvrir cette page
        if not any(cd.est_staff(config, nom) for nom in cd.noms_actifs(config)):
            raise Refus("ces données n'ont aucun compte staff. Rien n'a changé")
    elif not cd.est_staff(config, par):
        raise Refus("ton compte n'est pas staff dans ces données : connecte-toi avec un compte qui l'est. Rien n'a changé")


def _appliquer(config, par, motif, ecrire, auto=False):
    """Sous le verrou : sauvegarde, écrit, puis recalcule l'état de chaque compte. Tout passe, ou rien n'a changé.
    `auto` : apporté par un téléphone, sans que personne l'ait demandé."""
    try:
        sauvegarde = _sauvegarder(par, motif, auto)
        ecrire_json(EN_COURS, {"sauvegarde": sauvegarde})
        _graver(EN_COURS)
    except OSError:
        raise Refus("la sauvegarde d'avant chargement n'a pas pu se faire (plus de place ?) : rien n'a changé")
    try:
        ecrire()
        _verifier_staff(config, par, auto)
        for nom in cd.noms_actifs(config):
            etat(nom)
        _graver(*(f for f in (DOSSIER_DONNEES / n for n in (*_fichiers(), IMPORT.name)) if f.is_file()))
    except BaseException as erreur:
        _restaurer(sauvegarde)
        medias.supprimer_fichier(EN_COURS)
        shutil.rmtree(SAUVEGARDES / sauvegarde, ignore_errors=True)
        if isinstance(erreur, Refus) or not isinstance(erreur, Exception):
            raise
        traceback.print_exc(file=sys.stderr)
        raise Refus("ces données font planter l'appli : tout a été remis comme avant")
    medias.supprimer_fichier(EN_COURS)
    meme_sorte = [s for s in _liste_sauvegardes() if bool(lire_json(SAUVEGARDES / s / "sauvegarde.json", {}).get("auto")) == auto]
    for ancienne in meme_sorte[SAUVEGARDES_AUTO_MAX if auto else SAUVEGARDES_MAX:]:
        shutil.rmtree(SAUVEGARDES / ancienne, ignore_errors=True)


def ecrire_base(config, par, m, apres, auto=False):
    """Sous le verrou : met en place la base calculée, et note d'où elle vient."""
    def ecrire():
        for nom in _fichiers():
            if nom in apres:
                ecrire_json(DOSSIER_DONNEES / nom, apres[nom])
            else:
                medias.supprimer_fichier(DOSSIER_DONNEES / nom)
        ecrire_json(IMPORT, {**{cle: m[cle] for cle in ("id", "installation", "numero", "origine", "provenance", "exporte_le")},
                             "charge_le": maintenant(), "par": par})

    _appliquer(config, par, f"avant le chargement de la base ({m['provenance']})", ecrire, auto)


def _regler_relais(**valeurs):
    ecrire_json(RELAIS, {**lire_json(RELAIS, {}), **valeurs})


def _extraire_photos(ident, m):
    """Ajoute les photos qui manquent. Avant l'écriture des données, qui les citent ; de trop, elles ne gênent pas."""
    medias.MEDIAS.mkdir(parents=True, exist_ok=True)
    try:
        with zipfile.ZipFile(_recu(ident)) as archive:
            for nom in m["fichiers"]:
                cible = medias.MEDIAS / nom.removeprefix("medias/")
                if not nom.startswith("medias/") or cible.is_file():
                    continue
                temporaire = medias.MEDIAS / f".{secrets.token_hex(8)}.part"
                try:
                    with archive.open(nom) as source, open(temporaire, "wb") as copie:
                        shutil.copyfileobj(source, copie)
                    _graver(temporaire)
                    temporaire.rename(cible)
                finally:
                    medias.supprimer_fichier(temporaire)
    except OSError:
        raise Refus("les photos n'ont pas pu être copiées (plus de place ?) : les données n'ont pas changé")


def _deconnecter(config, sauf=None):
    """Oublie les appareils des comptes disparus ou désactivés ; avec `sauf` (un jeton), tous les autres appareils."""
    actifs = cd.noms_actifs(config)
    donnees = lire_json(acces.ACCES, {})
    donnees["jetons"] = {j: n for j, n in donnees.get("jetons", {}).items() if n in actifs and sauf in (None, j)}
    donnees["vus"] = {j: v for j, v in donnees.get("vus", {}).items() if j in donnees["jetons"]}
    ecrire_json(acces.ACCES, donnees)


@route("/api/echange/charger", sans_verrou=True)
def charger(d):
    """Charge le fichier contrôlé. `confirme` : la personne a vu les avertissements."""
    d.exiger_staff()
    ident = _identifiant(d.corps, "transfert")
    remplacer = d.corps.get("remplacer") is True
    m, recu = _ouvrir(ident)
    _extraire_photos(ident, m)
    notifications.cle_publique()   # l'état la crée au besoin, sous le verrou : ce serait trop tard, on l'aura déjà pris
    with verrou():
        _reparer()
        dernier, avant = dernier_chargement(), _donnees_ici()
        apres, complet = _calculer(m, recu, avant, remplacer)
        avertissements = _avertissements(m, avant, recu, complet)
        if avertissements and d.corps.get("confirme") is not True:
            raise Refus("confirme d'abord : " + avertissements[0])
        ecrire_base(d.config, d.nom, m, apres)
        if lieu.LOCAL:
            # Une base plus ancienne, chargée exprès : le prochain téléphone la remplacerait. Une plus récente lève cette coupure.
            recul = bool(dernier) and dernier["installation"] == m["installation"] and m["numero"] < dernier["numero"]
            coupe = lire_json(RELAIS, {}).get("coupe", False)
            _regler_relais(cle=m.get("cle", ""), installation=m["installation"], photos={}, echec=None,
                           coupe=coupe or "retour" if recul else coupe is True)
        # Avant le premier chargement, les comptes de départ ont un code connu de tous : leurs connexions ne valent rien.
        neuf = complet and (not dernier or dernier["installation"] != m["installation"])
        _deconnecter(d.config, d.jeton if neuf else None)
        noter(d, "echange-charge", detail=f"{m['provenance']}, export du {m['exporte_le'][:16].replace('T', ' ')}")
    medias.supprimer_fichier(_recu(ident))


@route("/api/echange/revenir", sans_verrou=True)
def revenir(d):
    """Remet les données d'une sauvegarde. Ce qui est là est sauvegardé avant : on peut donc revenir de ce retour."""
    d.exiger_staff()
    nom = d.corps.get("sauvegarde")
    notifications.cle_publique()
    with verrou():
        _reparer()
        if nom not in _liste_sauvegardes():
            raise Refus("cette sauvegarde n'existe plus")
        quand = lire_json(SAUVEGARDES / nom / "sauvegarde.json", {})["quand"]
        _appliquer(d.config, d.nom, "avant un retour en arrière", lambda: _restaurer(nom))
        if lieu.LOCAL:
            _regler_relais(coupe=lire_json(RELAIS, {}).get("coupe") or "retour")   # sinon, le prochain téléphone le déferait
        _deconnecter(d.config)
        noter(d, "echange-retour", detail=quand[:16].replace("T", " "))


# --- Ce que voit le staff -------------------------------------------------------------------------------

def _liste_sauvegardes():
    """Les noms des sauvegardes, la plus récente d'abord."""
    if not SAUVEGARDES.is_dir():
        return []
    return sorted((f.name for f in SAUVEGARDES.iterdir() if NOM_SAUVEGARDE.fullmatch(f.name)), reverse=True)


@partie_etat
def vue(nom, config, est_staff):
    if not est_staff:
        return {}
    sauvegardes = []
    for ident in _liste_sauvegardes():
        s = lire_json(SAUVEGARDES / ident / "sauvegarde.json", {})
        sauvegardes.append({"id": ident, "quand": s.get("quand", ""), "par": s.get("par", ""), "motif": s.get("motif", "")})
    dernier = dernier_chargement()
    return {"echange": {
        "local": lieu.LOCAL, "morceau": MORCEAU, "sauvegardes": sauvegardes,
        "dernier": dernier and {cle: dernier.get(cle, "") for cle in ("provenance", "exporte_le", "charge_le", "par")}}}


@cd.renommage
def renommer_import(ancien, nouveau):
    cd.renommer_fichier(IMPORT, ancien, nouveau, ("par",))


reparer()   # le serveur redémarre après une coupure : avant de servir la première page
