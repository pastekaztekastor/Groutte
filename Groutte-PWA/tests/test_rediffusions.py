"""Tournois > Revoir les matchs : la vidéo et le début de chaque match (serveur/rediffusions.py), sur un projet jetable."""
import json
import shutil
import unittest
from unittest import mock

from projet_jetable import RACINE  # avant tout import du serveur
import depot  # noqa: E402
import rediffusions  # noqa: E402
import repartition  # noqa: E402
from test_competitions import GG, requete  # noqa: E402

FICHIERS = {i: {"id": i, "nom": f"{i}.mp4", "genre": genre, "adresse": f"depot/cle-{i}"} for i, genre in (("soiree", "video"), ("finale", "video"), ("photo", "image"))}


class Rediffusions(unittest.TestCase):
    def setUp(self):
        faux = mock.patch.object(depot, "fichier", FICHIERS.get)   # la dropbox a ses propres tests
        faux.start()
        self.addCleanup(faux.stop)
        shutil.rmtree(RACINE / "data", ignore_errors=True)
        jeton = requete("/api/connexion", {"nom": "Mathurin", "code": "0000"})[1]["jeton"]
        requete("/api/code/changer", {"nom": "Mathurin", "code": "4321"}, jeton)
        self.jetons = {"Mathurin": jeton}
        for nom in ("Josh", "Elvis", "Zoe"):
            self.jetons[nom] = requete("/api/inscription", {"nom": nom, "code": "1234"})[1]["jeton"]
            self.agir("tournois/inscription", nom, tournoi=GG, inscrit=True)
        self.matchs = [m["id"] for m in self.agir("tournois/tirage", tournoi=GG)["competitions"][GG]["matchs"]]

    def agir(self, action, nom="Mathurin", attendu=200, **corps):
        statut, reponse = requete("/api/" + action, {"nom": nom, **corps}, self.jetons[nom])
        self.assertEqual(statut, attendu, reponse)
        return reponse

    def rattacher(self, match, attendu=200, nom="Mathurin", **corps):
        return self.agir("rediffusions/match", nom, attendu, match=match, **corps).get("rediffusions")

    def test_une_soiree_pour_plusieurs_matchs(self):
        a, b, _ = self.matchs
        self.rattacher(a, fichier="soiree")
        vu = self.rattacher(b, fichier="soiree", debut=3723)
        self.assertEqual((vu[a]["debut"], vu[b]["debut"], vu[b]["adresse"]), (0, 3723, "depot/cle-soiree"))
        vu = self.rattacher(a, fichier="finale", debut=5)
        self.assertEqual((vu[a]["nom"], vu[b]["nom"]), ("finale.mp4", "soiree.mp4"))
        # Tout le monde voit les vidéos des matchs, et rien d'autre de la dropbox.
        self.assertEqual(self.agir("tournois/inscription", "Josh", tournoi=GG, inscrit=True)["rediffusions"], vu)
        self.assertEqual(list(self.rattacher(a, fichier="")), [b])

    def test_les_refus(self):
        m = self.matchs[0]
        self.rattacher(m, 403, "Josh", fichier="soiree")
        self.rattacher("inconnu", 404, fichier="soiree")
        self.rattacher([m], 404, fichier="soiree")
        for corps in ({"fichier": "efface"}, {"fichier": ["soiree"]}, {"fichier": "photo"}, {"fichier": "soiree", "debut": -1},
                      {"fichier": "soiree", "debut": "1:00"}, {"fichier": "soiree", "debut": True}):
            self.rattacher(m, 400, **corps)

    def test_reagir_et_commenter(self):
        m = self.matchs[0]
        avis = lambda action, nom="Josh", attendu=200, **c: self.agir("rediffusions/" + action, nom, attendu, match=m, **c).get("rediffusions", {}).get(m)  # noqa: E731
        avis("commenter", attendu=404, texte="Trop tôt", moment=5)   # pas encore de vidéo
        self.rattacher(m, fichier="soiree", debut=100)
        self.assertEqual(avis("reagir", reaction="XD")["reactions"], {"XD": ["Josh"]})
        self.assertEqual(avis("reagir", "Elvis", reaction="XD")["reactions"], {"XD": ["Josh", "Elvis"]})
        self.assertEqual(avis("reagir", reaction="XD")["reactions"], {"XD": ["Elvis"]})
        avis("reagir", attendu=400, reaction="<b>")
        for corps in ({"texte": "", "moment": 5}, {"texte": "a" * 501, "moment": 5}, {"texte": "a", "moment": "5"}, {"texte": "a"}, {"texte": "a", "moment": -1}):
            avis("commenter", attendu=400, **corps)
        c = avis("commenter", texte="Bien vu @Zoe", moment=130)["commentaires"][0]
        self.assertEqual((c["auteur"], c["texte"], c["moment"]), ("Josh", "Bien vu @Zoe", 130))
        pings = self.agir("tournois/inscription", "Zoe", tournoi=GG, inscrit=True)["pings"]
        self.assertTrue(any(p["lien"] == f"#tournoi-revoir/{GG}/{m}/130" for p in pings))
        # Une autre vidéo : le commentaire reste 30 secondes après le début du match.
        self.assertEqual(self.rattacher(m, fichier="finale", debut=0)[m]["commentaires"][0]["moment"], 30)
        self.agir("staff/renommer", qui="Josh", nouveau="Gaspard")
        vu = self.rattacher(m, fichier="finale", debut=0)[m]
        self.assertEqual(vu["commentaires"][0]["auteur"], "Gaspard")
        avis("supprimer", "Elvis", 403, commentaire=c["id"])
        self.assertEqual(avis("supprimer", "Mathurin", commentaire=c["id"])["commentaires"], [])
        avis("supprimer", "Mathurin", 404, commentaire=c["id"])

    def test_la_dropbox_garde_une_video_qui_sert(self):
        self.rattacher(self.matchs[0], fichier="soiree")
        self.assertEqual((rediffusions.utilisation("soiree"), rediffusions.utilisation("finale")), ("un match de Tournoi Guilty Gear", ""))
        # Un nouveau tirage efface les matchs : la vidéo n'est plus montrée, et peut partir.
        self.assertEqual(self.agir("tournois/tirage", tournoi=GG, effacer=True)["rediffusions"], {})
        self.assertEqual(rediffusions.utilisation("soiree"), "")

    def test_charger_la_base_de_la_salle_garde_les_videos(self):
        """Pendant le partage, le site peut noter des vidéos ; la base de la salle, chargée ensuite, ne les efface pas."""
        lire = lambda f: json.loads((RACINE / "data" / f).read_text(encoding="utf-8"))  # noqa: E731
        salle = lire("tournois.json")
        self.agir("partage/demarrer")
        self.rattacher(self.matchs[0], fichier="soiree", debut=10)
        salle[GG]["matchs"][0].update(manches=list("aaa"), fini="2026-12-29T22:00:00")
        ici = {f.name: lire(f.name) for f in (RACINE / "data").glob("*.json") if f.name in repartition.FICHIERS}
        ecrit = repartition.fusionner(ici, {"tournois.json": salle, "partage.json": lire("partage.json")}, repartition.LOCAL)
        self.assertNotIn("rediffusions.json", ecrit)
        (RACINE / "data" / "tournois.json").write_text(json.dumps(ecrit["tournois.json"]), encoding="utf-8")
        etat = self.rattacher(self.matchs[1], fichier="soiree")
        self.assertEqual(etat[self.matchs[0]]["debut"], 10)


if __name__ == "__main__":
    unittest.main()
