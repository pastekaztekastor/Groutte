"""Le DJ set : la tracklist collée en texte, et qui peut l'écrire.

    python3 -m unittest discover -s tests        (depuis Groutte-PWA/, avec le sous-module socle/)
"""
import unittest
from unittest import mock

import projet_jetable  # noqa: F401  (avant tout import du serveur)
import app  # noqa: E402,F401
import depot  # noqa: E402
import djset  # noqa: E402
from requetes import Refus  # noqa: E402
import lieu  # noqa: E402
import test_repartition  # noqa: E402

CORPS = {"titre": "Le set du réveillon", "dj": "Jick", "date": "2026-12-31", "texte": "", "tracklist": "0:00 A - B\nIntro"}


def champs(ligne):
    p = djset.piste(ligne)
    return p["debut"], p["artiste"], p["titre"], p["lien"]


class Tracklist(unittest.TestCase):
    def test_les_ecritures_acceptees(self):
        for ligne, attendu in {
            "4:05 Daft Punk - Around the World": (245, "Daft Punk", "Around the World", ""),
            "12. [1:02:30] Justice \u2013 Genesis - Live https://ex.fr/a": (3750, "Justice", "Genesis - Live", "https://ex.fr/a"),
            "75:10 - Sans artiste": (4510, "", "Sans artiste", ""),
            "99 Problems": (None, "", "99 Problems", ""),
            "50 Cent - In da Club": (None, "50 Cent", "In da Club", ""),
            "Jean-Michel Jarre - Oxygène": (None, "Jean-Michel Jarre", "Oxygène", ""),
        }.items():
            self.assertEqual(champs(ligne), attendu, ligne)

    def test_les_lignes_refusees(self):
        for ligne in ("4:05", "1:75:00 A - B", "https://ex.fr/a", "x" * 201):
            with self.assertRaises(Refus, msg=ligne):
                djset.piste(ligne)

    def test_les_lignes_vides_sont_sautees_et_le_nombre_borne(self):
        self.assertEqual(len(djset.decouper("A\n\n  \nB\n")), 2)
        with self.assertRaises(Refus):
            djset.decouper("A\n" * 501)


class Ecrire(unittest.TestCase):
    setUp, agir = test_repartition.Droits.setUp, test_repartition.Droits.agir

    def test_le_staff_ecrit_tout_le_monde_lit(self):
        self.agir("djset/enregistrer", 403, **CORPS)
        self.agir("djset/enregistrer", 400, "Mathurin", **{**CORPS, "date": "hier"})
        self.agir("djset/enregistrer", nom="Mathurin", **CORPS)
        vu = self.agir("lu")["djset"]
        self.assertEqual((vu["titre"], len(vu["pistes"]), vu["modifie_par"]), (CORPS["titre"], 2, "Mathurin"))

    def test_une_ligne_fausse_ne_change_rien(self):
        self.agir("djset/enregistrer", nom="Mathurin", **CORPS)
        self.agir("djset/enregistrer", 400, "Mathurin", **{**CORPS, "tracklist": "A - B\n4:05"})
        self.assertEqual(len(djset.lire()["pistes"]), 2)

    def test_pendant_le_partage_il_s_ecrit_sur_le_site(self):
        self.agir("partage/demarrer", nom="Mathurin")
        self.agir("djset/enregistrer", nom="Mathurin", **CORPS)
        with mock.patch.object(lieu, "LOCAL", True):
            self.assertIn("sur le site", self.agir("djset/enregistrer", 400, "Mathurin", **CORPS)["erreur"])

    def test_les_fichiers_du_staff(self):
        genres = {"son": "audio", "film": "video"}

        def fichier(ident):
            return ident in genres and {"id": ident, "nom": ident, "genre": genres[ident], "octets": 1, "adresse": "depot/" + ident, "apercu": "",
                                        "par": "Mathurin", "quand": "", "date": "", "espace": "staff", "dossier": "secret"} or None

        with mock.patch.object(depot, "fichier", fichier):
            self.agir("djset/ambiance", 403, fichier="son")
            self.agir("djset/video", 403, fichier="film")
            self.agir("djset/ambiance", 400, "Mathurin", fichier="film")
            self.agir("djset/video", 400, "Mathurin", fichier="perdu")
            self.agir("djset/ambiance", nom="Mathurin", fichier="son")
            self.agir("djset/video", nom="Mathurin", fichier="film")
            self.agir("djset/video", nom="Mathurin", fichier="film")   # deux fois : une seule dans la liste
            self.agir("djset/enregistrer", nom="Mathurin", **CORPS)   # le texte ne touche pas aux fichiers
            vu = self.agir("lu")["djset"]
            self.assertEqual((vu["ambiance"]["id"], [v["id"] for v in vu["videos"]]), ("son", ["film"]))
            self.assertNotIn("dossier", vu["ambiance"])
            self.assertEqual([djset.utilise(i) for i in ("son", "film", "autre")], ["le DJ set", "le DJ set", ""])
            self.agir("djset/ambiance", nom="Mathurin", fichier="")
            self.agir("djset/video", nom="Mathurin", fichier="film", retirer=True)
            self.assertEqual(djset.utilise("son") + djset.utilise("film"), "")
