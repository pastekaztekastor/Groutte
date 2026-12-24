"""Ajoute tes secrets à l'image générique de la carte SD : Wi-Fi, clé SSH, certificat. À lancer sur ton PC.

    python3 raspberry/personnaliser.py groutte-raspberry.img.xz.1        (l'autre morceau est pris tout seul)

L'image générique n'a aucun secret. Le résultat, dans secrets/raspberry/ (jamais dans git), en a : ne le partage pas.
Le nom et le mot de passe du Wi-Fi sont demandés une fois, puis gardés dans secrets/raspberry/wifi.json.

Comment : la partition de démarrage de l'image contient un fichier réservé, rempli d'une marque reconnaissable. On écrit
par-dessus, au même endroit : ni droits d'administrateur, ni outil à installer. Au premier démarrage, groutte-secrets
range tout à sa place et efface ce fichier.
"""
import argparse
import getpass
import hashlib
import json
import lzma
import os
import shutil
import subprocess
import sys
from pathlib import Path

SECTEUR = 512
SECTEURS = 128
MARQUE = b"GROUTTE-SECRETS-VIDE %04d\n"
ENTETE = b"GROUTTE-SECRETS 1\n"
ZONE = 1 << 30              # la partition de démarrage tient dans le premier Go
NOM = "la-groutte.champemont.fr"
APRES_LE_SEJOUR = 1799535600   # 10 janvier 2027 : le certificat doit tenir jusque-là
SECRETS = Path(__file__).resolve().parent.parent / "secrets" / "raspberry"


def fichier_vide():
    """Le fichier réservé, tel que construire.sh le met dans l'image."""
    return b"".join((MARQUE % i).ljust(SECTEUR, b"\0") for i in range(SECTEURS))


def fichier_plein(secrets):
    contenu = json.dumps(secrets, ensure_ascii=False).encode("utf-8")
    brut = b"%s%d\n%s\n%s" % (ENTETE, len(contenu), hashlib.sha256(contenu).hexdigest().encode(), contenu)
    if len(brut) > SECTEUR * SECTEURS:
        raise SystemExit("Secrets trop longs : la chaîne du certificat a-t-elle bien deux ou trois certificats ?")
    return brut.ljust(SECTEUR * SECTEURS, b"\0")


def openssl(*arguments):
    r = subprocess.run(["openssl", *arguments], capture_output=True, text=True)
    return r.stdout if r.returncode == 0 else None


def verifier_certificat(certificat, cle):
    """Une erreur ici se verrait seulement dans la salle : on refuse tout de suite."""
    import time
    if not certificat.is_file() or not cle.is_file():
        raise SystemExit(f"Il manque {certificat} ou {cle} : lance d'abord sh raspberry/certificat.sh")
    publique = openssl("x509", "-in", str(certificat), "-noout", "-pubkey")
    if not publique or publique != openssl("pkey", "-in", str(cle), "-pubout"):
        raise SystemExit("La clé ne va pas avec le certificat.")
    if "does match" not in (openssl("x509", "-in", str(certificat), "-noout", "-checkhost", NOM) or ""):
        raise SystemExit(f"Ce certificat n'est pas celui de {NOM}.")
    reste = max(0, int(APRES_LE_SEJOUR - time.time()))
    if openssl("x509", "-in", str(certificat), "-noout", "-checkend", str(reste)) is None:
        raise SystemExit("Ce certificat expire avant le 10 janvier 2027 : refais-en un.")
    if certificat.read_text().count("BEGIN CERTIFICATE") < 2:
        raise SystemExit("Il manque la chaîne : il faut le fichier « fullchain », pas le certificat seul.")


def lire_wifi():
    fichier = SECRETS / "wifi.json"
    if fichier.is_file():
        wifi = json.loads(fichier.read_text(encoding="utf-8"))
        print(f"Wi-Fi « {wifi['nom']} », repris de {fichier}")
    else:
        wifi = {"nom": input("Nom du Wi-Fi de la Raspberry [Groutte] : ").strip() or "Groutte",
                "mot_de_passe": getpass.getpass("Son mot de passe (8 à 63 caractères, ne s'affiche pas) : ")}
        if getpass.getpass("Encore une fois : ") != wifi["mot_de_passe"]:
            raise SystemExit("Les deux mots de passe sont différents.")
    if not 1 <= len(wifi["nom"].encode("utf-8")) <= 32:
        raise SystemExit("Le nom du Wi-Fi fait 32 octets au plus.")
    mdp = wifi["mot_de_passe"]
    if not (8 <= len(mdp) <= 63 and mdp.isascii() and mdp.isprintable() and mdp == mdp.strip()):
        raise SystemExit("Le mot de passe fait 8 à 63 caractères, sans accent, ni espace au début ou à la fin.")
    if not fichier.is_file():
        with open(os.open(fichier, os.O_WRONLY | os.O_CREAT, 0o600), "w", encoding="utf-8") as f:
            json.dump(wifi, f, ensure_ascii=False)
    return wifi


def lire_cle_ssh(chemin):
    candidats = [chemin] if chemin else [Path.home() / ".ssh" / f"id_{t}.pub" for t in ("ed25519", "ecdsa", "rsa")]
    for candidat in candidats:
        if candidat.is_file():
            texte = candidat.read_text(encoding="utf-8").strip()
            if "PRIVATE" in texte or not texte.startswith(("ssh-", "ecdsa-", "sk-")):
                raise SystemExit(f"{candidat} n'est pas une clé publique : il faut le fichier en .pub.")
            print(f"Clé SSH autorisée : {candidat}")
            return texte
    raise SystemExit("Aucune clé SSH publique trouvée : donne-la avec --cle-ssh (ou crée-la avec ssh-keygen).")


def recoller(premier):
    """L'image donnée en morceaux (.img.xz.1, .img.xz.2...) : les réunit en un seul fichier, à côté des secrets."""
    morceaux = []
    while (suivant := premier.with_suffix(f".{len(morceaux) + 1}")).is_file():
        morceaux.append(suivant)
    if len(morceaux) < 2:
        raise SystemExit(f"Il manque un morceau : mets {premier.with_suffix('.1').name} et {premier.with_suffix('.2').name} dans le même dossier.")
    entiere = SECRETS / premier.stem
    with open(entiere, "wb") as sortie:
        for morceau in morceaux:
            with open(morceau, "rb") as f:
                shutil.copyfileobj(f, sortie, 1 << 22)
    return entiere


def ecrire_image(source, cible, plein):
    ouvrir = lzma.open if source.suffix == ".xz" else open
    temporaire = cible.with_suffix(".tmp")
    with ouvrir(source, "rb") as entree, open(os.open(temporaire, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "wb") as sortie:
        debut = entree.read(ZONE)
        place = debut.find(MARQUE % 0)
        if place < 0 or debut[place:place + len(plein)] != fichier_vide():
            temporaire.unlink()
            raise SystemExit("Cette image n'a pas la place réservée aux secrets : est-ce bien l'image générique de Groutte ?")
        sortie.write(debut[:place] + plein + debut[place + len(plein):])
        shutil.copyfileobj(entree, sortie, 1 << 22)
    os.replace(temporaire, cible)


def main():
    a = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    a.add_argument("image", type=Path, help="l'image générique (.img.xz.1, .img.xz ou .img)")
    a.add_argument("--cle-ssh", type=Path, help="la clé publique autorisée (par défaut : ~/.ssh/id_*.pub)")
    a.add_argument("--certificat", type=Path, default=SECRETS / "certificat.pem")
    a.add_argument("--cle", type=Path, default=SECRETS / "cle.pem")
    a.add_argument("--sortie", type=Path, default=SECRETS / "a-flasher.img")
    o = a.parse_args()
    SECRETS.mkdir(parents=True, exist_ok=True, mode=0o700)
    verifier_certificat(o.certificat, o.cle)
    cle_ssh = lire_cle_ssh(o.cle_ssh)
    wifi = lire_wifi()
    plein = fichier_plein({"wifi_nom": wifi["nom"], "wifi_mot_de_passe": wifi["mot_de_passe"], "cle_ssh": cle_ssh,
                           "certificat": o.certificat.read_text(), "cle": o.cle.read_text()})
    print("Écriture de l'image (une à trois minutes)...")
    image = recoller(o.image) if o.image.suffix[1:].isdigit() else o.image
    try:
        ecrire_image(image, o.sortie, plein)
    except (lzma.LZMAError, EOFError):
        raise SystemExit("L'image est incomplète ou abîmée : retélécharge-la.")
    finally:
        if image != o.image:
            image.unlink()
    print(f"Prêt à flasher : {o.sortie}\nCette image contient tes secrets : efface-la une fois la carte faite.")


if __name__ == "__main__":
    if sys.argv[1:] == ["--fichier-vide"]:     # pour construire.sh
        sys.stdout.buffer.write(fichier_vide())
    else:
        main()
