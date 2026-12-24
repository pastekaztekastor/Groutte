"""L'heure donnée à la Raspberry de la salle : staff seulement, et jamais sur le site en ligne."""
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from projet_jetable import RACINE  # noqa: F401  (avant tout import du serveur)
import horloge  # noqa: E402
from requetes import Refus  # noqa: E402


class Horloge(unittest.TestCase):
    def setUp(self):
        dossier = tempfile.TemporaryDirectory()
        self.addCleanup(dossier.cleanup)
        for objet in (mock.patch.object(horloge, "HEURE", Path(dossier.name) / "heure"),
                      mock.patch.object(horloge.lieu, "LOCAL", True)):
            objet.start()
            self.addCleanup(objet.stop)

    def donner(self, heure, staff=True):
        def exiger_staff():
            if not staff:
                raise Refus("réservé au staff")
        horloge.horloge(SimpleNamespace(nom="Bob", corps={"heure": heure}, exiger_staff=exiger_staff))

    def test_note_l_heure_du_staff(self):
        self.donner(1798300000)
        self.assertEqual(horloge.HEURE.read_text(), "1798300000")
        self.assertEqual(horloge.vue_horloge("Bob", {}, True), {"donner_heure": True})

    def test_refuse_les_autres_et_les_heures_fausses(self):
        for heure, staff in ((1798300000, False), ("1798300000", True), (True, True), (-1, True), (None, True), (10**12, True)):
            with self.subTest(heure=heure, staff=staff), self.assertRaises(Refus):
                self.donner(heure, staff)
        self.assertFalse(horloge.HEURE.exists())
        self.assertEqual(horloge.vue_horloge("Bob", {}, False), {})

    def test_rien_sur_le_site_en_ligne(self):
        with mock.patch.object(horloge.lieu, "LOCAL", False):
            self.assertEqual(horloge.vue_horloge("Bob", {}, True), {})
            with self.assertRaises(Refus):
                self.donner(1798300000)


if __name__ == "__main__":
    unittest.main()
