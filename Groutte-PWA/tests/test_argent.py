"""Argent, repas et dépenses vus par un plouc : un seul paiement par personne, un seul plat à table, pas de dépense pour soi seul.

    python3 -m unittest discover -s Groutte-PWA/tests      (depuis la racine du dépôt)

Tout se passe dans un dossier temporaire : jamais sur data/. Aucune notification ne part (elles sont notées ici).
"""
import shutil
import unittest
from types import SimpleNamespace

from projet_jetable import RACINE  # avant tout import du serveur
import argent  # noqa: E402
import comptes_donnees as cd  # noqa: E402
import compta  # noqa: E402
import depenses  # noqa: E402
import menu  # noqa: E402
import repas  # noqa: E402
import sejour  # noqa: E402
import stockage  # noqa: E402
from donnees import CREANCES, DEPENSES, GITE_SALLE, MENUS, PRESENCES, REMBOURSEMENTS  # noqa: E402
from requetes import Refus  # noqa: E402

if RACINE.resolve() not in stockage.DOSSIER_DONNEES.resolve().parents:
    raise RuntimeError(f"les tests écriraient dans {stockage.DOSSIER_DONNEES}")

SOIR = ("2026-12-30", "soir")


class Base(unittest.TestCase):
    """Alice héberge : gîte à 90 €, salle à 30 €, trois ploucs qui restent autant de nuits (30 € et 10 € chacun).
    Elle a aussi payé 15 € de courses à parts égales : Bob et Chloé lui doivent 5 € de plus."""

    def setUp(self):
        shutil.rmtree(stockage.DOSSIER_DONNEES, ignore_errors=True)
        stockage.DOSSIER_DONNEES.mkdir(parents=True)
        self.config = {**stockage.lire_config(), "comptes": [{"nom": "Alice", "staff": True}, {"nom": "Bob"}, {"nom": "Chloé"}]}
        cd.assurer_comptes(self.config)
        self.notifs = []
        for module in (argent, depenses, menu):
            self.remplacer(module, "notifier", lambda *a, **k: self.notifs.append((a, k)))
        self.remplacer(sejour, "commence", lambda *a: False)   # le test passe aussi après le séjour
        dates = {"arrivee": {"date": "2026-12-29", "creneau": "soir"}, "depart": {"date": "2027-01-01", "creneau": "midi"}}
        noms = ("Alice", "Bob", "Chloé")
        stockage.ecrire_json(PRESENCES, {n: dates for n in noms})
        lieu = lambda montant: {"montant": montant, "hebergeur": "Alice", "ouverture": "2026-12-01T12:00:00",  # noqa: E731
                                "instantane": {n: 3 for n in noms}}
        import gite_salle
        gs = gite_salle.lire()
        for quoi, montant in (("gite", 9000), ("salle", 3000)):
            gs[quoi].update(lieu(montant))
        stockage.ecrire_json(GITE_SALLE, gs)
        stockage.ecrire_json(DEPENSES, {"depenses": [{
            "id": "d1", "auteur": "Alice", "date": "2026-12-29", "saisie": "2026-12-29T12:00:00", "motif": "Courses", "montant": 1500,
            "mode": "egales", "concernes": list(noms), "lignes": [], "parts": {n: 500 for n in noms}, "etat": "validee",
            "valide_le": "2026-12-29T12:00:00", "ticket": ""}]})

    def remplacer(self, module, nom, valeur):
        self.addCleanup(setattr, module, nom, getattr(module, nom))
        setattr(module, nom, valeur)

    def demande(self, nom, **corps):
        return SimpleNamespace(config=self.config, corps=corps, nom=nom, staff=cd.est_staff(self.config, nom))

    def vue(self, nom):
        return argent.vue(nom, self.config, False)["argent"]


class Payer(Base):
    def lignes(self, nom):
        return [(x["nom"], x["montant"], [(l["quoi"], l["montant"]) for l in x["lignes"]]) for x in self.vue(nom)["a_payer"]]

    def declares(self):
        return sorted([(p["quoi"], p["montant"]) for p in stockage.lire_json(CREANCES, {}).get("paiements", [])]
                      + [("dettes", r["montant"]) for r in stockage.lire_json(REMBOURSEMENTS, {}).get("remboursements", [])])

    def test_une_seule_ligne_par_personne(self):
        self.assertEqual(self.lignes("Bob"), [("Alice", 4500, [("gite", 3000), ("salle", 1000), ("dettes", 500)])])
        self.assertEqual(self.lignes("Alice"), [])   # on ne se doit rien à soi-même

    def test_payer_et_confirmer_d_un_coup(self):
        argent.payer(self.demande("Bob", a="Alice", montant=4500))
        self.assertEqual(self.declares(), [("dettes", 500), ("gite", 3000), ("salle", 1000)])
        self.assertEqual(self.lignes("Bob"), [])
        self.assertEqual(self.vue("Bob")["attente"], [{"nom": "Alice", "montant": 4500}])
        (recu,) = self.vue("Alice")["a_confirmer"]
        self.assertEqual((recu["nom"], recu["montant"]), ("Bob", 4500))
        argent.confirmer(self.demande("Alice", lot=recu["lot"], recu=True))
        c = compta.Compta(self.config)
        self.assertEqual((c.reste("Bob", "gite"), c.reste("Bob", "salle"), c.dettes().get(("Bob", "Alice"), 0)), (0, 0, 0))
        self.assertEqual(self.vue("Alice")["a_confirmer"], [])
        with self.assertRaisesRegex(Refus, "déjà traité"):
            argent.confirmer(self.demande("Alice", lot=recu["lot"], recu=True))

    def test_un_paiement_partiel_va_au_gite_d_abord(self):
        argent.payer(self.demande("Bob", a="Alice", montant=3200))
        self.assertEqual(self.declares(), [("gite", 3000), ("salle", 200)])
        self.assertEqual(self.lignes("Bob"), [("Alice", 1300, [("salle", 800), ("dettes", 500)])])

    def test_le_surplus_va_sur_la_derniere_raison(self):
        argent.payer(self.demande("Bob", a="Alice", montant=5000))
        self.assertEqual(self.declares(), [("dettes", 1000), ("gite", 3000), ("salle", 1000)])

    def test_rien_recu_la_dette_revient(self):
        argent.payer(self.demande("Bob", a="Alice", montant=4500))
        argent.confirmer(self.demande("Alice", lot=self.vue("Alice")["a_confirmer"][0]["lot"], recu=False))
        self.assertEqual(self.lignes("Bob")[0][1], 4500)

    def test_seul_celui_qui_recoit_confirme(self):
        argent.payer(self.demande("Bob", a="Alice", montant=4500))
        lot = self.vue("Alice")["a_confirmer"][0]["lot"]
        for nom in ("Bob", "Chloé"):
            self.assertEqual(self.vue(nom)["a_confirmer"], [])
            with self.assertRaises(Refus):
                argent.confirmer(self.demande(nom, lot=lot, recu=True))

    def test_refus(self):
        with self.assertRaisesRegex(Refus, "rien à payer"):
            argent.payer(self.demande("Bob", a="Chloé", montant=100))
        for montant in (0, -100, "abc", None):
            with self.assertRaises(Refus, msg=montant):
                argent.payer(self.demande("Bob", a="Alice", montant=montant))
        self.assertEqual(self.declares(), [])

    def test_une_ancienne_declaration_sans_lot_se_confirme(self):
        stockage.ecrire_json(CREANCES, {"paiements": [{"id": "p1", "nom": "Bob", "quoi": "gite", "montant": 3000,
                                                       "quand": "2026-12-20T12:00:00", "etat": "declare", "par": "", "le": ""}], "reports": []})
        self.assertEqual(self.vue("Alice")["a_confirmer"][0]["lot"], "p1")
        argent.confirmer(self.demande("Alice", lot="p1", recu=True))
        self.assertEqual(compta.Compta(self.config).reste("Bob", "gite"), 0)


class Plats(Base):
    def poser_menus(self, *plats):
        stockage.ecrire_json(MENUS, {"menus": [{
            "id": p, "auteur": "Alice", "date": SOIR[0], "creneau": SOIR[1], "plat": p, "convient": [], "matos": "", "ingredients": "",
            "inscrits": [], "mouvements": [], "cree": f"2026-12-2{i}T12:00:00", "modifie": "", "modifie_par": ""} for i, p in enumerate(plats)]})

    def inscrits(self):
        return {m["plat"]: m["inscrits"] for m in menu.vue(compta.Compta(self.config))}

    def mange(self, nom):
        return SOIR in {tuple(x) for x in compta.Compta(self.config).repas_pris(nom)}

    def test_un_seul_plat_tous_les_mangeurs_en_mangent(self):
        self.poser_menus("Chili")
        self.assertEqual(self.inscrits(), {"Chili": ["Alice", "Bob", "Chloé"]})
        repas.cocher(self.demande("Bob", date=SOIR[0], creneau=SOIR[1], pris=False))
        self.assertEqual(self.inscrits(), {"Chili": ["Alice", "Chloé"]})
        repas.cocher(self.demande("Bob", date=SOIR[0], creneau=SOIR[1], pris=True))
        self.assertEqual(self.inscrits(), {"Chili": ["Alice", "Bob", "Chloé"]})

    def test_deux_plats_chacun_choisit(self):
        self.poser_menus("Chili", "Curry")
        self.assertEqual(self.inscrits(), {"Chili": [], "Curry": []})
        menu.manger(self.demande("Bob", id="Curry", mange=True))
        self.assertEqual(self.inscrits(), {"Chili": [], "Curry": ["Bob"]})
        self.assertTrue(self.mange("Bob"))
        menu.manger(self.demande("Bob", id="Curry", mange=False))
        self.assertFalse(self.mange("Bob"))


class DepenseSeul(Base):
    def test_moi_seul_est_refuse_sauf_pour_le_groupe(self):
        dep = {"id": "d2", "auteur": "Bob", "date": "2026-12-30", "motif": "Resto", "montant": 1200, "lignes": [], "ticket": ""}
        c = compta.Compta(self.config)
        with self.assertRaisesRegex(Refus, "il n'y a que toi"):
            depenses.verifier_envoi(c, {**dep, "mode": "egales", "concernes": ["Bob"]})
        with self.assertRaisesRegex(Refus, "il n'y a que toi"):
            depenses.verifier_envoi(c, {**dep, "mode": "exacts", "concernes": [], "lignes": [{"nom": "Bob", "montant": 1200}]})
        depenses.verifier_envoi(c, {**dep, "mode": "egales", "concernes": ["Bob", "Chloé"]})


if __name__ == "__main__":
    unittest.main()
