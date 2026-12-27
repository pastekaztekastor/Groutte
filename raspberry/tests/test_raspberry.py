"""Ce qui se vérifie sans Raspberry : les secrets écrits dans l'image, et les données après une coupure.

    python3 -m unittest discover -s raspberry/tests      (depuis la racine du dépôt)
"""
import hashlib
import json
import lzma
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

RASPBERRY = Path(__file__).resolve().parent.parent
DONNEES = RASPBERRY / "systeme/usr/local/sbin/groutte-donnees"
sys.path.insert(0, str(RASPBERRY))
import personnaliser  # noqa: E402


class Secrets(unittest.TestCase):
    def setUp(self):
        d = tempfile.TemporaryDirectory()
        self.addCleanup(d.cleanup)
        self.dossier = Path(d.name)

    def test_ecrits_a_la_place_reservee_et_rien_d_autre_ne_bouge(self):
        avant, apres = os.urandom(5000), os.urandom(7000)
        generique = self.dossier / "g.img.xz"
        generique.write_bytes(lzma.compress(avant + personnaliser.fichier_vide() + apres))
        secrets = {"wifi_nom": "La Fête", "cle": "x"}
        plein = personnaliser.fichier_plein(secrets)
        cible = self.dossier / "s.img"
        personnaliser.ecrire_image(generique, cible, plein)
        resultat = cible.read_bytes()
        self.assertEqual(resultat[:5000], avant)
        self.assertEqual(resultat[-7000:], apres)
        self.assertEqual(cible.stat().st_mode & 0o777, 0o600)
        # Relu comme le fait groutte-secrets sur la Raspberry.
        longueur, empreinte, reste = resultat[5000:-7000][len(personnaliser.ENTETE):].split(b"\n", 2)
        contenu = reste[:int(longueur)]
        self.assertEqual(hashlib.sha256(contenu).hexdigest().encode(), empreinte)
        self.assertEqual(json.loads(contenu), secrets)

    def test_recolle_les_morceaux(self):
        with mock.patch.object(personnaliser, "SECRETS", self.dossier):
            for numero, contenu in ((1, b"debut"), (2, b"fin")):
                (self.dossier / f"g.img.xz.{numero}").write_bytes(contenu)
            self.assertEqual(personnaliser.recoller(self.dossier / "g.img.xz.1").read_bytes(), b"debutfin")
            (self.dossier / "g.img.xz.2").unlink()
            with self.assertRaises(SystemExit):
                personnaliser.recoller(self.dossier / "g.img.xz.1")

    def test_refuse_une_autre_image_et_des_secrets_trop_longs(self):
        autre = self.dossier / "autre.img"
        autre.write_bytes(os.urandom(200000))
        with self.assertRaises(SystemExit):
            personnaliser.ecrire_image(autre, self.dossier / "s.img", personnaliser.fichier_plein({}))
        self.assertFalse((self.dossier / "s.img").exists())
        with self.assertRaises(SystemExit):
            personnaliser.fichier_plein({"certificat": "x" * 70000})


class CoupureDeCourant(unittest.TestCase):
    def setUp(self):
        d = tempfile.TemporaryDirectory()
        self.addCleanup(d.cleanup)
        self.racine = Path(d.name)
        self.data = self.racine / "app" / "data"
        (self.data / "medias").mkdir(parents=True)
        (self.data / "echange").mkdir()
        (self.data / "medias" / "a.png").write_bytes(b"image")
        (self.data / "echange" / "morceau").write_bytes(b"gros")
        self.ecrire("comptes", {"v": 1})
        self.ecrire("depenses", {"v": 1})

    def ecrire(self, nom, contenu):
        (self.data / f"{nom}.json").write_text(json.dumps(contenu))

    def lire(self, nom):
        return json.loads((self.data / f"{nom}.json").read_text())

    def lancer(self, action):
        return subprocess.run([sys.executable, str(DONNEES), action], env={**os.environ, "GROUTTE_RACINE": str(self.racine)},
                              capture_output=True, text=True)

    def copies(self):
        return sorted(p.name for p in (self.racine / "sauvegardes").iterdir())

    def test_copie_seulement_si_quelque_chose_a_change(self):
        self.assertEqual(self.lancer("sauvegarder").returncode, 0)
        self.lancer("sauvegarder")
        self.assertEqual(len(self.copies()), 1)
        self.ecrire("comptes", {"v": 22})
        self.lancer("sauvegarder")
        self.assertEqual(len(self.copies()), 2)
        premiere = self.racine / "sauvegardes" / self.copies()[0]
        self.assertEqual(json.loads((premiere / "comptes.json").read_text()), {"v": 1})
        self.assertFalse((premiere / "echange").exists())

    def test_fichier_vide_apres_une_coupure_tout_le_dossier_revient(self):
        self.lancer("sauvegarder")
        self.ecrire("depenses", {"v": 22})
        (self.data / "comptes.json").write_text("")
        self.assertNotEqual(self.lancer("sauvegarder").returncode, 0)   # une copie abîmée ne remplace jamais une bonne
        r = self.lancer("verifier")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual((self.lire("comptes"), self.lire("depenses")), ({"v": 1}, {"v": 1}))
        self.assertEqual((self.data / "medias" / "a.png").read_bytes(), b"image")
        self.assertTrue((self.data / "echange" / "morceau").exists())
        self.assertEqual(len(list(self.racine.glob("abime-*"))), 1)

    def test_rien_ne_bouge_quand_tout_va_bien_ou_sans_copie(self):
        self.lancer("verifier")
        self.assertEqual(self.lire("comptes"), {"v": 1})
        (self.data / "comptes.json").write_text("{")
        self.assertEqual(self.lancer("verifier").returncode, 0)   # l'appli doit démarrer quand même
        self.assertTrue((self.data / "depenses.json").exists())


if __name__ == "__main__":
    unittest.main()
