"""Les deux dropbox : celle de tout le monde (photos et vidéos du séjour) et celle du staff (tout fichier, rangé en dossiers).

Un fichier peut peser des dizaines de Go. Il arrive donc par morceaux, chacun ajouté à la suite du précédent : un envoi coupé
reprend où il en était, même des jours après, en choisissant de nouveau le même fichier. Il repart par passages (flux.py du
socle) : on avance dans une vidéo sans la télécharger.

- depot/<id><extension>      les fichiers, à CÔTÉ de data/ : une sauvegarde de data/ ne recopie pas des dizaines de Go ;
  depot/<id>.apercu          l'image légère faite par l'appareil qui envoie (une photo réduite, une image de la vidéo) ;
  depot/envois/<id>.part     un envoi en cours, et <id>.json : {"recu", "crc", ...}, ce qui en est vraiment rangé ;
  depot/lots/<cle>.json      une archive demandée par « Tout télécharger » : sa liste, jamais ses octets.
- data/depot.json : {"version", "dossiers": [{"id", "nom", "parent"}], "fichiers": [{"id", "cle", "nom", "extension", "octets",
  "crc", "par", "quand", "date" (celle du fichier, en millisecondes), "espace": "tous" | "staff", "dossier", "signature",
  "apercu": bool}]}. « version » change à chaque écriture : la page relit la liste seulement quand elle bouge.

Qui peut lire : une balise <video> ou <img> n'envoie pas le jeton. L'adresse d'un fichier contient donc une clé tirée au hasard,
comme les images du forum (medias.py), et cette clé n'est donnée qu'à ceux qui ont le droit de le voir. Pour montrer à tous un
fichier du staff (le DJ set, un match), une page met fichier(id) dans l'état de tous : lui seul devient lisible.

Un module qui se sert d'un fichier empêche de l'effacer :

    @depot.utilisation
    def utilise(ident):
        return "le DJ set" if ident in ... else ""
"""
import errno
import fcntl
import hashlib
import json
import os
import re
import secrets
import struct
import time
import zlib
from datetime import datetime
from pathlib import Path

import comptes_donnees as cd
from extensions import partie_etat, route_flux, route_get, route_octets
from flux import Flux
from medias import extension_image
from requetes import Refus, interdit, texte
from routes import route
from staff import noter
from stockage import DOSSIER_DONNEES, RACINE, ecrire_json, lire_json, lire_config, maintenant, nouvel_id, verrou

LISTE = DOSSIER_DONNEES / "depot.json"
DEPOT = RACINE / "depot"
ENVOIS = DEPOT / "envois"
LOTS = DEPOT / "lots"
MORCEAU = 4_000_000                 # octets par morceau : la taille déjà éprouvée chez l'hébergeur (echange.py)
TAILLE_MAX = 200_000_000_000        # un garde-fou contre une requête absurde, pas une limite pour les gens
APERCU_MAX = 1_000_000
LOT_MAX = 2_000_000_000             # une archive : au-delà, un téléphone peine, et un téléchargement coupé coûte cher
DUREE_ENVOI = 30 * 86400            # un envoi abandonné
DUREE_LOT = 7 * 86400
IDENT = re.compile(r"[0-9a-f]{8}")
CLE = re.compile(r"[0-9a-f]{32}")

# Ce qui s'ouvre dans la page. Tout le reste se télécharge : une page HTML ou un SVG envoyé ne s'exécute jamais ici.
# Un .mov est servi comme un .mp4 : c'est presque le même format, et Chrome refuse le nom de l'autre.
TYPES = {
    "image": {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp", "gif": "image/gif",
              "heic": "image/heic", "heif": "image/heif", "avif": "image/avif"},
    "video": {"mp4": "video/mp4", "m4v": "video/mp4", "mov": "video/mp4", "webm": "video/webm", "mkv": "video/x-matroska",
              "avi": "video/x-msvideo", "3gp": "video/3gpp", "mts": "video/mp2t", "ts": "video/mp2t"},
    "audio": {"mp3": "audio/mpeg", "m4a": "audio/mp4", "aac": "audio/aac", "wav": "audio/wav", "flac": "audio/flac",
              "ogg": "audio/ogg", "opus": "audio/ogg", "aif": "audio/aiff", "aiff": "audio/aiff"},
}
GENRES = {"." + e: genre for genre, types in TYPES.items() for e in types}
UTILISATIONS = []


def utilisation(fonction):
    """fonction(id) -> ce qui se sert du fichier (« le DJ set »), ou "" : il ne s'efface pas tant qu'il sert."""
    UTILISATIONS.append(fonction)
    return fonction


# --- La liste -------------------------------------------------------------------------------------------

def lire():
    return {"version": 0, "dossiers": [], "fichiers": [], **lire_json(LISTE, {})}


def _ecrire(donnees):
    """Sous le verrou."""
    donnees["version"] += 1
    ecrire_json(LISTE, donnees)


def _trouver(liste, ident, quoi="fichier"):
    trouve = next((x for x in liste if x["id"] == ident), None)
    if not trouve:
        raise Refus(f"{quoi} introuvable : il a peut-être été effacé", "404 Not Found")
    return trouve


def _chemin(f):
    return DEPOT / (f["id"] + f["extension"])


def montrer(f):
    """Ce que la page reçoit d'un fichier : à ne donner qu'à ceux qui ont le droit de le voir."""
    return {"id": f["id"], "nom": f["nom"], "genre": GENRES.get(f["extension"], "autre"), "octets": f["octets"],
            "adresse": f"api/depot/fichier?cle={f['cle']}", "apercu": f"api/depot/image?cle={f['cle']}" if f["apercu"] else "",
            "par": f["par"], "quand": f["quand"], "date": f["date"], "espace": f["espace"], "dossier": f["dossier"]}


def fichier(ident):
    """Un fichier d'après son id, prêt pour la page, ou None s'il n'existe plus. Le donner, c'est le rendre lisible."""
    trouve = next((f for f in lire()["fichiers"] if f["id"] == ident), None)
    return montrer(trouve) if trouve else None


def _exiger_espace(espace, est_staff):
    if espace not in ("tous", "staff"):
        raise Refus("dropbox inconnue")
    if espace == "staff" and not est_staff:
        raise interdit("réservé au staff")


@partie_etat
def vue(nom, config, est_staff):
    donnees = lire()
    tous = [f for f in donnees["fichiers"] if f["espace"] == "tous"]
    autres = [f for f in tous if f["par"] != nom]
    genre = lambda g: sum(GENRES.get(f["extension"]) == g for f in tous)  # noqa: E731
    resultat = {"version": donnees["version"], "morceau": MORCEAU, "photos": genre("image"), "videos": genre("video"),
                "autres": {"nombre": len(autres), "octets": sum(f["octets"] for f in autres)}}
    if est_staff:
        du_staff = [f for f in donnees["fichiers"] if f["espace"] == "staff"]
        resultat["staff"] = {"nombre": len(du_staff), "octets": sum(f["octets"] for f in du_staff)}
    return {"depot": resultat}


@route_get("/api/depot")
def detail(nom, parametre):
    """Une dropbox entière, et mes envois pas finis. À part : des centaines de photos alourdiraient chaque chargement."""
    espace = parametre("espace") or "tous"
    _exiger_espace(espace, cd.est_staff(lire_config(), nom))
    donnees = lire()
    return {"version": donnees["version"], "dossiers": donnees["dossiers"] if espace == "staff" else [],
            "fichiers": [montrer(f) for f in donnees["fichiers"] if f["espace"] == espace],
            "interrompus": [{"nom": e["nom"], "octets": e["octets"], "recu": e["recu"], "dossier": e["dossier"]}
                            for e in _envois() if e["par"] == nom and e["espace"] == espace]}


# --- Envoyer --------------------------------------------------------------------------------------------

def _envois():
    """Les envois en cours. Ceux qu'on a abandonnés s'effacent ici."""
    resultat = []
    for suivi in ENVOIS.glob("*.json"):
        try:
            vieux = time.time() - suivi.stat().st_mtime > DUREE_ENVOI
            envoi = lire_json(suivi, None)
        except FileNotFoundError:   # fini entre-temps
            continue
        if vieux:
            suivi.with_suffix(".part").unlink(missing_ok=True)
            suivi.unlink(missing_ok=True)
        elif envoi:
            resultat.append(envoi)
    return resultat


def _place(erreur):
    if erreur.errno in (errno.ENOSPC, errno.EDQUOT):
        return Refus("plus de place sur le serveur : préviens le staff. Ce qui est déjà arrivé est gardé", "507 Insufficient Storage")
    return erreur


def _nom_propre(nom):
    """Le nom d'origine, sans rien qui gêne dans une archive ou sur un disque (chemins, caractères de contrôle)."""
    nom = "".join(c for c in nom if c.isprintable() and c not in '/\\:*?"<>|').strip(" .")
    if len(nom) > 120:
        base, point, extension = nom.rpartition(".")
        nom = base[:110] + point + extension[:9] if point else nom[:120]
    return nom


def _entier(valeur, mini, maxi, quoi):
    if not re.fullmatch(r"\d{1,16}", valeur) or not mini <= int(valeur) <= maxi:
        raise Refus(f"{quoi} invalide")
    return int(valeur)


@route_octets("/api/depot/ouvrir")
def ouvrir(d, parametre, environ):
    """Annonce un fichier, avant son premier morceau : ?nom_fichier=&octets=&date=&espace=&dossier= . Le même fichier déjà
    commencé reprend (`recu`), déjà envoyé ne repart pas (`deja`)."""
    espace = parametre("espace")
    _exiger_espace(espace, d.staff)
    nom = _nom_propre(parametre("nom_fichier"))
    if not nom:
        raise Refus("ce fichier n'a pas de nom")
    octets = _entier(parametre("octets"), 1, TAILLE_MAX, "fichier vide ou taille")
    date = _entier(parametre("date") or "0", 0, 10**14, "date")
    extension = Path(nom).suffix.lower()
    extension = extension if re.fullmatch(r"\.[a-z0-9]{1,8}", extension) else ""
    if espace == "tous" and GENRES.get(extension) not in ("image", "video"):
        raise Refus("ici, seulement des photos et des vidéos")
    signature = hashlib.sha256(json.dumps([d.nom, espace, nom, octets, date]).encode()).hexdigest()
    with verrou():
        donnees = lire()
        dossier = parametre("dossier") if espace == "staff" else ""
        if dossier:
            _trouver(donnees["dossiers"], dossier, "dossier")
        deja = next((f for f in donnees["fichiers"] if f["signature"] == signature), None)
        if deja:
            return {"fini": montrer(deja), "deja": True}
        commence = next((e for e in _envois() if e["signature"] == signature), None)
        if commence:
            return {"envoi": commence["id"], "recu": commence["recu"]}
        envoi = {"id": nouvel_id(), "nom": nom, "extension": extension, "octets": octets, "date": date, "par": d.nom, "espace": espace,
                 "dossier": dossier, "signature": signature, "recu": 0, "crc": 0}
        try:
            ENVOIS.mkdir(parents=True, exist_ok=True)
            (ENVOIS / f"{envoi['id']}.part").touch()
            ecrire_json(ENVOIS / f"{envoi['id']}.json", envoi)
        except OSError as erreur:
            raise _place(erreur)
    return {"envoi": envoi["id"], "recu": 0}


def _corps(environ, maxi):
    taille = _entier(environ.get("CONTENT_LENGTH") or "0", 1, maxi, "taille du morceau")
    octets = bytearray()
    while len(octets) < taille:
        bloc = environ["wsgi.input"].read(min(65536, taille - len(octets)))
        if not bloc:
            raise Refus("envoi interrompu", "503 Service Unavailable")   # la page recommence ce morceau
        octets += bloc
    return bytes(octets)


@route_octets("/api/depot/morceau")
def morceau(d, parametre, environ):
    """Ajoute un morceau : ?envoi=&position= . Renvoie ce qui est rangé (`recu`) : si ce n'est pas ce que la page croyait (une
    réponse perdue), elle repart de là. Au dernier morceau, le fichier rejoint la liste (`fini`)."""
    ident = parametre("envoi")
    position = _entier(parametre("position"), 0, TAILLE_MAX, "position")
    octets = _corps(environ, MORCEAU)   # avant de bloquer quoi que ce soit : un téléphone peut être lent
    suivi = ENVOIS / f"{ident}.json"
    if not IDENT.fullmatch(ident) or not suivi.is_file():
        fini = next((f for f in lire()["fichiers"] if f["id"] == ident and f["par"] == d.nom), None)
        if fini:   # le dernier morceau était bien arrivé, mais pas notre réponse
            return {"fini": montrer(fini)}
        raise Refus("cet envoi n'existe plus : choisis de nouveau le fichier", "404 Not Found")
    try:
        with open(suivi.with_suffix(".part"), "r+b") as part:
            fcntl.flock(part, fcntl.LOCK_EX)   # le même morceau renvoyé pendant que le premier s'écrit encore
            envoi = lire_json(suivi, None)
            if not envoi:
                raise FileNotFoundError
            if envoi["par"] != d.nom:
                raise interdit("cet envoi n'est pas le tien")
            if position != envoi["recu"]:
                return {"recu": envoi["recu"]}
            if position + len(octets) > envoi["octets"]:
                raise Refus("ce fichier a changé pendant l'envoi : recommence")
            part.seek(position)
            part.write(octets)
            part.truncate()        # le reste d'un morceau coupé en pleine écriture
            part.flush()
            os.fsync(part.fileno())
            envoi.update(recu=position + len(octets), crc=zlib.crc32(octets, envoi["crc"]))
            ecrire_json(suivi, envoi)
            if envoi["recu"] < envoi["octets"]:
                return {"recu": envoi["recu"]}
            return {"fini": montrer(_terminer(envoi, suivi))}
    except FileNotFoundError:
        raise Refus("réessaie", "503 Service Unavailable")   # fini par une autre requête : la suivante trouvera le fichier
    except OSError as erreur:
        raise _place(erreur)


def _terminer(envoi, suivi):
    f = {cle: envoi[cle] for cle in ("id", "nom", "extension", "octets", "date", "par", "espace", "dossier", "signature", "crc")}
    f.update(cle=secrets.token_hex(16), quand=maintenant(), apercu=False)
    with verrou():
        donnees = lire()
        f["par"] = lire_json(suivi, envoi)["par"]   # renommé par le staff pendant ce morceau
        if f["dossier"] not in {x["id"] for x in donnees["dossiers"]}:   # effacé pendant l'envoi : à la racine
            f["dossier"] = ""
        os.replace(suivi.with_suffix(".part"), _chemin(f))
        donnees["fichiers"].append(f)
        try:
            _ecrire(donnees)
        except OSError:   # la liste n'a pas pu s'écrire : l'envoi reste à finir, rien n'est perdu
            os.replace(_chemin(f), suivi.with_suffix(".part"))
            raise
        suivi.unlink(missing_ok=True)
    return f


@route_octets("/api/depot/apercu")
def apercu(d, parametre, environ):
    """L'image légère d'un fichier que je viens d'envoyer : ?id= , une image JPEG, PNG ou WebP en corps."""
    octets = _corps(environ, APERCU_MAX)
    with verrou():
        donnees = lire()
        f = _trouver(donnees["fichiers"], parametre("id"))
        if f["par"] != d.nom:
            raise interdit("ce fichier n'est pas à toi")
        temporaire = DEPOT / f"{f['id']}.tmp"
        try:
            temporaire.write_bytes(octets)
            if not extension_image(temporaire):
                raise Refus("image non reconnue")
            os.replace(temporaire, DEPOT / f"{f['id']}.apercu")
            f["apercu"] = True
            _ecrire(donnees)
        except OSError as erreur:
            raise _place(erreur)
        finally:
            temporaire.unlink(missing_ok=True)
    return {"fini": montrer(f)}


# --- Lire -----------------------------------------------------------------------------------------------

def _par_cle(cle):
    f = next((f for f in lire()["fichiers"] if secrets.compare_digest(f["cle"], cle)), None) if CLE.fullmatch(cle) else None
    if not f:
        raise Refus("fichier introuvable", "404 Not Found")
    return f


def _present(chemin):
    if not chemin.is_file():   # une copie de data/ sans depot/ (le site de test, la salle)
        raise Refus("ce fichier n'est pas sur ce serveur", "404 Not Found")
    return chemin


@route_flux("/api/depot/fichier")
def servir(config, parametre):
    f = _par_cle(parametre("cle"))
    genre = GENRES.get(f["extension"])
    type_contenu = TYPES[genre][f["extension"][1:]] if genre else "application/octet-stream"
    return Flux([_present(_chemin(f))], type_contenu, f["nom"], not genre or bool(parametre("telecharger")), f["id"])


@route_flux("/api/depot/image")
def servir_apercu(config, parametre):
    f = _par_cle(parametre("cle"))
    chemin = _present(DEPOT / f"{f['id']}.apercu")
    return Flux([chemin], {".png": "image/png", ".webp": "image/webp"}.get(extension_image(chemin), "image/jpeg"), marque=f["id"] + "-a")


# --- Tout télécharger -----------------------------------------------------------------------------------

@route("/api/depot/lots")
def preparer_lots(d):
    """Ce que les autres ont envoyé, en archives de 2 Go au plus. La liste de chacune est figée : un téléchargement coupé
    reprend, même si quelqu'un ajoute des photos entre-temps."""
    fichiers = sorted((f for f in lire()["fichiers"] if f["espace"] == "tous" and f["par"] != d.nom), key=lambda f: (f["date"], f["id"]))
    lots, courant, total = [], [], 0
    for f in fichiers:
        if courant and (total + f["octets"] > LOT_MAX or len(courant) >= 5000):
            lots.append(courant)
            courant, total = [], 0
        courant.append(f)
        total += f["octets"]
    if courant:
        lots.append(courant)
    LOTS.mkdir(parents=True, exist_ok=True)
    for ancien in LOTS.glob("*.json"):
        if time.time() - ancien.stat().st_mtime > DUREE_LOT:
            ancien.unlink(missing_ok=True)
    resultat = []
    for i, lot in enumerate(lots):
        ligne = {"nombre": len(lot), "octets": sum(f["octets"] for f in lot)}
        if len(lot) == 1 and lot[0]["octets"] > LOT_MAX:   # une vidéo plus grosse qu'une archive part seule, telle quelle
            resultat.append({**ligne, "nom": lot[0]["nom"], "adresse": montrer(lot[0])["adresse"] + "&telecharger=1"})
            continue
        cle = secrets.token_hex(16)
        nom = "groutte-photos" + (f"-{i + 1}" if len(lots) > 1 else "") + ".zip"
        ecrire_json(LOTS / f"{cle}.json", {"nom": nom, "fichiers": _noms_uniques(lot)})
        resultat.append({**ligne, "nom": nom, "adresse": f"api/depot/lot?cle={cle}"})
    return {"depot_lots": resultat}


def _noms_uniques(lot):
    """[[id, chemin dans l'archive]] : un dossier par personne, et « IMG_0001 (2).jpg » si deux fichiers ont le même nom."""
    pris, resultat = set(), []
    for f in lot:
        base, extension = os.path.splitext(f["nom"])
        dossier, n = _nom_propre(f["par"]) or "plouc", 1
        nom = f"{dossier}/{base}{extension}"
        while nom.lower() in pris:
            n += 1
            nom = f"{dossier}/{base} ({n}){extension}"
        pris.add(nom.lower())
        resultat.append([f["id"], nom])
    return resultat


@route_flux("/api/depot/lot")
def servir_lot(config, parametre):
    cle = parametre("cle")
    lot = lire_json(LOTS / f"{cle}.json", None) if CLE.fullmatch(cle) else None
    if not lot:
        raise Refus("cette archive a expiré : reviens sur la page et recommence", "404 Not Found")
    par_id = {f["id"]: f for f in lire()["fichiers"]}
    if any(ident not in par_id for ident, _ in lot["fichiers"]):
        raise Refus("un fichier de cette archive a été effacé : reviens sur la page et recommence", "410 Gone")
    return Flux(archive([(par_id[ident], nom) for ident, nom in lot["fichiers"]]), "application/zip", lot["nom"], True, cle)


def archive(fichiers):
    """Les parties d'un zip sans compression (une photo ou une vidéo l'est déjà), sans l'écrire sur le disque. Les sommes de
    contrôle sont connues depuis l'envoi : la taille exacte et chaque passage se calculent donc d'avance."""
    parties, annuaire, position = [], b"", 0
    for f, nom in fichiers:
        quand = datetime.fromtimestamp(f["date"] / 1000) if f["date"] else datetime.fromisoformat(f["quand"])
        annee = min(max(quand.year, 1980), 2107)
        heure = quand.hour << 11 | quand.minute << 5 | quand.second // 2
        jour = (annee - 1980) << 9 | quand.month << 5 | quand.day
        octets = nom.encode("utf-8")
        commun = struct.pack("<HHHHHLLLHH", 20, 0x800, 0, heure, jour, f["crc"], f["octets"], f["octets"], len(octets), 0)
        entete = b"PK\x03\x04" + commun + octets
        annuaire += b"PK\x01\x02" + struct.pack("<H", 3 << 8 | 20) + commun + struct.pack("<HHHLL", 0, 0, 0, 0o100644 << 16, position) + octets
        parties += [entete, _present(_chemin(f))]
        position += len(entete) + f["octets"]
    fin = b"PK\x05\x06" + struct.pack("<HHHHLLH", 0, 0, len(fichiers), len(fichiers), len(annuaire), position, 0)
    return [*parties, annuaire + fin]


# --- Ranger et effacer ------------------------------------------------------------------------------------

@route("/api/depot/effacer")
def effacer(d):
    """Pour de bon : les miens, ou n'importe lequel pour le staff."""
    donnees = lire()
    f = _trouver(donnees["fichiers"], d.corps.get("id"))
    _exiger_espace(f["espace"], d.staff)
    if f["par"] != d.nom and not d.staff:
        raise interdit("tu ne peux effacer que tes fichiers")
    for utilise in UTILISATIONS:
        ou = utilise(f["id"])
        if ou:
            raise Refus(f"ce fichier sert à une autre page ({ou}) : retire-le d'abord de là")
    donnees["fichiers"].remove(f)
    _ecrire(donnees)
    _chemin(f).unlink(missing_ok=True)
    (DEPOT / f"{f['id']}.apercu").unlink(missing_ok=True)
    if f["par"] != d.nom:
        noter(d, "depot-efface", f["par"], f["nom"])


def _libelle(d):
    nom = _nom_propre(texte(d.corps, "libelle", 120, requis=True))
    if not nom:
        raise Refus("ce nom ne contient que des caractères interdits")
    return nom


@route("/api/depot/renommer")
def renommer_fichier(d):
    """L'extension reste : elle dit comment lire le fichier."""
    d.exiger_staff()
    donnees = lire()
    f = _trouver(donnees["fichiers"], d.corps.get("id"))
    nom = _libelle(d)
    f["nom"] = nom if nom.lower().endswith(f["extension"]) else nom + f["extension"]
    _ecrire(donnees)


@route("/api/depot/ranger")
def ranger(d):
    """Met des fichiers du staff dans un dossier ("" : la racine)."""
    d.exiger_staff()
    donnees = lire()
    ids, dossier = d.corps.get("ids"), d.corps.get("dossier")
    if not isinstance(ids, list) or not ids:
        raise Refus("aucun fichier choisi")
    if dossier:
        _trouver(donnees["dossiers"], dossier, "dossier")
    for ident in ids:
        f = _trouver(donnees["fichiers"], ident)
        if f["espace"] != "staff":
            raise Refus("les photos de tout le monde ne se rangent pas en dossiers")
        f["dossier"] = dossier or ""
    _ecrire(donnees)


def _nom_de_dossier(donnees, nom, parent, sauf=""):
    if any(x["parent"] == parent and x["nom"].lower() == nom.lower() and x["id"] != sauf for x in donnees["dossiers"]):
        raise Refus(f"il y a déjà un dossier « {nom} » ici")
    return nom


@route("/api/depot/dossier/creer")
def creer_dossier(d):
    d.exiger_staff()
    donnees = lire()
    parent = d.corps.get("parent") or ""
    if parent:
        _trouver(donnees["dossiers"], parent, "dossier")
    donnees["dossiers"].append({"id": nouvel_id(), "nom": _nom_de_dossier(donnees, _libelle(d), parent), "parent": parent})
    _ecrire(donnees)


@route("/api/depot/dossier/renommer")
def renommer_dossier(d):
    d.exiger_staff()
    donnees = lire()
    dossier = _trouver(donnees["dossiers"], d.corps.get("id"), "dossier")
    dossier["nom"] = _nom_de_dossier(donnees, _libelle(d), dossier["parent"], dossier["id"])
    _ecrire(donnees)


@route("/api/depot/dossier/effacer")
def effacer_dossier(d):
    """Seulement vide : effacer un dossier plein ferait perdre des heures d'envoi d'un seul toucher."""
    d.exiger_staff()
    donnees = lire()
    dossier = _trouver(donnees["dossiers"], d.corps.get("id"), "dossier")
    if any(x["parent"] == dossier["id"] for x in donnees["dossiers"]) or any(f["dossier"] == dossier["id"] for f in donnees["fichiers"]):
        raise Refus("ce dossier n'est pas vide : déplace ou efface d'abord ce qu'il contient")
    donnees["dossiers"].remove(dossier)
    _ecrire(donnees)


@cd.renommage
def renommer(ancien, nouveau):
    if LISTE.is_file():
        _ecrire(cd.renommer_dans(lire(), ancien, nouveau, {"par"}))
    for suivi in ENVOIS.glob("*.json"):
        ecrire_json(suivi, cd.renommer_dans(lire_json(suivi, {}), ancien, nouveau, {"par"}))
