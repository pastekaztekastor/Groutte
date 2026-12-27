"""Le lieu : en ligne, rien ne change ; sur le serveur local, la date d'export des données et pas de notification.

GROUTTE_LIEU se lit à l'import du serveur : chaque cas tourne donc dans son propre processus.
"""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import projet_jetable  # noqa: F401  (saute ces tests si le socle est absent)

SCRIPT = """
import json, sys
import projet_jetable
from stockage import DOSSIER_DONNEES
DOSSIER_DONNEES.mkdir(exist_ok=True)
if sys.argv[1] != "absent":
    (DOSSIER_DONNEES / "import.json").write_text(sys.argv[1], encoding="utf-8")
import lieu, llm, notifications
from requetes import Refus
def refus():
    try:
        llm.exiger_internet()
    except Refus as r:
        return str(r)
print(json.dumps([lieu.vue("Mathurin", {}, False)["lieu"], notifications.DISPONIBLE, refus()]))
"""


def lire(lieu, charge="absent"):
    env = {k: v for k, v in os.environ.items() if k not in ("GROUTTE_LIEU", "APPLI_RACINE")}
    env["PYTHONPATH"] = str(Path(__file__).resolve().parent)
    if lieu is not None:
        env["GROUTTE_LIEU"] = lieu
    with tempfile.TemporaryDirectory() as dossier:
        sortie = subprocess.run([sys.executable, "-c", SCRIPT, charge], env=env, cwd=dossier, capture_output=True, text=True, check=True)
    return json.loads(sortie.stdout.splitlines()[-1])


class Lieu(unittest.TestCase):
    EXPORT = '{"exporte_le": "2026-12-27T21:40:00", "charge_le": "2026-12-28T10:00:00"}'

    def test_en_ligne_par_defaut(self):
        for valeur in (None, "", "en-ligne"):
            lieu, _, refus = lire(valeur, self.EXPORT)
            self.assertEqual(lieu, {"local": False, "donnees_du": ""})
            self.assertIsNone(refus)

    def test_local_donne_la_date_de_l_export(self):
        lieu, notifications, refus = lire("local", self.EXPORT)
        self.assertEqual(lieu, {"local": True, "donnees_du": "2026-12-27T21:40:00"})
        self.assertFalse(notifications)
        self.assertIn("pas d'internet", refus)

    def test_local_sans_date_lisible(self):
        for charge in ("absent", "null", "pas du json", "{}", '{"exporte_le": "hier"}', '{"exporte_le": null}'):
            self.assertEqual(lire("local", charge)[0], {"local": True, "donnees_du": ""})


if __name__ == "__main__":
    unittest.main()
