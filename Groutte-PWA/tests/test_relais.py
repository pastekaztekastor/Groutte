"""Les téléphones portent la base du site à la salle : ce qui se charge tout seul, et ce qui ne doit jamais passer.

Deux serveurs dans un seul processus, avec la vraie répartition (seuls les tournois se modifient à la salle).

    python3 -m unittest discover -s Groutte-PWA/tests      (depuis la racine du dépôt)
"""
import base64
import io
import json
import os
import unittest
from contextlib import redirect_stderr
from unittest import mock

from test_echange import DATA, PHOTO, Echange, comptes, lire, photo_des_donnees  # avant tout import du serveur
import echange  # noqa: E402
import medias  # noqa: E402
import relais  # noqa: E402
import repartition  # noqa: E402
import stockage  # noqa: E402
from app import application  # noqa: E402
from requetes import Refus  # noqa: E402

PARTAGE = {"id": "12345678", "actif": True, "proprietaires": {"tournois": "local"}}
SCORES = {"guilty-gear": {"joueurs": ["Bob"], "resultats": {"jeu": {"Bob": 12}}}}


class Relais(Echange):
    # Les outils d'Echange (les deux serveurs, l'export), pas ses tests.
    def setUp(self):
        super().setUp()
        mock.patch.stopall()
        with self.sur("site"):
            self.poser("partage.json", PARTAGE)

    def prendre(self, nom="Bob"):
        return relais.donner(nom, {}.get)

    def deposer(self, paquet):
        return relais.deposer(stockage.lire_config(), {"paquet": paquet["paquet"]}, {})["pris"]

    def changer_le_site(self, titre="Changé", **autres):
        with self.sur("site"):
            self.poser("forum.json", {"sujets": [{"id": "11111111", "titre": titre, "auteur": "Bob", "cree_le": "2026-12-20T10:00:00", "images": [PHOTO]}]})
            for nom, contenu in autres.items():
                self.poser(nom + ".json", contenu)
            return self.prendre()

    def titre(self):
        return lire("forum.json")["sujets"][0]["titre"]

    # --- Ce qui passe ---

    def test_la_salle_suit_le_site_et_garde_ses_scores(self):
        self.aller()
        with self.sur("salle"):
            self.poser("tournois.json", SCORES)
        paquet = self.changer_le_site(comptes=comptes(Mathurin=True, Bob=False, Zoe=False))
        with self.sur("salle"):
            self.assertTrue(self.deposer(paquet))
            self.assertEqual((self.titre(), lire("tournois.json")), ("Changé", SCORES))
            self.assertIn("Zoe", lire("comptes.json"))
            self.assertEqual(lire("import.json")["exporte_le"], paquet["exporte_le"])
            self.assertFalse(self.deposer(paquet))   # le deuxième téléphone apporte le même

    def test_un_paquet_plus_ancien_ne_fait_rien(self):
        self.aller()
        vieux, recent = self.changer_le_site("Un"), self.changer_le_site("Deux")
        with self.sur("salle"):
            self.assertTrue(self.deposer(recent))
            self.assertFalse(self.deposer(vieux))
            self.assertEqual(self.titre(), "Deux")

    def test_un_export_a_la_main_plus_recent_l_emporte(self):
        self.aller()
        paquet = self.changer_le_site("Un")
        self.changer_le_site("Deux")
        self.aller()
        with self.sur("salle"):
            self.assertFalse(self.deposer(paquet))
            self.assertEqual(self.titre(), "Deux")

    def test_donnees_inchangees_meme_paquet(self):
        with self.sur("site"):
            premier = self.prendre()
            self.assertEqual(self.prendre(), premier)
            self.poser("forum.json", lire("forum.json"))   # réécrit à l'identique
            second = self.prendre()
            self.assertEqual((second["numero"], second["paquet"]), (premier["numero"], premier["paquet"]))
            self.assertEqual(second["signature"], relais.vue("Bob", {}, False)["relais"]["signature"])

    def test_le_partage_demarre_arrive_aussi_par_un_telephone(self):
        with self.sur("site"):
            (DATA / "partage.json").unlink()
        self.aller()
        paquet = self.changer_le_site(partage=PARTAGE)
        with self.sur("salle"):
            self.assertTrue(self.deposer(paquet))
            self.assertEqual(lire("partage.json"), PARTAGE)

    # --- Ce que le téléphone ne peut pas faire ---

    def test_le_telephone_ne_lit_ni_ne_change_le_paquet(self):
        self.aller()
        paquet = self.changer_le_site()
        octets = base64.b64decode(paquet["paquet"])
        for secret in (b"PK", b"comptes.json", b"Mathurin"):
            self.assertNotIn(secret, octets)
        with self.sur("site"):
            cle = lire("echange.json")["cle"]
            reponses = json.dumps([paquet, relais.vue("Mathurin", {}, True), echange.vue("Mathurin", {}, True)])
        self.assertNotIn(cle, reponses)
        with self.sur("salle"):
            self.assertNotIn(cle, json.dumps([relais.vue("Mathurin", {}, True), echange.vue("Mathurin", {}, True)]))
            avant = photo_des_donnees()
            touche = bytes([*octets[:-1], octets[-1] ^ 1])
            for faux in (touche, octets[:40], b"x" * 500):
                with self.assertRaisesRegex(Refus, "abîmé"):
                    self.deposer({"paquet": base64.b64encode(faux).decode()})
            for illisible in (None, "", "???", 3):
                with self.assertRaisesRegex(Refus, "illisible"):
                    self.deposer({"paquet": illisible})
            self.assertEqual(photo_des_donnees(), avant)

    def test_un_paquet_d_un_autre_site_est_refuse(self):
        self.aller()
        with self.sur("essai"):
            self.poser("comptes.json", comptes(Mathurin=True))
            autre = self.prendre("Mathurin")
        with self.sur("salle"), self.assertRaisesRegex(Refus, "bon site"):
            self.deposer(autre)

    def test_seul_l_export_du_site_porte_la_cle(self):
        self.aller()
        with self.sur("salle"):
            self.assertNotIn(lire("relais.json")["cle"].encode(), self.exporter())
            self.assertNotIn("cle", lire("echange.json"))

    def test_qui_emporte(self):
        with self.sur("site"):
            self.poser("partage.json", {**PARTAGE, "actif": False})
            with self.assertRaises(Refus):
                self.prendre("Bob")
            self.assertNotIn("relais", relais.vue("Bob", {}, False))
            self.assertTrue(self.prendre("Mathurin")["paquet"])   # le staff, pour essayer avant le séjour

    def test_chaque_action_est_du_bon_cote(self):
        self.aller()
        paquet = self.changer_le_site()
        with self.sur("site"), self.assertRaisesRegex(Refus, "à la salle"):
            self.deposer(paquet)
        with self.sur("salle"), self.assertRaises(Refus):
            self.prendre("Mathurin")

    def test_sans_premier_chargement_la_salle_ne_prend_rien(self):
        with self.sur("site"):
            paquet = self.prendre()
        with self.sur("salle"), self.assertRaisesRegex(Refus, "à la main"):
            self.deposer(paquet)

    # --- Quand il faut s'arrêter ---

    def test_un_partage_arrete_ou_redemarre_attend_un_staff(self):
        self.aller()
        with self.sur("salle"):
            self.poser("tournois.json", SCORES)
        for partage in ({**PARTAGE, "actif": False}, {**PARTAGE, "id": "87654321"}):
            with self.sur("site"):
                self.poser("partage.json", partage)
                paquet = self.prendre("Mathurin")
            with self.sur("salle"):
                with self.assertRaisesRegex(Refus, "à la main"):
                    self.deposer(paquet)
                self.assertEqual(lire("tournois.json"), SCORES)
                self.assertFalse(self.deposer(paquet))   # pas réessayé par chaque téléphone
                self.assertIn("staff", relais.vue("Mathurin", {}, True)["echange"]["relais"]["echec"]["pourquoi"])

    def test_des_donnees_qui_font_planter_reviennent_en_arriere(self):
        self.aller()
        mauvais = self.changer_le_site(forum={"sujets": [3]})
        with self.sur("salle"), redirect_stderr(io.StringIO()):
            avant = {**photo_des_donnees(), "relais.json": None}
            with self.assertRaisesRegex(Refus, "remis comme avant"):
                self.deposer(mauvais)
            self.assertEqual({**photo_des_donnees(), "relais.json": None}, avant)
        bon = self.changer_le_site("Réparé")
        with self.sur("salle"):
            self.assertTrue(self.deposer(bon))
            self.assertIsNone(lire("relais.json")["echec"])

    def test_un_retour_en_arriere_n_est_pas_defait_par_un_telephone(self):
        self.aller()
        paquet = self.changer_le_site()
        with self.sur("salle"):
            self.deposer(paquet)
            echange.revenir(self.demande(sauvegarde=echange._liste_sauvegardes()[0]))
            self.assertEqual(self.titre(), "Plan")
            with self.assertRaisesRegex(Refus, "coupée"):
                self.deposer(paquet)
        self.aller()   # une base plus récente, à la main : ça reprend
        suivant = self.changer_le_site("Encore")
        with self.sur("salle"):
            self.assertTrue(self.deposer(suivant))

    def test_couper_puis_autoriser(self):
        self.aller()
        paquet = self.changer_le_site()
        with self.sur("salle"):
            with self.assertRaisesRegex(Refus, "staff"):
                relais.regler(self.demande("Bob", actif=False))
            relais.regler(self.demande(actif=False))
            with self.assertRaisesRegex(Refus, "coupée"):
                self.deposer(paquet)
        self.aller()   # coupé exprès : une base à la main n'y change rien
        with self.sur("salle"):
            self.assertIs(lire("relais.json")["coupe"], True)
            relais.regler(self.demande(actif=True))
        paquet = self.changer_le_site("Plus tard")
        with self.sur("site"):
            relais.regler(self.demande(actif=False))
            with self.assertRaises(Refus):
                self.prendre()
        with self.sur("salle"):
            self.assertTrue(self.deposer(paquet))

    def test_les_telephones_ne_chassent_pas_les_sauvegardes_a_la_main(self):
        self.aller()
        for i in range(5):
            paquet = self.changer_le_site(f"Titre {i}")
            with self.sur("salle"):
                self.deposer(paquet)
        with self.sur("salle"):
            autos = [lire(f"echange/sauvegardes/{s}/sauvegarde.json")["auto"] for s in echange._liste_sauvegardes()]
            self.assertEqual(autos, [True] * echange.SAUVEGARDES_AUTO_MAX + [False])

    # --- Les photos ---

    def test_une_photo_vue_par_un_telephone_arrive_a_la_salle(self):
        self.aller()
        nouvelle, contenu = "d" * 16 + ".png", b"une photo"
        with self.sur("site"):
            (medias.MEDIAS / nouvelle).write_bytes(contenu)
        paquet = self.changer_le_site(depenses={"depenses": [], "photo": nouvelle})
        with self.sur("salle"):
            self.deposer(paquet)
            vue = relais.vue("Bob", {}, False)["relais"]
            self.assertEqual(len(vue["photos"]), 1)
            self.assertNotIn(nouvelle[:16], json.dumps(vue))   # le nom suffirait à l'ouvrir
            donner = lambda octets: relais.deposer_photo({}, {"octets": base64.b64encode(octets).decode()}, {})["prise"]  # noqa: E731
            self.assertFalse(donner(b"une autre"))
            self.assertTrue(donner(contenu))
            self.assertEqual((medias.MEDIAS / nouvelle).read_bytes(), contenu)
            self.assertFalse(donner(contenu))
            self.assertEqual(relais.vue("Bob", {}, False)["relais"]["photos"], [])

    # --- Par le vrai chemin ---

    def test_un_gros_paquet_passe_sans_compte(self):
        self.aller()
        with self.sur("site"):
            bruit = base64.b64encode(os.urandom(200_000)).decode()
        paquet = self.changer_le_site(depenses={"depenses": [], "bruit": bruit})
        self.assertGreater(paquet["octets"], 100_000)
        corps = json.dumps({"paquet": paquet["paquet"]}).encode()
        statuts = []
        with self.sur("salle"):
            reponse = b"".join(application({"REQUEST_METHOD": "POST", "PATH_INFO": "/api/relais/deposer", "CONTENT_LENGTH": str(len(corps)),
                                            "wsgi.input": io.BytesIO(corps), "HTTP_HOST": "la-groutte.fr"}, lambda s, e: statuts.append(s)))
            self.assertEqual((statuts, json.loads(reponse)), (["200 OK"], {"pris": True}))
            self.assertEqual(self.titre(), "Changé")


for _nom in [n for n in dir(Echange) if n.startswith("test_")]:   # déjà joués par test_echange.py
    if _nom not in Relais.__dict__:
        setattr(Relais, _nom, None)
del Echange   # sinon unittest les rejouerait ici

if __name__ == "__main__":
    unittest.main()
