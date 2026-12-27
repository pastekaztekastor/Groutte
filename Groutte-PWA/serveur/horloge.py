"""L'heure du serveur local (la Raspberry de la salle), donnée par le téléphone d'un staff.

Sans internet ni pile, une Raspberry repart après une coupure à l'heure où elle s'est arrêtée, et l'appli date tout de
travers. La page d'un staff envoie l'heure de son téléphone ; on la note dans HEURE, et c'est le système
(raspberry/systeme/usr/local/sbin/groutte-heure) qui décide d'avancer l'horloge. Sur le site en ligne, rien de tout
ça : la route refuse, et l'état ne dit rien.
"""
from pathlib import Path

import lieu
from extensions import partie_etat
from requetes import Refus
from routes import route

HEURE = Path("/run/groutte/heure")


@partie_etat
def vue_horloge(nom, config, est_staff):
    return {"donner_heure": True} if lieu.LOCAL and est_staff else {}


@route("/api/horloge")
def horloge(d):
    """`heure` : celle du téléphone, en secondes depuis 1970."""
    if not lieu.LOCAL:
        raise Refus("seulement sur le serveur local")
    d.exiger_staff()
    heure = d.corps.get("heure")
    if isinstance(heure, bool) or not isinstance(heure, int) or not 0 < heure < 10**11:
        raise Refus("heure invalide")
    if HEURE.parent.is_dir():   # absent quand on essaie GROUTTE_LIEU=local sur un ordinateur
        HEURE.write_text(str(heure), encoding="ascii")
