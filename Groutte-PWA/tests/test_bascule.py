"""La bascule des téléphones : le serveur de la salle, à la même adresse que le site, dit son nom à la page (X-Lieu)."""
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import projet_jetable  # noqa: F401  (saute ce test si le socle est absent)


def nom_du_lieu(reglage):
    """GROUTTE_LIEU se lit à l'import : chaque cas dans son propre processus."""
    env = {k: v for k, v in os.environ.items() if k != "APPLI_RACINE"}
    env.update(PYTHONPATH=str(Path(__file__).resolve().parent), GROUTTE_LIEU=reglage)
    script = "import projet_jetable, lieu, environnement; print(environnement.lieu())"
    with tempfile.TemporaryDirectory() as dossier:
        sortie = subprocess.run([sys.executable, "-c", script], env=env, cwd=dossier, capture_output=True, text=True, check=True)
    return sortie.stdout.splitlines()[-1]


class Bascule(unittest.TestCase):

    def test_en_ligne_puis_a_la_salle(self):
        self.assertEqual([nom_du_lieu(""), nom_du_lieu("local")], ["principal", "salle"])


if __name__ == "__main__":
    unittest.main()
