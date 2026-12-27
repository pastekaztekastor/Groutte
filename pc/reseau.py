"""Écrit les trois connexions de la salle pour NetworkManager. Aucune ne démarre seule : groutte-salle les allume.

    reseau.py DOSSIER [--sans-wifi]     --sans-wifi : garde le nom et le mot de passe déjà choisis
"""
import getpass
import os
import sys
from pathlib import Path

WIFI = """[connection]
id=groutte-wifi
uuid=5b1f6b52-0c0c-4d0e-9d55-28120000000c
type=wifi
autoconnect=false
autoconnect-priority=100

[wifi]
mode=ap
band=bg
channel=6
powersave=2
ssid={ssid}

[wifi-security]
key-mgmt=wpa-psk
proto=rsn;
pairwise=ccmp;
group=ccmp;
pmf=1
psk={psk}

[ipv4]
method=shared
address1=10.28.12.1/24

[ipv6]
method=disabled
"""
BOX = """[connection]
id=groutte-salle
uuid=5b1f6b52-0c0c-4d0e-9d55-28120000000b
type=ethernet
autoconnect=false
autoconnect-priority=100

[ipv4]
method=shared
address1=10.28.13.1/24

[ipv6]
method=disabled
"""
# Demande une adresse sur le câble, sans rien en faire : si quelqu'un répond, le DHCP de la box n'est pas coupé.
ESSAI = """[connection]
id=groutte-essai-dhcp
uuid=5b1f6b52-0c0c-4d0e-9d55-28120000000d
type=ethernet
autoconnect=false

[ipv4]
method=auto
dhcp-timeout=25
may-fail=false
never-default=true

[ipv6]
method=disabled
"""


def verifier(nom, mot):
    """Les règles des étiquettes, plus les bords : une espace au bout ne se voit pas une fois imprimée."""
    if not 1 <= len(nom.encode()) <= 32 or nom != nom.strip():
        return "le nom fait de 1 à 32 octets, sans espace au bord"
    if not 8 <= len(mot) <= 63 or not all(" " <= c <= "~" for c in mot) or mot != mot.strip():
        return "le mot de passe fait de 8 à 63 caractères, sans accent ni espace au bord"
    return ""


def fichier_wifi(nom, mot):
    # « ; » sépare et « \\ » protège dans ces fichiers : le nom passe donc en octets.
    return WIFI.format(ssid="".join(f"{o};" for o in nom.encode()), psk=mot.replace("\\", "\\\\"))


def ecrire(chemin, texte):
    temporaire = chemin.with_name("." + chemin.name + ".tmp")
    with open(os.open(temporaire, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as f:
        f.write(texte)
    os.replace(temporaire, chemin)


def main():
    dossier = Path(sys.argv[1])
    ecrire(dossier / "groutte-salle.nmconnection", BOX)
    ecrire(dossier / "groutte-essai-dhcp.nmconnection", ESSAI)
    wifi = dossier / "groutte-wifi.nmconnection"
    if "--sans-wifi" in sys.argv and wifi.exists():
        return
    while True:
        nom = input("Nom du Wi-Fi de la salle [Groutte] : ") or "Groutte"
        mot = getpass.getpass("Mot de passe du Wi-Fi (invisible) : ")
        souci = verifier(nom, mot) or ("" if getpass.getpass("Encore une fois : ") == mot else "les deux ne sont pas pareils")
        if not souci:
            break
        print(f"Non : {souci}.")
    ecrire(wifi, fichier_wifi(nom, mot))


if __name__ == "__main__":
    main()
