"""Quoi de neuf : effacer d'un coup toutes les notifications reçues. Les garder et les marquer lues, c'est le socle (pings.py)."""
import pings
from requetes import Refus
from routes import route
from stockage import PINGS, ecrire_json


@route("/api/pings/effacer")
def effacer(d):
    """`jusqua` : la plus récente que la page montrait. Elle et toutes les plus anciennes sont effacées (la page n'en reçoit
    que 150) ; une notification arrivée entre-temps, que je n'ai pas vue, reste."""
    tous = pings.lire()
    miens = tous.get(d.nom, [])   # les plus anciennes d'abord
    rang = next((i for i, p in enumerate(miens) if p["id"] == d.corps.get("jusqua")), None)
    if rang is None:
        raise Refus("ces notifications sont déjà effacées")
    tous[d.nom] = miens[rang + 1:]
    ecrire_json(PINGS, tous)
