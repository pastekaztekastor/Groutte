"""Guilty Gear : le perso préféré d'un joueur, réglé par le staff, ne touche à aucun match.

    python3 -m unittest discover -s Groutte-PWA/tests      (depuis la racine du dépôt)
"""
import shutil
import unittest
from types import SimpleNamespace

from projet_jetable import RACINE  # avant tout import du serveur
import competitions  # noqa: E402
import stockage  # noqa: E402
from donnees import TOURNOIS  # noqa: E402
from requetes import Refus  # noqa: E402

if RACINE.resolve() not in stockage.DOSSIER_DONNEES.resolve().parents:
    raise RuntimeError(f"les tests écriraient dans {stockage.DOSSIER_DONNEES}")

TOURNOI = "lebigtournoi-gg"


class PersoPrefere(unittest.TestCase):
    def setUp(self):
        shutil.rmtree(stockage.DOSSIER_DONNEES, ignore_errors=True)
        stockage.DOSSIER_DONNEES.mkdir(parents=True)
        # Un tirage d'avant cette option : pas de clé « preferes ».
        self.match = {"id": "m1", "ronde": 1, "a": "Bob", "b": "Chloé", "manches": ["a", "a", "a"], "perso_a": "may",
                      "perso_b": "", "fini": "2026-12-24T20:00:00", "sans_ordre": False}
        stockage.ecrire_json(TOURNOIS, {TOURNOI: {"joueurs": ["Bob", "Chloé"], "tirage": "2026-12-24T19:00:00", "matchs": [self.match]}})

    def regler(self, qui, perso, staff=True):
        def exiger_staff():
            if not staff:
                raise Refus("réservé au staff")
        competitions.regler_perso(SimpleNamespace(nom="Alice", exiger_staff=exiger_staff, corps={"tournoi": TOURNOI, "qui": qui, "perso": perso}))

    def donnees(self):
        return competitions.lire(TOURNOI)[1]

    def test_regle_change_et_retire_sans_toucher_aux_matchs(self):
        for perso, attendu in (("sol-badguy", {"Bob": "sol-badguy"}), ("ky-kiske", {"Bob": "ky-kiske"}), ("", {})):
            self.regler("Bob", perso)
            self.assertEqual(self.donnees()["preferes"], attendu)
            self.assertEqual(self.donnees()["matchs"], [self.match])

    def test_refuse(self):
        for qui, perso, staff in (("Bob", "inconnu", True), ("Bob", None, True), ("Zoé", "may", True), ("Bob", "may", False)):
            with self.assertRaises(Refus):
                self.regler(qui, perso, staff)
        self.assertEqual(self.donnees()["preferes"], {})

    def test_suit_un_changement_de_nom(self):
        self.regler("Bob", "may")
        competitions.renommer("Bob", "Robert")
        self.assertEqual(self.donnees()["preferes"], {"Robert": "may"})


if __name__ == "__main__":
    unittest.main()
