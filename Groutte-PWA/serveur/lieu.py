"""Où tourne l'appli : en ligne, ou sur le serveur local de la salle, qui n'a pas internet.

GROUTTE_LIEU=local dans l'environnement du serveur : la salle. Absente, ou toute autre valeur : en ligne, et rien ne change.
Ce n'est pas l'environnement du socle (environnement.py, d'après l'adresse demandée) : celui-là distingue les essais de la
production, alors que la salle est bien une vraie appli, avec de vraies données, quelle que soit son adresse.

data/import.json, écrit par le chargement d'une base (Staff) : {"exporte_le": "AAAA-MM-JJTHH:MM:SS", ...}, le moment où ces
données ont quitté le site en ligne, à l'heure du site (stockage.maintenant). Pas celui du chargement : entre les deux, le
site a pu changer.
"""
import os
from datetime import datetime

import notifications
from extensions import partie_etat
from stockage import DOSSIER_DONNEES, lire_json

LOCAL = os.environ.get("GROUTTE_LIEU", "").strip().lower() == "local"
IMPORT = DOSSIER_DONNEES / "import.json"

if LOCAL:
    # Sans internet, aucune notification ne peut partir, même si l'adresse est celle de la production. Le socle sait vivre
    # sans : il ne les propose plus, n'essaie pas d'en envoyer, et les garde dans Quoi de neuf.
    notifications.DISPONIBLE = False


def donnees_du():
    """Le moment où les données chargées ont été exportées du site en ligne, ou "" (rien de chargé, ou illisible : une
    date fausse serait pire que pas de date)."""
    try:
        quand = lire_json(IMPORT, {})["exporte_le"]
        datetime.fromisoformat(quand)
        return quand
    except (ValueError, KeyError, TypeError):
        return ""


@partie_etat
def vue(nom, config, est_staff):
    return {"lieu": {"local": LOCAL, "donnees_du": donnees_du() if LOCAL else ""}}
