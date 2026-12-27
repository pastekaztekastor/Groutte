"""Le partage entre le site et la salle : qui peut modifier quoi, et ce que devient chaque base quand on les réunit.

    python3 -m unittest discover -s tests        (depuis Groutte-PWA/, avec le sous-module socle/)
"""
import copy
import io
import json
import shutil
import unittest
from unittest import mock

from projet_jetable import RACINE  # avant tout import du serveur
from app import application  # noqa: E402
import lieu  # noqa: E402
import mes_comptes  # noqa: E402
import repartition as r  # noqa: E402
import taches  # noqa: E402
from requetes import Refus  # noqa: E402
from routes import ROUTES  # noqa: E402

DATA = RACINE / "data"
DATES = {"arrivee": {"date": "2026-12-28", "creneau": "soir"}, "depart": {"date": "2026-12-30", "creneau": "midi"}}


def requete(chemin, corps, jeton="", parametres=""):
    donnees = json.dumps(corps).encode("utf-8")
    statuts = []
    reponse = b"".join(application({"REQUEST_METHOD": "POST", "PATH_INFO": chemin, "QUERY_STRING": parametres, "CONTENT_LENGTH": str(len(donnees)),
                                    "wsgi.input": io.BytesIO(donnees), "HTTP_HOST": "127.0.0.1", "HTTP_X_JETON": jeton,
                                    "REMOTE_ADDR": "192.0.2.1"}, lambda statut, entetes: statuts.append(int(statut.split()[0]))))
    return statuts[0], json.loads(reponse)


def lire_base():
    return {f: json.loads((DATA / f).read_text(encoding="utf-8")) for f in r.FICHIERS if (DATA / f).exists()}


class Droits(unittest.TestCase):
    def setUp(self):
        shutil.rmtree(DATA, ignore_errors=True)
        j = requete("/api/connexion", {"nom": "Mathurin", "code": "0000"})[1]["jeton"]
        requete("/api/code/changer", {"nom": "Mathurin", "code": "4321"}, j)
        self.jetons = {"Mathurin": j, "Josh": requete("/api/inscription", {"nom": "Josh", "code": "1234"})[1]["jeton"]}

    def agir(self, chemin, attendu=200, nom="Josh", **corps):
        statut, reponse = requete("/api/" + chemin, {"nom": nom, **corps}, self.jetons[nom])
        self.assertEqual(statut, attendu, (chemin, reponse))
        return reponse

    def en_salle(self):
        return mock.patch.object(lieu, "LOCAL", True)

    def test_toutes_les_actions_sont_rangees(self):
        for chemin in ROUTES:
            if not chemin.startswith(("/api/doc/", "/api/compte/")):   # Groutte n'a ni documentation ni comptes indépendants
                self.assertIsNotNone(r.domaines_de(chemin, {}), chemin)

    def test_sans_partage_le_site_garde_tous_ses_droits(self):
        self.assertTrue(all(r.modifiable(d) for d in r.DOMAINES))
        self.agir("presence", **DATES)
        self.agir("staff/renommer", nom="Mathurin", qui="Josh", nouveau="Barnabé")

    def test_seul_le_staff_demarre_et_seulement_sur_le_site(self):
        self.agir("partage/demarrer", 403)
        with self.en_salle():
            self.agir("partage/demarrer", 400, "Mathurin")

    def test_pendant_le_partage_chaque_cote_refuse_ce_qui_est_a_l_autre(self):
        self.agir("partage/demarrer", nom="Mathurin")
        salle = [("tournois/inscription", {"tournoi": "lebigtournoi-gg", "inscrit": True})]
        site = [("presence", DATES), ("profil", {"matelas": 1}), ("profil", {"prenom": "Josh"}), ("paiement", {"especes": True}), ("forum/sujet", {"titre": "Salut", "texte": "Hop"})]
        for chemin, corps in salle:
            self.assertIn("dans la salle", self.agir(chemin, 400, **corps)["erreur"])
        for chemin, corps in site[:-1]:
            self.agir(chemin, **corps)
        with self.en_salle():
            for chemin, corps in salle:
                self.agir(chemin, **corps)
            for chemin, corps in site:
                self.assertIn("sur le site", self.agir(chemin, 400, **corps)["erreur"])
            self.assertEqual(requete("/api/inscription", {"nom": "Zoe", "code": "1234"})[0], 400)
            self.agir("profil", guide_vu=True)
            self.agir("lu")
            self.agir("profil", 400, guide_vu=True, prenom="J")   # un seul champ de l'autre côté suffit
            self.assertEqual(requete("/api/televerser", {}, self.jetons["Josh"], "nom=Josh&type=fichier")[0], 400)
            self.agir("staff/renommer", 400, "Mathurin", qui="Josh", nouveau="Barnabé")
        self.agir("staff/renommer", 400, "Mathurin", qui="Josh", nouveau="Barnabé")

    def test_la_salle_chargee_sans_partage_ne_modifie_rien(self):
        with self.en_salle():
            self.agir("presence", **DATES)   # jamais chargée : pas bridée
            lieu.IMPORT.write_text("{}", encoding="utf-8")
            self.agir("presence", 400, **DATES)

    def test_la_salle_ne_confirme_pas_un_remboursement_d_office(self):
        self.agir("partage/demarrer", nom="Mathurin")
        with mock.patch.object(mes_comptes, "rappeler") as rappeler:
            with self.en_salle():
                taches.verifier({})
            rappeler.assert_not_called()
            (DATA / "taches.json").unlink(missing_ok=True)
            taches.verifier({})
            rappeler.assert_called_once()

    def test_changer_le_reglage_ne_touche_pas_un_partage_demarre(self):
        self.agir("partage/demarrer", nom="Mathurin")
        with mock.patch.object(r, "reglage", lambda: dict.fromkeys(r.DOMAINES, "site")):
            self.assertFalse(r.modifiable("tournois"))

    def test_un_partage_arrete_par_erreur_reprend_sauf_si_ca_a_bouge(self):
        self.agir("partage/demarrer", nom="Mathurin")
        ident = r.lire()["id"]
        self.agir("partage/arreter", nom="Mathurin")
        self.agir("profil", prenom="Josh")   # au site de toute façon
        self.assertTrue(self.agir("partage/demarrer", nom="Mathurin")["partage_repris"])
        self.assertEqual(r.lire()["id"], ident)
        self.agir("partage/arreter", nom="Mathurin")
        self.agir("tournois/inscription", tournoi="lebigtournoi-gg", inscrit=True)
        self.assertFalse(self.agir("partage/demarrer", nom="Mathurin")["partage_repris"])
        self.assertNotEqual(r.lire()["id"], ident)

    def test_la_base_de_la_salle_se_reprend_apres_un_partage_redemarre(self):
        self.agir("partage/demarrer", nom="Mathurin")
        with self.en_salle():
            self.agir("tournois/inscription", tournoi="lebigtournoi-gg", inscrit=True)
        salle = r.alleger(lire_base(), "local")
        self.agir("partage/arreter", nom="Mathurin")
        self.agir("tournois/inscription", tournoi="lebigtournoi-gg", inscrit=False)
        self.agir("partage/demarrer", nom="Mathurin")
        apres = r.fusionner(lire_base(), salle, "local")
        self.assertEqual(apres["profils.json"]["Josh"]["tournois"], ["lebigtournoi-gg"])
        self.assertEqual(apres["partage.json"]["id"], r.lire()["id"])
        salle["partage.json"]["id"] = "inconnu"
        with self.assertRaises(Refus):
            r.fusionner(lire_base(), salle, "local")

    def test_un_aller_retour_complet(self):
        self.agir("paiement", especes=True)
        self.agir("partage/demarrer", nom="Mathurin")
        self.agir("presence", **DATES)
        site = lire_base()
        with self.en_salle():
            self.agir("tournois/inscription", tournoi="lebigtournoi-gg", inscrit=True)
        envoi = r.alleger(lire_base(), "local")
        self.assertNotIn("comptes.json", envoi)
        self.assertNotIn("paiement", json.dumps(envoi))
        reuni = r.fusionner(site, envoi, "local")
        self.assertEqual(reuni["presences.json"]["Josh"]["arrivee"], DATES["arrivee"])
        self.assertEqual(reuni["profils.json"]["Josh"]["tournois"], ["lebigtournoi-gg"])
        self.assertEqual(reuni["profils.json"]["Josh"]["paiement"]["especes"], True)
        self.assertEqual(reuni["comptes.json"], site["comptes.json"])


def base(ident="p1", actif=True, **fichiers):
    return {"partage.json": {"id": ident, "actif": actif, "proprietaires": {"sejour": "local", "tournois": "local"}},
            "comptes.json": {"Bob": {}, "Eve": {}}, **{f.replace("_", "-") + ".json": c for f, c in fichiers.items()}}


class Reunir(unittest.TestCase):
    def setUp(self):
        self.site = base(profils={"Bob": {"prenom": "Bob", "tournois": ["a"], "matelas": 1, "categories": ["x"]}, "Eve": {"tournois": ["b"]}},
                         gite_salle={"plan": "neuf.png", "lits": [1], "limite_paiement": "2026-12-30"}, forum={"sujets": [1, 2]}, tournois={"gg": {"joueurs": ["Bob"]}})
        self.salle = base(profils={"Bob": {"prenom": "Vieux", "tournois": ["c"], "guide_vu": True}}, forum={"sujets": [1]},
                          gite_salle={"plan": "vieux.png", "lits": [1, 2], "limite_paiement": ""}, tournois={"gg": {"joueurs": ["Bob", "Eve"]}})

    def test_vers_le_site(self):
        avant = copy.deepcopy((self.site, self.salle))
        x = r.fusionner(self.site, r.alleger(self.salle, "local"), "local")
        self.assertEqual(x["profils.json"]["Bob"], {"prenom": "Bob", "categories": ["x"], "tournois": ["c"], "guide_vu": True})
        self.assertEqual(x["profils.json"]["Eve"], {"tournois": ["b"]})   # inconnue de la salle : elle garde tout
        self.assertEqual(x["gite-salle.json"], {"plan": "neuf.png", "limite_paiement": "2026-12-30", "lits": [1, 2]})
        self.assertEqual(x["forum.json"], self.site["forum.json"])
        self.assertEqual(x["tournois.json"], self.salle["tournois.json"])
        self.assertEqual((self.site, self.salle), avant)

    def test_vers_la_salle(self):
        x = r.fusionner(self.salle, self.site, "site")
        self.assertEqual(x["profils.json"]["Bob"], {"prenom": "Bob", "categories": ["x"], "tournois": ["c"], "guide_vu": True})
        self.assertEqual(x["gite-salle.json"], {"plan": "neuf.png", "limite_paiement": "2026-12-30", "lits": [1, 2]})
        self.assertEqual(x["forum.json"], self.site["forum.json"])
        self.assertEqual(x["tournois.json"], self.salle["tournois.json"])

    def test_un_nouveau_partage_remplace_tout_dans_la_salle(self):
        self.site["partage.json"]["id"] = "p2"
        x = r.fusionner(self.salle, self.site, "site")
        self.assertEqual(x["tournois.json"], self.site["tournois.json"])
        self.assertEqual(x["partage.json"]["id"], "p2")

    def test_le_site_refuse_ce_qui_n_est_pas_de_son_partage(self):
        for ici in (base("p2"), base(actif=False), {"comptes.json": {}}):
            with self.assertRaises(Refus):
                r.fusionner(ici, self.salle, "local")
        self.salle["tournois.json"]["gg"]["joueurs"].append("Renommé")
        with self.assertRaisesRegex(Refus, "Renommé"):
            r.fusionner(self.site, self.salle, "local")

    def test_un_fichier_absent_n_efface_rien(self):
        del self.salle["tournois.json"]
        self.assertEqual(r.fusionner(self.site, self.salle, "local")["tournois.json"], self.site["tournois.json"])


if __name__ == "__main__":
    unittest.main()
