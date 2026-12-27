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
import repartition  # noqa: E402
from requetes import Refus  # noqa: E402

GG, MULTI, DB = "lebigtournoi-gg", "grouttemaxxing", "kingoffighters"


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
        self.assertEqual(points("bas"), {"A": 5, "B": 4, "C": 4, "D": 2, "E": 1})
        self.assertEqual(points("haut"), {"E": 5, "D": 4, "B": 3, "C": 3, "A": 1})

    def test_le_premier_prend_autant_de_points_que_de_joueurs(self):
        """L'exemple de Mathurin : 8, 3 et 14 joueurs, donc 8, 3 et 14 points au premier."""
        for n in (8, 3, 14):
            r = {f"J{i}": {"millis": i} for i in range(n)}
            self.assertEqual([p["points"] for p in competitions.points_jeu(r, "bas").values()], list(range(n, 0, -1)))

    def test_elo(self):
        duel = lambda gagnant, perdant: {"gagnant": gagnant, "perdant": perdant}  # noqa: E731
        lire = lambda duels: [(l["id"], l["elo"], l["rang"]) for l in competitions.classement_elo(duels)]  # noqa: E731
        self.assertEqual(lire([duel("A", "B")]), [("A", 1016, 1), ("B", 984, 2)])
        self.assertEqual(lire([duel("A", "B"), duel("C", "D")]), [("A", 1016, 1), ("C", 1016, 1), ("B", 984, 3), ("D", 984, 3)])
        # Battre A, déjà gagnant, rapporte plus que battre un débutant.
        self.assertEqual(lire([duel("A", "B"), duel("C", "A")])[0], ("C", 1017, 1))

    def test_par_equipe_on_compte_les_personnes(self):
        t = {"equipes": {"foot": [{"id": "e1", "nom": "", "membres": ["A", "B", "C"]}, {"id": "e2", "nom": "Duo", "membres": ["D", "E"]},
                                  {"id": "e3", "nom": "Banc", "membres": ["F"]}]},
             "duels": {"foot": [{"id": "m", "gagnant": "e2", "perdant": "e1"}]}}
        d = competitions.detail_jeu(t, {"id": "foot", "mode": "equipe"})
        self.assertEqual({n: r["points"] for n, r in d["resultats"].items()}, {"D": 5, "E": 5, "A": 4, "B": 4, "C": 4})   # F n'a pas joué
        self.assertEqual([l["nom"] for l in d["classement"]], ["Duo", "A, B et C"])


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
        for action in ("tirage", "valeur", "match", "sens", "resultat", "ajuster", "jeu", "jeu-retirer", "equipe", "equipe-retirer", "duel", "duel-retirer"):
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

    def ajouter_jeu(self, titre, mode, **corps):
        etat = self.agir("jeu", tournoi=MULTI, titre=titre, mode=mode, **corps)
        return next(j["id"] for t in etat["tournois"] if t["id"] == MULTI for j in t["jeux"] if j["nom"] == titre)

    def test_ajouter_modifier_et_retirer_un_jeu(self):
        jeux = lambda etat, cle="jeux": [j["nom"] for t in etat["tournois"] if t["id"] == MULTI for j in t[cle]]  # noqa: E731
        ident = self.ajouter_jeu("Tétris", "score", sens="haut")
        self.agir("jeu", attendu=400, tournoi=MULTI, titre="tétris", mode="score")
        self.agir("jeu", attendu=400, tournoi=MULTI, titre="", mode="score")
        self.agir("jeu", attendu=400, tournoi=MULTI, titre="Autre", mode="belote")
        self.agir("jeu", attendu=400, tournoi=MULTI, titre="Autre", mode="score", steam="javascript:alert(1)")
        self.agir("resultat", tournoi=MULTI, jeu=ident, qui="Josh", valeur="10")
        self.agir("duel", attendu=400, tournoi=MULTI, jeu=ident, gagnant="Josh", perdant="Zoe")   # pas ce mode
        self.agir("jeu", attendu=400, tournoi=MULTI, jeu=ident, titre="Tétris", mode="duel")      # déjà joué
        etat = self.agir("jeu", tournoi=MULTI, jeu=ident, titre="Tetris 99", mode="score", sens="haut")
        self.assertEqual(etat["competitions"][MULTI]["jeux"][ident]["resultats"]["Josh"]["points"], 1)
        etat = self.agir("jeu-retirer", tournoi=MULTI, jeu=ident)
        self.assertEqual((jeux(etat, "retires"), etat["competitions"][MULTI]["classement"][0]["points"]), (["Tetris 99"], 0))
        etat = self.agir("jeu-retirer", tournoi=MULTI, jeu=ident, remettre=True)
        self.assertEqual((jeux(etat, "retires"), etat["competitions"][MULTI]["classement"][0]["points"]), ([], 1))
        # Un jeu du dépôt se retire aussi ; un jeu ajouté et jamais joué disparaît pour de bon.
        self.assertEqual(jeux(self.agir("jeu-retirer", tournoi=MULTI, jeu="delta"), "retires"), ["Delta"])
        etat = self.agir("jeu-retirer", tournoi=MULTI, jeu=self.ajouter_jeu("Erreur", "duel"))
        self.assertNotIn("Erreur", jeux(etat) + jeux(etat, "retires"))

    def test_un_contre_un(self):
        jeu = {"tournoi": MULTI, "jeu": self.ajouter_jeu("Tekken", "duel")}
        self.agir("duel", attendu=400, **jeu, gagnant="Josh", perdant="Josh")
        self.agir("duel", attendu=400, **jeu, gagnant="Josh", perdant="Mathurin")   # pas inscrit
        self.agir("duel", **jeu, gagnant="Josh", perdant="Elvis")
        c = self.agir("duel", **jeu, gagnant="Zoe", perdant="Josh")["competitions"][MULTI]
        d = c["jeux"][jeu["jeu"]]
        self.assertEqual({n: r["points"] for n, r in d["resultats"].items()}, {"Zoe": 3, "Josh": 2, "Elvis": 1})
        premier = d["duels"][0]["id"]
        d = self.agir("duel", **jeu, duel=premier, gagnant="Elvis", perdant="Josh")["competitions"][MULTI]["jeux"][jeu["jeu"]]
        self.assertEqual((d["duels"][0]["id"], d["duels"][0]["gagnant"], len(d["duels"])), (premier, "Elvis", 2))
        self.agir("inscription", "Zoe", tournoi=MULTI, inscrit=False)
        c = self.agir("duel-retirer", **jeu, duel=premier)["competitions"][MULTI]
        self.assertIn("Zoe", c["joueurs"])   # désinscrite, elle garde ses matchs
        self.assertEqual(len(c["jeux"][jeu["jeu"]]["duels"]), 1)

    def test_par_equipe(self):
        jeu = {"tournoi": MULTI, "jeu": self.ajouter_jeu("Babyfoot", "equipe")}
        self.agir("equipe", **jeu, titre="", membres=["Josh", "Elvis"])
        self.agir("equipe", attendu=400, **jeu, titre="Solo", membres=["Zoe", "Josh"])   # Josh est déjà pris
        self.agir("equipe", attendu=400, **jeu, titre="Vide", membres=[])
        d = self.agir("equipe", **jeu, titre="Solo", membres=["Zoe"])["competitions"][MULTI]["jeux"][jeu["jeu"]]
        a, b = (e["id"] for e in d["equipes"])
        c = self.agir("duel", **jeu, gagnant=a, perdant=b)["competitions"][MULTI]
        self.assertEqual([(l["nom"], l["points"]) for l in c["classement"]], [("Elvis", 3), ("Josh", 3), ("Zoe", 2)])
        self.agir("equipe-retirer", attendu=400, **jeu, equipe=a)
        d = self.agir("equipe", **jeu, equipe=a, titre="Duo", membres=["Elvis"])["competitions"][MULTI]["jeux"][jeu["jeu"]]
        self.assertEqual({n: r["points"] for n, r in d["resultats"].items()}, {"Elvis": 2, "Zoe": 1})

    def test_renommer_dans_les_matchs_et_les_equipes(self):
        duel, equipe = self.ajouter_jeu("Tekken", "duel"), self.ajouter_jeu("Babyfoot", "equipe")
        self.agir("duel", tournoi=MULTI, jeu=duel, gagnant="Josh", perdant="Elvis")
        self.agir("equipe", tournoi=MULTI, jeu=equipe, titre="", membres=["Josh", "Zoe"])
        fichier = RACINE / "data" / "tournois.json"
        cites = repartition.noms_cites({"tournois.json": json.loads(fichier.read_text(encoding="utf-8"))})
        self.assertEqual(cites, {"Josh", "Elvis", "Zoe"})   # la salle ne doit pas ramener un nom inconnu du site
        competitions.renommer("Josh", "Joshua B")
        self.assertNotIn('"Josh"', fichier.read_text(encoding="utf-8"))

    def equipes_dragon_ball(self):
        """Deux équipes : Josh et Elvis (sans nom), et « Solo », Zoe."""
        for nom in ("Josh", "Elvis", "Zoe"):
            self.agir("inscription", nom, tournoi=DB, inscrit=True)
        self.agir("equipe", tournoi=DB, titre="", membres=["Josh", "Elvis"])
        return [e["id"] for e in self.agir("equipe", tournoi=DB, titre="Solo", membres=["Zoe"])["competitions"][DB]["equipes"]]

    def test_dragon_ball_se_joue_par_equipe(self):
        self.agir("tirage", attendu=400, tournoi=DB)   # pas d'équipes
        a, b = self.equipes_dragon_ball()
        self.agir("equipe", attendu=400, tournoi=DB, titre="Quatre", membres=["Josh", "Elvis", "Zoe", "Mathurin"])
        self.agir("equipe", attendu=400, tournoi=DB, titre="Intrus", membres=["Mathurin"])   # pas inscrit
        self.agir("equipe", attendu=400, tournoi=GG, titre="Duo", membres=["Josh"])          # Guilty Gear se joue seul
        c = self.agir("tirage", tournoi=DB)["competitions"][DB]
        m = c["matchs"][0]
        self.assertEqual((len(c["matchs"]), {m["a"], m["b"]}), (1, {"Elvis et Josh", "Solo"}))
        duo, solo = ("a", "b") if m["a"] == "Elvis et Josh" else ("b", "a")
        saisie = {"tournoi": DB, "match": m["id"], "manches": [duo] * 3, f"persos_{solo}": {}}
        self.agir("match", attendu=400, **saisie, **{f"persos_{duo}": {"Zoe": "db-goku"}})        # pas dans l'équipe
        self.agir("match", attendu=400, **saisie, **{f"persos_{duo}": {"Josh": "sol-badguy"}})    # un perso de Guilty Gear
        self.agir("valeur", tournoi=DB, qui=b, valeur=2)
        c = self.agir("match", **saisie, **{f"persos_{duo}": {"Josh": "db-goku", "Elvis": ""}})["competitions"][DB]
        self.assertEqual([(l["nom"], l["points"], l["membres"]) for l in c["classement"]], [("Elvis et Josh", 2, ["Elvis", "Josh"]), ("Solo", 0, ["Zoe"])])
        self.assertEqual(c["matchs"][0][f"persos_{duo}"], {"Josh": "db-goku"})
        c = self.agir("perso-prefere", tournoi=DB, qui="Zoe", perso="db-hit")["competitions"][DB]
        self.assertEqual(c["preferes"], {"Zoe": "db-hit"})

        # L'équipe est fixe dès qu'elle a joué ; son nom, lui, change encore.
        self.agir("equipe", attendu=400, tournoi=DB, equipe=a, titre="", membres=["Josh"])
        self.agir("equipe-retirer", attendu=400, tournoi=DB, equipe=a)
        c = self.agir("equipe", tournoi=DB, equipe=a, titre="Duo", membres=["Josh", "Elvis"])["competitions"][DB]
        self.assertEqual(c["classement"][0]["nom"], "Duo")

        # La salle ne cite que des personnes, et un renommage suit partout.
        fichier = RACINE / "data" / "tournois.json"
        self.assertEqual(repartition.noms_cites({"tournois.json": json.loads(fichier.read_text(encoding="utf-8"))}), {"Josh", "Elvis", "Zoe"})
        competitions.renommer("Josh", "Joshua B")
        self.assertNotIn('"Josh"', fichier.read_text(encoding="utf-8"))

    def test_retirer_une_equipe_garde_les_autres_rencontres(self):
        a, b = self.equipes_dragon_ball()
        self.agir("inscription", tournoi=DB, inscrit=True)
        c = self.agir("equipe", tournoi=DB, titre="Chef", membres=["Mathurin"])["competitions"][DB]
        self.assertEqual(len(self.agir("tirage", tournoi=DB)["competitions"][DB]["matchs"]), 3)
        c = self.agir("equipe-retirer", tournoi=DB, equipe=b)["competitions"][DB]
        self.assertEqual((len(c["matchs"]), c["sans_equipe"], bool(c["tirage"])), (1, ["Zoe"], True))
        c = self.agir("equipe-retirer", tournoi=DB, equipe=a)["competitions"][DB]
        self.assertEqual((c["matchs"], c["joueurs"], c["tirage"]), ([], [], ""))   # seule, elle n'affronte personne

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
