"""Les téléphones portent la base du site à la salle, sans que personne n'y pense.

Appli ouverte avec du réseau, le téléphone prend un paquet sur le site et le garde (static/js/relais.js). Appli ouverte sur
le Wi-Fi de la salle, il le dépose. La Raspberry le charge s'il est plus récent que ce qu'elle a. L'export à la main
(echange.py) reste, pour la première fois et en secours.

Ce que le téléphone affiche ne sert jamais : ça ne contient que ce que son compte a le droit de voir, et son propriétaire
peut le modifier. Le paquet, lui, est fait par le site : la même base que l'export, sans les photos, chiffrée et signée
(AES-GCM). Le téléphone ne peut ni la lire (elle contient l'argent et les empreintes des codes), ni la changer.

La clé est tirée au hasard par le site (data/echange.json). Elle arrive à la salle dans l'export chargé à la main, déjà à
garder comme un secret : rien de plus à recopier. Le site ne la donne nulle part ailleurs.

Un paquet se charge tout seul seulement si rien de saisi à la salle ne peut y être perdu : même site que le dernier
chargement, numéro plus grand (l'horloge de la Raspberry peut se tromper), même partage. Le reste attend un staff.

Les photos sont trop lourdes pour le réseau du séjour. Le paquet donne l'empreinte de chacune ; un téléphone qui en a déjà
vu une la donne à la salle, qui la reconnaît à son contenu.

- data/relais.json : {"coupe": bool, ou "retour" après un retour en arrière} des deux côtés ; à la salle, aussi {"cle", "installation", "photos": {nom: sha256}
  (attendues), "echec": {"numero", "quand", "pourquoi"} ou null}.
- data/echange/paquet.json, sur le site : le dernier paquet, refait seulement quand les données ont changé.

Déposer se fait sans être connecté : un compte créé sur le site pendant le séjour n'existe pas encore à la salle, et c'est
son propre téléphone qui l'y apporte. Un faux paquet ne passe pas le déchiffrement.
"""
import base64
import binascii
import functools
import hashlib
import io
import json
import secrets

import comptes_donnees as cd
import echange
import lieu
import medias
import notifications
import repartition
from environnement import en_production
from extensions import partie_etat, route_get
from requetes import Refus, interdit
from routes import route, route_publique
from staff import noter
from stockage import DOSSIER_DONNEES, ecrire_json, lire_config, lire_json, maintenant, verrou

try:
    from cryptography.exceptions import InvalidTag
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
except ImportError:   # facultative, comme pour les notifications : sans elle, il reste l'export à la main
    AESGCM = None

PAQUET = echange.DOSSIER / "paquet.json"
SORTE = b"groutte-relais-1"     # chiffré avec : un paquet d'une autre sorte ne s'ouvre pas
PAQUET_MAX = 1_500_000          # octets : il tient dans le stockage du navigateur, à côté du dernier état
PHOTO_MAX = 9_000_000
PORTEUR = "un téléphone"        # celui qui a chargé, dans « Dernier chargement »
NONCE = 12


def _reglages():
    return lire_json(echange.RELAIS, {})


# --- Sur le site : faire le paquet ----------------------------------------------------------------------

def _signature():
    """Change dès qu'un fichier de données est réécrit : de quoi dire au téléphone, sans rien relire, que son paquet date."""
    dates = []
    for nom in echange._fichiers():
        try:
            infos = (DOSSIER_DONNEES / nom).stat()
        except FileNotFoundError:
            continue
        dates.append((nom, infos.st_mtime_ns, infos.st_size))
    return hashlib.sha256(json.dumps(dates).encode()).hexdigest()[:16]


@functools.lru_cache(maxsize=4000)
def _empreinte_media(nom):   # un média ne change jamais : une seule lecture par processus
    return hashlib.sha256((medias.MEDIAS / nom).read_bytes()).hexdigest()


def _empreintes_photos(donnees):
    empreintes = {}
    for photo in echange._medias_cites(donnees):
        try:
            empreintes[photo.name] = _empreinte_media(photo.name)
        except FileNotFoundError:   # supprimée à l'instant
            continue
    return empreintes


def _chiffrer(cle, contenu):
    nonce = secrets.token_bytes(NONCE)
    return nonce + AESGCM(bytes.fromhex(cle)).encrypt(nonce, contenu, SORTE)


def _paquet(d_ou):
    """Le paquet à jour. Les données inchangées gardent leur paquet et son numéro : la salle n'aura rien à recharger."""
    with verrou():
        echange._reparer()
        signature, ancien = _signature(), lire_json(PAQUET, {})
        suivi = echange._suivi()
        if ancien.get("signature") == signature and ancien.get("installation") == suivi["installation"]:
            return ancien
        donnees = repartition.alleger(echange._donnees_ici(), repartition.SITE)
        if "comptes.json" not in donnees:
            raise Refus("il n'y a encore rien à emporter")
        empreinte = hashlib.sha256(json.dumps(donnees, sort_keys=True).encode()).hexdigest()
        if ancien.get("empreinte") == empreinte and ancien.get("installation") == suivi["installation"]:
            paquet = {**ancien, "signature": signature}
        else:
            suivi = echange._numero_suivant()
            manifeste = echange._manifeste(suivi, secrets.token_hex(8), d_ou, maintenant(), PORTEUR)
            manifeste["photos"] = _empreintes_photos(donnees)
            archive = io.BytesIO()
            echange._ecrire_zip(archive, manifeste, donnees, [])
            contenu = _chiffrer(suivi["cle"], archive.getvalue())
            paquet = {"signature": signature, "empreinte": empreinte, "installation": suivi["installation"], "numero": suivi["numero"],
                      "exporte_le": manifeste["exporte_le"], "octets": len(contenu),
                      "paquet": base64.b64encode(contenu).decode("ascii") if len(contenu) <= PAQUET_MAX else ""}
        PAQUET.parent.mkdir(parents=True, exist_ok=True)
        ecrire_json(PAQUET, paquet)
        return paquet


def _donne_a(est_staff):
    """Ce serveur donne-t-il le paquet à ce compte ? À tous pendant le partage ; avant, au staff, pour essayer."""
    return bool(AESGCM) and not lieu.LOCAL and not _reglages().get("coupe") and (est_staff or bool(repartition.lire().get("actif")))


@route_get("/api/relais/paquet")
def donner(nom, parametre):
    if not _donne_a(cd.est_staff(lire_config(), nom)):
        raise interdit("rien à emporter")
    paquet = _paquet("le site" if en_production() else "un site d'essai")
    return {cle: paquet[cle] for cle in ("signature", "numero", "exporte_le", "octets", "paquet")}


# --- À la salle : prendre le paquet ---------------------------------------------------------------------

def _dechiffrer(cle, contenu):
    try:
        return AESGCM(bytes.fromhex(cle)).decrypt(contenu[:NONCE], contenu[NONCE:], SORTE)
    except (InvalidTag, ValueError):
        raise Refus("ce paquet ne vient pas du bon site, ou il est abîmé")


def _octets(corps, cle, maxi):
    try:
        octets = base64.b64decode(corps.get(cle), validate=True)
    except (TypeError, ValueError, binascii.Error):
        raise Refus("envoi illisible")
    if not octets or len(octets) > maxi:
        raise Refus("envoi illisible")
    return octets


def _exiger_salle():
    if not lieu.LOCAL or not AESGCM:
        raise Refus("ça se dépose à la salle")
    reglages = _reglages()
    if reglages.get("coupe"):
        raise Refus("la mise à jour par les téléphones est coupée")
    return reglages


@route_publique("/api/relais/deposer", taille_max=2_100_000)
def deposer(config, corps, environ):
    """`paquet` : ce que le téléphone a pris sur le site. Répond si la salle l'a pris ; il y a souvent mieux sur place."""
    cle = _exiger_salle().get("cle")
    if not cle:
        raise Refus("charge d'abord une base à la main")
    m, recu = echange.ouvrir_zip(io.BytesIO(_dechiffrer(cle, _octets(corps, "paquet", PAQUET_MAX))))
    notifications.cle_publique()   # comme echange.charger : l'état la crée au besoin, et le verrou sera déjà pris
    with verrou():
        echange._reparer()
        reglages, dernier = _exiger_salle(), echange.dernier_chargement()
        if not dernier or dernier["installation"] != m["installation"]:
            raise Refus("ce paquet vient d'un autre site que les données d'ici")
        if m["numero"] <= dernier["numero"] or m["numero"] == (reglages.get("echec") or {}).get("numero"):
            return {"pris": False}
        try:
            avant = echange._donnees_ici()
            apres, complet = echange._calculer(m, recu, avant, False)
            avertissements = echange._avertissements(m, avant, recu, complet)
            if avertissements:
                raise Refus("le partage a été arrêté ou redémarré sur le site : un staff doit charger la base à la main")
            echange.ecrire_base(config, PORTEUR, m, apres, auto=True)
        except Refus as refus:   # noté : les autres téléphones apportent le même, il ne sera pas réessayé à chaque fois
            echange._regler_relais(echec={"numero": m["numero"], "quand": maintenant(), "pourquoi": str(refus)})
            raise
        echange._deconnecter(config)
        photos = m["photos"] if isinstance(m.get("photos"), dict) else {}
        echange._regler_relais(echec=None, photos={nom: sha for nom, sha in photos.items()
                                                   if medias.NOM_MEDIA.fullmatch(nom) and not (medias.MEDIAS / nom).is_file()})
    return {"pris": True}


def _racine(nom):
    return nom[:16]   # commune à une photo et à son aperçu


def _manquantes(photos):
    """Les photos attendues, désignées par l'empreinte de leur nom : le nom suffirait à les ouvrir, et certaines (un ticket)
    ne sont pas pour tout le monde. Un téléphone qui en a une connaît déjà son nom."""
    return sorted({hashlib.sha256(_racine(nom).encode()).hexdigest()[:16] for nom in photos})


@route_publique("/api/relais/photo", taille_max=12_100_000)
def deposer_photo(config, corps, environ):
    """`octets` : une photo déjà vue par ce téléphone. Prise si son contenu est exactement celui d'une photo attendue."""
    _exiger_salle()
    octets = _octets(corps, "octets", PHOTO_MAX)
    empreinte = hashlib.sha256(octets).hexdigest()
    with verrou():
        photos = _exiger_salle().get("photos", {})
        noms = [nom for nom, sha in photos.items() if sha == empreinte]
        for nom in noms:
            medias.MEDIAS.mkdir(parents=True, exist_ok=True)
            temporaire = medias.MEDIAS / f".{secrets.token_hex(8)}.part"
            try:
                temporaire.write_bytes(octets)
                temporaire.rename(medias.MEDIAS / nom)
            except OSError:
                raise Refus("plus assez de place")
            finally:
                medias.supprimer_fichier(temporaire)
        if noms:
            echange._regler_relais(photos={nom: sha for nom, sha in photos.items() if nom not in noms})
    return {"prise": bool(noms)}


# --- Le régler, et ce qu'en voit la page ------------------------------------------------------------------

@route("/api/echange/relais")
def regler(d):
    """`actif` : autoriser ou couper, sur ce serveur seulement."""
    d.exiger_staff()
    actif = d.corps.get("actif")
    if not isinstance(actif, bool):
        raise Refus("réglage invalide")
    echange._regler_relais(coupe=not actif, echec=None)
    noter(d, "echange-relais", detail="autorisé" if actif else "coupé")


@partie_etat
def vue(nom, config, est_staff):
    reglages = _reglages()
    resultat = {}
    if lieu.LOCAL:
        dernier = echange.dernier_chargement()
        if AESGCM and dernier and reglages.get("cle") and not reglages.get("coupe"):
            resultat["relais"] = {"numero": dernier["numero"], "photos": _manquantes(reglages.get("photos", {}))}
    elif _donne_a(est_staff):
        resultat["relais"] = {"signature": _signature()}
    if est_staff:
        paquet = {} if lieu.LOCAL else lire_json(PAQUET, {})
        resultat["echange"] = {"relais": {
            "possible": bool(AESGCM) and (not lieu.LOCAL or bool(reglages.get("cle"))), "coupe": reglages.get("coupe", False),
            "trop_gros": paquet.get("octets", 0) > PAQUET_MAX, "echec": reglages.get("echec"), "photos": len(reglages.get("photos", {}))}}
    return resultat
