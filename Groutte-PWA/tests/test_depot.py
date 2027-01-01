"""Les dropbox : envoi par morceaux et reprise, droits, archive de « Tout télécharger », dossiers du staff."""
import errno
import io
import json
import shutil
import unittest
import zipfile
from unittest import mock
from urllib.parse import urlencode

import projet_jetable  # noqa: F401

import depot
from app import application
from stockage import DOSSIER_DONNEES

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 20


def appeler(methode, chemin, corps=b"", jeton="", plage="", **parametres):
    recu = {}
    if isinstance(corps, dict):
        corps = json.dumps(corps).encode()
    environ = {"REQUEST_METHOD": methode, "PATH_INFO": chemin, "QUERY_STRING": urlencode(parametres), "CONTENT_LENGTH": str(len(corps)),
               "wsgi.input": io.BytesIO(corps), "HTTP_HOST": "127.0.0.1", "HTTP_X_JETON": jeton, "HTTP_RANGE": plage, "REMOTE_ADDR": "192.0.2.1"}
    octets = b"".join(application(environ, lambda s, e: recu.update(statut=int(s.split()[0]), entetes=dict(e))))
    if recu["entetes"]["Content-Type"].startswith("application/json"):
        octets = json.loads(octets)
    return recu["statut"], octets


class Essai(unittest.TestCase):

    def setUp(self):
        for dossier in (DOSSIER_DONNEES, depot.DEPOT):
            shutil.rmtree(dossier, ignore_errors=True)
        self.jetons = {}
        for nom in ("Mathurin", "Paul", "Joshua"):   # Mathurin est staff (reglages/config.json)
            _, r = appeler("POST", "/api/connexion", {"nom": nom, "code": "0000"})
            self.jetons[nom] = r["jeton"]
            self.assertEqual(appeler("POST", "/api/code/changer", {"nom": nom, "code": "4321"}, r["jeton"])[0], 200)
        reduit = mock.patch.object(depot, "MORCEAU", 10)
        reduit.start()
        self.addCleanup(reduit.stop)
        self.addCleanup(shutil.rmtree, DOSSIER_DONNEES, True)

    def ouvrir(self, nom, fichier, contenu, espace="tous", **plus):
        return appeler("POST", "/api/depot/ouvrir", b"", self.jetons[nom], nom=nom, nom_fichier=fichier, octets=len(contenu), espace=espace, **plus)

    def morceau(self, nom, envoi, contenu, position):
        return appeler("POST", "/api/depot/morceau", contenu[position:position + 10], self.jetons[nom], nom=nom, envoi=envoi, position=position)

    def deposer(self, nom, fichier, contenu, espace="tous", **plus):
        statut, r = self.ouvrir(nom, fichier, contenu, espace, **plus)
        self.assertEqual(statut, 200, r)
        while "fini" not in r:
            envoi = r.get("envoi") or envoi
            statut, r = self.morceau(nom, envoi, contenu, r["recu"])
            self.assertEqual(statut, 200, r)
        return r["fini"]

    def agir(self, nom, route, **corps):
        return appeler("POST", "/api/depot/" + route, {"nom": nom, **corps}, self.jetons[nom])

    def lister(self, nom, espace="tous"):
        return appeler("GET", "/api/depot", b"", self.jetons[nom], nom=nom, espace=espace)

    def prendre(self, adresse, plage=""):
        chemin, requete = ("/" + adresse).split("?")
        return appeler("GET", chemin, plage=plage, **dict(x.split("=") for x in requete.split("&")))


class Envoyer(Essai):

    def test_le_fichier_arrive_entier(self):
        contenu = bytes(range(37))
        f = self.deposer("Paul", "vidéo du 31.MP4", contenu)
        self.assertEqual((f["genre"], f["par"], f["octets"], f["nom"]), ("video", "Paul", 37, "vidéo du 31.MP4"))
        self.assertEqual(self.prendre(f["adresse"]), (200, contenu))
        self.assertEqual(self.prendre(f["adresse"], "bytes=5-8"), (206, contenu[5:9]))
        self.assertEqual(list(depot.ENVOIS.iterdir()), [])

    def test_un_envoi_coupe_reprend(self):
        contenu = bytes(range(35))
        _, r = self.ouvrir("Paul", "a.mp4", contenu)
        self.morceau("Paul", r["envoi"], contenu, 0)
        self.assertEqual(self.lister("Paul")[1]["interrompus"][0]["recu"], 10)
        self.assertEqual(self.lister("Joshua")[1]["interrompus"], [])
        # Coupé en pleine écriture : des octets en trop sur le disque, que le suivi ne connaît pas.
        with open(depot.ENVOIS / f"{r['envoi']}.part", "ab") as part:
            part.write(b"xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx")
        _, encore = self.ouvrir("Paul", "a.mp4", contenu)
        self.assertEqual(encore, {"envoi": r["envoi"], "recu": 10})
        self.assertEqual(self.prendre(self.deposer("Paul", "a.mp4", contenu)["adresse"])[1], contenu)

    def test_une_reponse_perdue_ne_double_rien(self):
        contenu = bytes(range(15))
        _, r = self.ouvrir("Paul", "a.mp4", contenu)
        self.morceau("Paul", r["envoi"], contenu, 0)
        self.assertEqual(self.morceau("Paul", r["envoi"], contenu, 0)[1], {"recu": 10})
        fini = self.morceau("Paul", r["envoi"], contenu, 10)[1]["fini"]
        self.assertEqual(self.morceau("Paul", r["envoi"], contenu, 10)[1]["fini"], fini)   # la réponse du dernier, perdue
        self.assertEqual(len(self.lister("Paul")[1]["fichiers"]), 1)

    def test_le_meme_fichier_ne_part_pas_deux_fois(self):
        f = self.deposer("Paul", "a.jpg", b"12345")
        self.assertEqual(self.ouvrir("Paul", "a.jpg", b"12345")[1], {"fini": f, "deja": True})

    def test_ce_qui_est_refuse(self):
        self.assertEqual(self.ouvrir("Paul", "virus.html", b"12")[0], 400)
        self.assertEqual(self.ouvrir("Paul", "a.jpg", b"")[0], 400)
        self.assertEqual(self.ouvrir("Paul", "a.jpg", b"12", "staff")[0], 403)
        _, r = self.ouvrir("Paul", "a.jpg", b"12345")
        self.assertEqual(self.morceau("Joshua", r["envoi"], b"12345", 0)[0], 403)
        self.assertEqual(self.morceau("Paul", r["envoi"], b"123456", 0)[0], 400)
        self.assertEqual(self.morceau("Paul", "../../x", b"1", 0)[0], 404)
        self.assertEqual(appeler("POST", "/api/depot/ouvrir", b"", "faux", nom="Paul", nom_fichier="a.jpg", octets=1, espace="tous")[0], 401)

    def test_disque_plein_garde_ce_qui_est_arrive(self):
        contenu = bytes(range(15))
        _, r = self.ouvrir("Paul", "a.mp4", contenu)
        self.morceau("Paul", r["envoi"], contenu, 0)
        with mock.patch.object(depot.os, "fsync", side_effect=OSError(errno.EDQUOT, "quota")):
            self.assertEqual(self.morceau("Paul", r["envoi"], contenu, 10)[0], 507)
        self.assertEqual(self.ouvrir("Paul", "a.mp4", contenu)[1]["recu"], 10)
        self.assertEqual(self.prendre(self.deposer("Paul", "a.mp4", contenu)["adresse"])[1], contenu)

    def test_apercu(self):
        f = self.deposer("Paul", "a.jpg", b"12345")
        envoyer = lambda nom, corps: appeler("POST", "/api/depot/apercu", corps, self.jetons[nom], nom=nom, id=f["id"])  # noqa: E731
        self.assertEqual(envoyer("Joshua", PNG)[0], 403)
        self.assertEqual(envoyer("Paul", b"<script>")[0], 400)
        self.assertEqual(self.prendre(envoyer("Paul", PNG)[1]["fini"]["apercu"]), (200, PNG))


class Lire(Essai):

    def test_le_staff_seul_voit_les_fichiers_du_staff(self):
        f = self.deposer("Mathurin", "dj.wav", b"12345", "staff")
        self.assertEqual(self.lister("Paul", "staff")[0], 403)
        self.assertEqual(self.lister("Paul")[1]["fichiers"], [])
        etat = json.dumps(appeler("GET", "/api/etat", b"", self.jetons["Paul"], nom="Paul")[1])
        self.assertNotIn(f["adresse"].split("=")[1], etat)
        self.assertEqual(self.lister("Mathurin", "staff")[1]["fichiers"], [f])
        self.assertEqual(depot.fichier(f["id"]), f)
        self.assertIsNone(depot.fichier("00000000"))

    def test_une_cle_fausse_ne_donne_rien(self):
        self.deposer("Paul", "a.jpg", b"12345")
        for cle in ("", "0" * 32, "../depot.json"):
            self.assertEqual(appeler("GET", "/api/depot/fichier", cle=cle)[0], 404)
            self.assertEqual(appeler("GET", "/api/depot/lot", cle=cle)[0], 404)

    def test_une_page_web_se_telecharge_sans_s_ouvrir(self):
        f = self.deposer("Mathurin", "x.html", b"<script>", "staff")
        recu = {}
        list(application({"REQUEST_METHOD": "GET", "PATH_INFO": "/api/depot/fichier", "QUERY_STRING": f["adresse"].split("?")[1], "HTTP_HOST": "127.0.0.1"},
                         lambda s, e: recu.update(dict(e))))
        self.assertEqual(recu["Content-Type"], "application/octet-stream")
        self.assertTrue(recu["Content-Disposition"].startswith("attachment"))


class ToutTelecharger(Essai):

    def test_tout_sauf_les_miens(self):
        self.deposer("Paul", "IMG_1.jpg", b"paul un", date=1798675200000)
        self.deposer("Paul", "IMG_1.jpg", b"paul deux!", date=1798761600000)
        self.deposer("Mathurin", "été.mp4", b"m" * 25)
        self.deposer("Joshua", "moi.jpg", b"moi")
        self.deposer("Mathurin", "secret.wav", b"staff", "staff")
        self.deposer("Mathurin", "dj.jpg", b"staff", "staff")
        lot, = self.agir("Joshua", "lots")[1]["depot_lots"]
        statut, octets = self.prendre(lot["adresse"])
        with zipfile.ZipFile(io.BytesIO(octets)) as z:
            self.assertIsNone(z.testzip())
            self.assertEqual({n: z.read(n) for n in z.namelist()},
                             {"Paul/IMG_1.jpg": b"paul un", "Paul/IMG_1 (2).jpg": b"paul deux!", "Mathurin/été.mp4": b"m" * 25})
        # Coupé puis repris : les mêmes octets, même si une photo est arrivée entre-temps.
        self.deposer("Paul", "plus-tard.jpg", b"zzz")
        self.assertEqual(self.prendre(lot["adresse"], "bytes=40-")[1], octets[40:])

    def test_plusieurs_archives_et_un_fichier_enorme_seul(self):
        with mock.patch.object(depot, "LOT_MAX", 20):
            for i, n in enumerate((9, 9, 9, 30, 5)):
                self.deposer("Paul", f"{i}.mp4", b"x" * n, date=1798675200000 + i)
            lots = self.agir("Joshua", "lots")[1]["depot_lots"]
        self.assertEqual([(l["nombre"], l["octets"]) for l in lots], [(2, 18), (1, 9), (1, 30), (1, 5)])
        self.assertEqual(self.prendre(lots[2]["adresse"])[1], b"x" * 30)

    def test_rien_a_prendre(self):
        self.deposer("Paul", "a.jpg", b"1")
        self.assertEqual(self.agir("Paul", "lots")[1]["depot_lots"], [])

    def test_fichier_efface_depuis(self):
        f = self.deposer("Paul", "a.jpg", b"1")
        self.deposer("Paul", "b.jpg", b"2")
        lot, = self.agir("Joshua", "lots")[1]["depot_lots"]
        self.agir("Paul", "effacer", id=f["id"])
        self.assertEqual(self.prendre(lot["adresse"])[0], 410)


class Ranger(Essai):

    def test_effacer(self):
        f = self.deposer("Paul", "a.jpg", b"1")
        self.assertEqual(self.agir("Joshua", "effacer", id=f["id"])[0], 403)
        self.assertEqual(self.agir("Mathurin", "effacer", id=f["id"])[0], 200)
        self.assertEqual(self.prendre(f["adresse"])[0], 404)
        self.assertEqual([x.name for x in depot.DEPOT.iterdir() if x.is_file()], [])

    def test_un_fichier_utilise_ne_s_efface_pas(self):
        f = self.deposer("Mathurin", "a.wav", b"1", "staff")
        utilise = depot.utilisation(lambda ident: "le DJ set" if ident == f["id"] else "")
        self.addCleanup(depot.UTILISATIONS.remove, utilise)
        statut, r = self.agir("Mathurin", "effacer", id=f["id"])
        self.assertEqual(statut, 400)
        self.assertIn("le DJ set", r["erreur"])

    def test_dossiers(self):
        self.assertEqual(self.agir("Paul", "dossier/creer", libelle="DJ")[0], 403)
        self.assertEqual(self.agir("Mathurin", "dossier/creer", libelle="DJ")[0], 200)
        self.assertEqual(self.agir("Mathurin", "dossier/creer", libelle="dj")[0], 400)
        dj = self.lister("Mathurin", "staff")[1]["dossiers"][0]["id"]
        self.agir("Mathurin", "dossier/creer", libelle="Vidéo", parent=dj)
        f = self.deposer("Mathurin", "a.wav", b"1", "staff", dossier=dj)
        self.assertEqual(f["dossier"], dj)
        self.assertEqual(self.agir("Mathurin", "dossier/effacer", id=dj)[0], 400)
        self.agir("Mathurin", "ranger", ids=[f["id"]], dossier="")
        self.agir("Mathurin", "renommer", id=f["id"], libelle="Le set")
        self.assertEqual((depot.fichier(f["id"])["dossier"], depot.fichier(f["id"])["nom"]), ("", "Le set.wav"))
        video = next(x for x in self.lister("Mathurin", "staff")[1]["dossiers"] if x["parent"] == dj)["id"]
        self.assertEqual([self.agir("Mathurin", "dossier/effacer", id=i)[0] for i in (video, dj)], [200, 200])

    def test_renommer_un_compte(self):
        self.deposer("Paul", "a.jpg", b"1")
        statut, r = appeler("POST", "/api/staff/renommer", {"nom": "Mathurin", "qui": "Paul", "nouveau": "Paulo"}, self.jetons["Mathurin"])
        self.assertEqual(statut, 200, r)
        self.assertEqual(self.lister("Joshua")[1]["fichiers"][0]["par"], "Paulo")


if __name__ == "__main__":
    unittest.main()
