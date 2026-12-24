"""La relecture d'un ticket : les articles gardés à la lecture, puis reclassés un par un par l'auteur.

    python3 -m unittest discover -s Groutte-PWA/tests      (depuis la racine du dépôt)

Tout se passe dans un dossier temporaire : jamais sur data/. Aucun appel à un LLM.
"""
import json
import shutil
import unittest
from types import SimpleNamespace

from projet_jetable import RACINE  # avant tout import du serveur
import comptes_donnees as cd  # noqa: E402
import compta  # noqa: E402
import depenses  # noqa: E402
import llm  # noqa: E402
import stockage  # noqa: E402
from donnees import DEPENSES  # noqa: E402
from requetes import Refus  # noqa: E402

if RACINE.resolve() not in stockage.DOSSIER_DONNEES.resolve().parents:
    raise RuntimeError(f"les tests écriraient dans {stockage.DOSSIER_DONNEES}")

REPONSE = {"magasin": "Auchan", "date": "2026-11-01", "total": 6.88, "lignes": [
    {"libelle": "SACS  POUB", "montant": 2.2, "categorie": "alimentaire"},
    {"libelle": "NECTAR", "montant": 5.18, "categorie": "alimentaire"},
    {"libelle": "REMISE", "montant": -0.5, "categorie": "alimentaire"}]}


class RelectureTicket(unittest.TestCase):
    def setUp(self):
        shutil.rmtree(stockage.DOSSIER_DONNEES, ignore_errors=True)
        stockage.DOSSIER_DONNEES.mkdir(parents=True)
        self.config = {**stockage.lire_config(), "comptes": [{"nom": "Alice", "staff": True}, {"nom": "Bob", "staff": True}]}
        cd.assurer_comptes(self.config)
        ancien = depenses.notifier
        depenses.notifier = lambda *a, **k: None
        self.addCleanup(setattr, depenses, "notifier", ancien)
        self.lu = llm.interpreter(json.dumps(REPONSE), ["alimentaire", "non-gere"])
        brouillon = {"id": "d1", "auteur": "Alice", "date": "2026-12-29", "saisie": "2026-12-29T12:00:00", "motif": "", "montant": 0,
                     "mode": "communaute", "etat": "brouillon", "ticket": ""}
        stockage.ecrire_json(DEPENSES, {"depenses": [brouillon]})
        donnees = depenses.lire()
        llm.remplir_brouillon(donnees["depenses"][0], self.lu, llm.categories_proposees())
        stockage.ecrire_json(DEPENSES, donnees)

    def enregistrer(self, **corps):
        base = {"id": "d1", "motif": "Auchan", "montant": 688, "mode": "communaute", "lignes": [{"categorie": "alimentaire", "montant": 688}]}
        depenses.enregistrer(SimpleNamespace(config=self.config, corps={**base, **corps}, nom="Alice", staff=True))
        return self.depense()

    def depense(self):
        return depenses.lire()["depenses"][0]

    def vue(self, nom="Alice"):
        return depenses.vue(compta.Compta(self.config), nom, True)[0]

    def test_les_articles_sont_gardes_dans_l_ordre_du_ticket(self):
        self.assertEqual([(a["libelle"], a["montant"]) for a in self.depense()["articles"]],
                         [("SACS POUB", 220), ("NECTAR", 518), ("REMISE", -50)])
        self.assertEqual(self.depense()["lignes"][0]["montant"], 688)
        self.assertEqual(self.lu["ecart"], 0)

    def test_reclasser_un_article(self):
        articles = self.depense()["articles"]
        articles[0]["categorie"] = "non-gere"
        dep = self.enregistrer(articles=articles, lignes=[{"categorie": "non-gere", "montant": 220}, {"categorie": "alimentaire", "montant": 468}])
        self.assertEqual([a["categorie"] for a in dep["articles"]], ["non-gere", "alimentaire", "alimentaire"])

    def test_une_page_pas_a_jour_ne_perd_pas_les_articles(self):
        self.assertEqual(len(self.enregistrer()["articles"]), 3)

    def test_une_categorie_effacee_devient_non_geree(self):
        self.assertEqual(self.enregistrer(articles=[{"libelle": "x", "montant": 1, "categorie": "partie"}])["articles"][0]["categorie"], "non-gere")

    def test_articles_mal_formes_refuses(self):
        for articles in ("x", [1], [{"libelle": "x", "montant": 1.5, "categorie": "alimentaire"}],
                         [{"libelle": "x", "montant": 1, "categorie": "alimentaire"}] * (depenses.MAX_ARTICLES + 1)):
            with self.assertRaises(Refus):
                self.enregistrer(articles=articles)

    def test_les_articles_ne_partent_qu_avec_un_brouillon(self):
        self.assertEqual(len(self.vue()["articles"]), 3)
        self.enregistrer(envoyer=True, lignes=[{"categorie": "non-gere", "montant": 688}])   # sans présence, seul Non géré s'envoie
        self.assertNotIn("articles", self.vue())


if __name__ == "__main__":
    unittest.main()
