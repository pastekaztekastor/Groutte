"""Tournois : rencontres, classements et actions du staff (serveur/competitions.py), sur un projet jetable.

    python3 -m unittest discover -s tests        (depuis Groutte-PWA/, avec le sous-module socle/)
"""
import io
import json
import shutil
import unittest
from itertools import combinations

from projet_jetable import RACINE  # avant tout import du serveur
from app import application  # noqa: E402
import comptes_donnees  # noqa: E402
import competitions  # noqa: E402
from requetes import Refus  # noqa: E402

GG, MULTI = "lebigtournoi-gg", "grouttemaxxing"


def requete(chemin, corps, jeton=""):
    donnees = json.dumps(corps).encode("utf-8")
    statuts = []
    reponse = b"".join(application({"REQUEST_METHOD": "POST", "PATH_INFO": chemin, "QUERY_STRING": "", "CONTENT_LENGTH": str(len(donnees)),
                                    "wsgi.input": io.BytesIO(donnees), "HTTP_HOST": "127.0.0.1", "HTTP_X_JETON": jeton,
                                    "REMOTE_ADDR": "192.0.2.1"}, lambda statut, entetes: statuts.append(int(statut.split()[0]))))
    return statuts[0], json.loads(reponse)


class Calculs(unittest.TestCase):
    def test_chacun_affronte_chacun_une_fois(self):
        for n in range(2, 13):
            joueurs = [f"J{i}" for i in range(n)]
            rondes = competitions.rondes(joueurs)
            jouees = sorted(tuple(sorted(p)) for r in rondes for p in r)
            self.assertEqual(jouees, sorted(tuple(sorted(p)) for p in combinations(joueurs, 2)))
            for r in rondes:
                noms = [x for p in r for x in p]
                self.assertEqual(len(noms), len(set(noms)))

    def test_huit_joueurs_font_28_matchs(self):
        rondes = competitions.rondes(list("ABCDEFGH"))
        self.assertEqual([len(r) for r in rondes], [4] * 7)

    def test_battre_un_joueur_rapporte_sa_valeur(self):
        match = lambda a, b, manches: {"a": a, "b": b, "manches": list(manches)}  # noqa: E731
        t = {"joueurs": ["Josh", "Elvis", "Zoé"], "valeurs": {"Elvis": 2},
             "matchs": [match("Josh", "Elvis", "abaa"), match("Elvis", "Zoé", "aaa"), match("Zoé", "Josh", "aab")]}
        lignes = {l["nom"]: l for l in competitions.classement_rondes(t, 3)}
        self.assertEqual((lignes["Josh"]["points"], lignes["Josh"]["victoires"], lignes["Josh"]["rang"]), (2, 1, 1))
        self.assertEqual((lignes["Elvis"]["points"], lignes["Elvis"]["defaites"], lignes["Elvis"]["rang"]), (1, 1, 2))
        self.assertEqual((lignes["Zoé"]["points"], lignes["Zoé"]["victoires"]), (0, 0))   # match en cours : ne compte pas

    def test_lecture_des_resultats(self):
        for texte, millis in (("12500", 12500000), ("12 500", 12500000), ("1:23,45", 83450), ("83.45", 83450), ("1:02:03", 3723000), ("0", 0)):
            self.assertEqual(competitions.lire_resultat(texte), millis, texte)
        for texte in ("abc", "1:75", "1:75:00", "-3", "1,2345", "1:2:3:4"):
            with self.assertRaises(Refus, msg=texte):
                competitions.lire_resultat(texte)

    def test_points_dans_les_deux_sens_et_ex_aequo(self):
        r = {n: {"millis": v} for n, v in (("A", 10), ("B", 20), ("C", 20), ("D", 30), ("E", 40))}
        points = lambda sens: {n: p["points"] for n, p in competitions.points_jeu(r, sens).items()}  # noqa: E731
        self.assertEqual(points("bas"), {"A": 3, "B": 2, "C": 2, "D": 0, "E": 0})
        self.assertEqual(points("haut"), {"E": 3, "D": 2, "B": 1, "C": 1, "A": 0})


class Actions(unittest.TestCase):
    def setUp(self):
        shutil.rmtree(RACINE / "data", ignore_errors=True)
        r = requete("/api/connexion", {"nom": "Mathurin", "code": "0000"})[1]
        requete("/api/code/changer", {"nom": "Mathurin", "code": "4321"}, r["jeton"])
        self.jetons = {"Mathurin": r["jeton"]}
        for nom in ("Josh", "Elvis", "Zoe"):
            self.jetons[nom] = requete("/api/inscription", {"nom": nom, "code": "1234"})[1]["jeton"]
            for t in (GG, MULTI):
                self.agir("inscription", nom, tournoi=t, inscrit=True)

    def agir(self, action, nom="Mathurin", attendu=200, **corps):
        statut, reponse = requete("/api/tournois/" + action, {"nom": nom, **corps}, self.jetons[nom])
        self.assertEqual(statut, attendu, reponse)
        return reponse

    def test_reserve_au_staff(self):
        for action in ("tirage", "valeur", "match", "sens", "resultat", "ajuster"):
            self.agir(action, "Josh", 403, tournoi=GG)

    def test_un_match_du_tirage_au_classement(self):
        c = self.agir("tirage", tournoi=GG)["competitions"][GG]
        self.assertEqual((len(c["matchs"]), sorted(c["joueurs"])), (3, ["Elvis", "Josh", "Zoe"]))
        m = c["matchs"][0]
        saisie = {"tournoi": GG, "match": m["id"], "perso_a": "sol-badguy", "perso_b": ""}
        self.agir("match", attendu=400, **saisie, manches=list("aaab"))   # une manche après la fin
        self.agir("match", attendu=400, **{**saisie, "perso_a": "pikachu"}, manches=[])
        self.agir("valeur", tournoi=GG, qui=m["b"], valeur=2)
        self.agir("valeur", attendu=400, tournoi=GG, qui=m["b"], valeur=-1)
        c = self.agir("match", **saisie, manches=list("aba"))["competitions"][GG]
        self.assertEqual(c["matchs"][0]["fini"], "")                       # en cours
        c = self.agir("match", **saisie, manches=list("abaa"))["competitions"][GG]
        self.assertTrue(c["matchs"][0]["fini"])
        self.assertEqual((c["classement"][0]["nom"], c["classement"][0]["points"]), (m["a"], 2))
        self.agir("tirage", attendu=400, tournoi=GG)                      # des résultats seraient perdus
        c = self.agir("tirage", tournoi=GG, effacer=True)["competitions"][GG]
        self.assertFalse(any(x["manches"] for x in c["matchs"]))

    def test_score_final_sans_ordre(self):
        """Le score noté d'un coup compte comme un match terminé, et l'appli sait que l'ordre des manches est inconnu."""
        m = self.agir("tirage", tournoi=GG)["competitions"][GG]["matchs"][0]
        saisie = {"tournoi": GG, "match": m["id"], "perso_a": "", "perso_b": "", "sans_ordre": True}
        c = self.agir("match", **saisie, manches=list("baaa"))["competitions"][GG]
        self.assertEqual((c["matchs"][0]["vainqueur"], c["matchs"][0]["sans_ordre"], c["classement"][0]["nom"]), ("a", True, m["a"]))
        c = self.agir("match", **saisie, manches=list("b"))["competitions"][GG]   # pas un score final
        self.assertEqual((c["matchs"][0]["vainqueur"], c["matchs"][0]["sans_ordre"], c["classement"][0]["points"]), ("", False, 0))

    def test_un_tirage_sans_heure_de_fin_se_lit_toujours(self):
        """Les tirages d'avant la page En direct n'ont pas « fini » dans leurs matchs."""
        self.agir("tirage", tournoi=GG)
        fichier = RACINE / "data" / "tournois.json"
        donnees = json.loads(fichier.read_text(encoding="utf-8"))
        for m in donnees[GG]["matchs"]:
            del m["fini"]
        donnees[GG]["matchs"][0]["manches"] = list("aaa")
        fichier.write_text(json.dumps(donnees), encoding="utf-8")
        saisie = {"tournoi": GG, "match": donnees[GG]["matchs"][1]["id"], "perso_a": "", "perso_b": ""}
        matchs = self.agir("match", **saisie, manches=list("bbb"))["competitions"][GG]["matchs"]
        self.assertEqual([bool(m["fini"]) for m in matchs], [False, True, False])

    def test_multijeux(self):
        jeu = {"tournoi": MULTI, "jeu": "delta"}
        for qui, valeur in (("Josh", "1:30"), ("Elvis", "85,2"), ("Zoe", "2:00")):
            c = self.agir("resultat", **jeu, qui=qui, valeur=valeur)["competitions"][MULTI]
        self.assertEqual([(l["nom"], l["points"]) for l in c["classement"]], [("Elvis", 3), ("Josh", 2), ("Zoe", 1)])
        c = self.agir("sens", **jeu, sens="haut")["competitions"][MULTI]
        self.assertEqual(c["classement"][0]["nom"], "Zoe")
        c = self.agir("ajuster", tournoi=MULTI, qui="Josh", delta=-1)["competitions"][MULTI]
        self.assertEqual([l["points"] for l in c["classement"] if l["nom"] == "Josh"], [1])
        c = self.agir("resultat", **jeu, qui="Zoe", valeur="")["competitions"][MULTI]
        self.assertNotIn("Zoe", c["jeux"]["delta"]["resultats"])
        self.agir("resultat", attendu=400, **jeu, qui="Mathurin", valeur="3")   # pas inscrit
        self.agir("resultat", attendu=400, **jeu, qui="Zoe", valeur="vite")

    def test_renommer_un_joueur(self):
        self.agir("tirage", tournoi=GG)
        self.agir("resultat", tournoi=MULTI, jeu="delta", qui="Josh", valeur="12")
        competitions.renommer("Josh", "Joshua B")
        donnees = json.loads((RACINE / "data" / "tournois.json").read_text(encoding="utf-8"))
        self.assertNotIn('"Josh"', json.dumps(donnees))
        self.assertIn("Joshua B", donnees[MULTI]["resultats"]["delta"])
        self.assertIn(competitions.renommer, comptes_donnees.RENOMMAGES)


if __name__ == "__main__":
    unittest.main()
