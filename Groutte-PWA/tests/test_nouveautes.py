"""Quoi de neuf : « Tout effacer » n'efface que les miennes, et garde ce que je n'ai pas encore vu.

    python3 -m unittest discover -s Groutte-PWA/tests      (depuis la racine du dépôt)
"""
import shutil
import unittest
from types import SimpleNamespace

from projet_jetable import RACINE  # avant tout import du serveur
import nouveautes  # noqa: E402
import pings  # noqa: E402
import stockage  # noqa: E402
from requetes import Refus  # noqa: E402

if RACINE.resolve() not in stockage.DOSSIER_DONNEES.resolve().parents:
    raise RuntimeError(f"les tests écriraient dans {stockage.DOSSIER_DONNEES}")


class ToutEffacer(unittest.TestCase):
    def setUp(self):
        shutil.rmtree(stockage.DOSSIER_DONNEES, ignore_errors=True)
        stockage.DOSSIER_DONNEES.mkdir(parents=True)
        config = {"comptes": [{"nom": "Bob"}, {"nom": "Chloé"}]}
        import comptes_donnees as cd
        cd.assurer_comptes(config)
        for i in range(200):   # plus que ce que la page reçoit
            pings.garder(config, ["Bob", "Chloé"], f"Notification {i}", "texte", "#argent")

    def effacer(self, nom, jusqua):
        nouveautes.effacer(SimpleNamespace(nom=nom, corps={"jusqua": jusqua}))

    def test_efface_tout_et_seulement_les_miennes(self):
        self.effacer("Bob", pings.vue("Bob")[0]["id"])
        self.assertEqual(pings.lire()["Bob"], [])
        self.assertEqual(len(pings.lire()["Chloé"]), 200)

    def test_garde_celle_arrivee_entre_temps(self):
        self.effacer("Bob", pings.vue("Bob")[1]["id"])
        self.assertEqual([p["titre"] for p in pings.lire()["Bob"]], ["Notification 199"])

    def test_refuse_celle_d_un_autre(self):
        for jusqua in (pings.vue("Chloé")[0]["id"], None, ["x"]):
            with self.assertRaises(Refus):
                self.effacer("Bob", jusqua)
        self.assertEqual(len(pings.lire()["Bob"]), 200)


if __name__ == "__main__":
    unittest.main()
