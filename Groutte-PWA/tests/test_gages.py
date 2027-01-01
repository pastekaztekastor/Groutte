"""Les gages de 2027 : ranger sa grille, parier, rater, et ce que chacun a le droit de voir.

    python3 -m unittest discover -s tests        (depuis Groutte-PWA/, avec le sous-module socle/)
"""
import json
import shutil
import unittest
from unittest import mock

from projet_jetable import RACINE  # avant tout import du serveur
from test_repartition import requete  # noqa: E402
import gages  # noqa: E402
import repartition as r  # noqa: E402

DATA = RACINE / "data"


class Gages(unittest.TestCase):
    def setUp(self):
        shutil.rmtree(DATA, ignore_errors=True)
        j = requete("/api/connexion", {"nom": "Mathurin", "code": "0000"})[1]["jeton"]
        requete("/api/code/changer", {"nom": "Mathurin", "code": "4321"}, j)
        self.jetons = {"Mathurin": j}
        for nom in ("Josh", "Zoe"):
            self.jetons[nom] = requete("/api/inscription", {"nom": nom, "code": "1234"})[1]["jeton"]
        self.jour("2027-01-10")
        self.agir("reglages", nom="Mathurin", taille=3)

    def jour(self, jour):
        if getattr(self, "horloge", None):
            self.horloge.stop()
        self.horloge = mock.patch.object(gages, "aujourdhui", lambda: jour)
        self.horloge.start()
        self.addCleanup(mock.patch.stopall)

    def agir(self, action, attendu=200, nom="Josh", **corps):
        statut, reponse = requete("/api/gages/" + action, {"nom": nom, **corps}, self.jetons[nom])
        self.assertEqual(statut, attendu, (action, reponse))
        return reponse.get("gages") or reponse

    def creer(self, *qui):
        for i, n in enumerate(qui):
            vue = self.agir("enregistrer", nom="Mathurin", texte=f"gage {i}", qui=n)
        return [g["id"] for g in vue["liste"]]

    def rater(self, ident, le="2027-01-10", **corps):
        return self.agir("echec", nom="Mathurin", id=ident, le=le, **corps)

    def pings(self, nom):
        return [p["titre"] for p in json.loads((DATA / "pings.json").read_text(encoding="utf-8")).get(nom, [])]

    def test_le_staff_seul_cree_et_enregistre_les_echecs(self):
        ids = self.creer("Josh")
        for action, corps in (("enregistrer", {"texte": "x", "qui": "Josh"}), ("echec", {"id": ids[0], "le": "2027-01-10"}),
                              ("supprimer", {"id": ids[0]}), ("annuler", {"id": ids[0]}), ("reglages", {"taille": 4})):
            self.agir(action, 403, **corps)
        self.agir("enregistrer", 400, "Mathurin", texte="", qui="Josh")
        self.agir("enregistrer", 400, "Mathurin", texte="x", qui="Inconnu")
        self.agir("echec", 400, "Mathurin", id=ids[0], le="2027-01-11")   # demain

    def test_un_bingo_en_ligne_et_en_diagonale(self):
        ids = self.creer(*["Zoe"] * 9)
        self.agir("grille", cases=ids)
        for i in (0, 4):
            self.assertEqual(self.rater(ids[i])["bingos"], [])
        self.rater(ids[8])
        self.assertEqual(gages.bingos(gages.lire(), "Josh"), [[0, 4, 8]])
        self.assertIn("Bingo !", self.pings("Josh"))
        for i in (1, 2):
            self.rater(ids[i])
        self.assertEqual(gages.bingos(gages.lire(), "Josh"), [[0, 1, 2], [0, 4, 8]])
        self.agir("annuler", nom="Mathurin", id=ids[0])
        self.assertEqual(gages.bingos(gages.lire(), "Josh"), [])

    def test_ce_qu_une_grille_refuse(self):
        a, b, c = self.creer("Josh", "Zoe", "Zoe")
        vide = [""] * 7
        self.agir("grille", 400, cases=[a, a, *vide])
        self.agir("grille", 400, cases=[a])
        self.agir("grille", 400, cases=["inconnu", a, *vide])
        self.agir("grille", 400, cases=[["x"], a, *vide])
        self.agir("grille", cases=[a, b, *vide])
        self.rater(a)
        self.rater(c)
        self.agir("grille", 400, cases=[b, a, *vide])      # déplacer un gage raté
        self.agir("grille", 400, cases=["", b, *vide])     # le retirer
        self.agir("grille", 400, cases=[a, b, c, *vide[1:]])   # en placer un après coup
        self.agir("grille", cases=[a, "", b, *vide[1:]])
        self.jour("2027-01-15")
        self.agir("grille", cases=[a, b, *vide])   # le dernier jour compte encore
        self.jour("2027-01-16")
        self.agir("grille", 400, cases=[a, "", b, *vide[1:]])

    def test_grilles_et_paris_secrets_jusqu_a_la_fermeture(self):
        ids = self.creer("Josh", "Zoe")
        self.agir("grille", cases=[*ids, *[""] * 7])
        self.agir("parier", qui="Zoe")
        vue = self.agir("parier", nom="Mathurin", qui="Josh")   # un staff joue aussi : il ne voit rien de plus
        self.assertEqual((vue["nb_paris"], vue["pari"]), (2, "Josh"))
        self.assertNotIn("grilles", vue)
        self.assertNotIn("paris", vue)
        self.assertEqual(vue["grille"], [""] * 9)
        vue = self.rater(ids[1])
        self.assertEqual(vue["paris"], {"Josh": "Zoe", "Mathurin": "Josh"})
        self.assertNotIn("grilles", vue)
        self.jour("2027-01-16")
        vue = self.agir("reglages", nom="Mathurin")
        self.assertEqual(vue["grilles"]["Josh"]["cases"][:2], ids)

    def test_la_dead_pool(self):
        a, b, groupe = self.creer("Josh", "Zoe", "")
        self.agir("parier", 400, qui="Josh")   # sur soi
        self.agir("parier", 400, qui="Inconnu")
        self.agir("parier", qui="Zoe")
        self.agir("parier", nom="Zoe", qui="Mathurin")   # sans gage à lui, mais il y a un gage du groupe
        self.agir("echec", 400, "Mathurin", id=groupe, le="2027-01-09")   # qui a craqué ?
        self.assertEqual(self.rater(groupe, "2027-01-09", qui="Mathurin")["premiers"], ["Mathurin"])
        self.assertIn("Dead pool gagnée", self.pings("Zoe"))
        self.assertNotIn("Dead pool gagnée", self.pings("Josh"))
        self.agir("parier", 400, qui="Mathurin")
        self.assertEqual(self.rater(b, "2027-01-10")["premiers"], ["Mathurin"])
        self.assertEqual(self.rater(a, "2027-01-09")["premiers"], ["Josh", "Mathurin"])   # le même jour : ex æquo

    def test_un_pari_impossible_s_efface(self):
        a, b = self.creer("Josh", "Zoe")
        self.agir("parier", qui="Zoe")
        self.agir("parier", nom="Zoe", qui="Josh")
        self.agir("supprimer", nom="Mathurin", id=b)
        self.assertEqual(set(gages.lire()["paris"]), {"Zoe"})
        self.assertIn("Dead pool", self.pings("Josh"))

    def test_changer_la_taille_garde_les_places(self):
        ids = self.creer(*["Zoe"] * 9)
        self.agir("grille", cases=ids)
        self.agir("reglages", nom="Mathurin", taille=4)
        self.assertEqual(gages.cases(gages.lire(), "Josh"), [*ids[:3], "", *ids[3:6], "", *ids[6:], *[""] * 5])
        self.agir("reglages", 400, "Mathurin", taille=7)
        self.agir("reglages", 400, "Mathurin", limite="bientôt")

    def test_une_fois_fige_la_liste_ne_bouge_plus(self):
        a = self.creer("Josh")[0]
        self.jour("2027-01-16")
        self.agir("enregistrer", 400, "Mathurin", texte="x", qui="Zoe")
        self.agir("supprimer", 400, "Mathurin", id=a)
        self.agir("enregistrer", 400, "Mathurin", id=a, texte="x", qui="Zoe")
        self.agir("enregistrer", nom="Mathurin", id=a, texte="corrigé", qui="Josh")
        self.agir("reglages", 400, "Mathurin", taille=4)
        self.rater(a)

    def test_renommer_suit_partout(self):
        a = self.creer("Josh", "Zoe")[0]
        self.agir("grille", cases=[a, *[""] * 8])
        self.agir("parier", nom="Zoe", qui="Josh")
        self.assertEqual(requete("/api/staff/renommer", {"nom": "Mathurin", "qui": "Josh", "nouveau": "Barnabé"}, self.jetons["Mathurin"])[0], 200)
        donnees = gages.lire()
        self.assertEqual((donnees["gages"][0]["qui"], donnees["paris"]["Zoe"]["sur"], list(donnees["grilles"])), ("Barnabé", "Barnabé", ["Barnabé"]))

    def test_la_base_de_la_salle_d_avant_ne_touche_pas_aux_gages(self):
        """Le partage du séjour a démarré avant que les gages existent : ils restent au site."""
        partage = {"id": "p", "actif": True, "proprietaires": {"tournois": "local"}}
        site = {"partage.json": partage, "comptes.json": {}, "gages.json": {"gages": [1]}}
        reuni = r.fusionner(site, r.alleger({"partage.json": partage, "tournois.json": {}}, "local"), "local")
        self.assertEqual(reuni["gages.json"], {"gages": [1]})


if __name__ == "__main__":
    unittest.main()
