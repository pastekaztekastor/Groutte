"""Où tourne l'appli : en ligne, ou sur le serveur local de la salle, qui n'a pas internet.

GROUTTE_LIEU=local dans l'environnement du serveur : la salle. Absente, ou toute autre valeur : en ligne, et rien ne change.
Ce n'est pas l'environnement du socle (environnement.py, d'après l'adresse demandée) : celui-là distingue les essais de la
production, alors que la salle est bien une vraie appli, avec de vraies données, quelle que soit son adresse.

La date montrée à la salle est celle où les données ont quitté le site en ligne (data/import.json, « exporte_le »,
écrit à chaque chargement d'une base), pas celle de leur chargement : entre les deux, le site a pu changer, et l'horloge
de la salle peut se tromper sans internet.
"""
import os
from datetime import datetime

import environnement
import notifications
from extensions import partie_etat
from stockage import DOSSIER_DONNEES, lire_json

LOCAL = os.environ.get("GROUTTE_LIEU", "").strip().lower() == "local"
IMPORT = DOSSIER_DONNEES / "import.json"
PAS_INTERNET = "pas d'internet à la salle"

if LOCAL:
    # Sans internet, aucune notification ne peut partir, même si l'adresse est celle de la production. Le socle sait vivre
    # sans : il ne les propose plus, n'essaie pas d'en envoyer, et les garde dans Quoi de neuf.
    notifications.DISPONIBLE = False
    # Même adresse que le site en ligne : ce nom dit à la page de quel serveur vient chaque réponse (socle, en-tête X-Lieu).
    environnement.poser_lieu("salle")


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
