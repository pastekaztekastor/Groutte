"""Supprimer une dépense validée : les droits, les soldes, les grâces, les remboursements, la photo, le journal.

    python3 -m unittest discover -s Groutte-PWA/tests      (depuis la racine du dépôt)

Tout se passe dans un dossier temporaire : jamais sur data/. Aucune notification ne part (elles sont notées ici).
"""
import os
import shutil
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

APPLI = Path(__file__).resolve().parent.parent
SOCLE = APPLI / "socle" / "serveur"
if not SOCLE.is_dir():
    raise unittest.SkipTest("le socle est absent : git submodule update --init Groutte-PWA/socle")

# Avant tout import du serveur : ses chemins (data/, reglages/) se calculent à partir de ce dossier.
RACINE = Path(tempfile.mkdtemp(prefix="groutte-tests-"))
unittest.addModuleCleanup(shutil.rmtree, RACINE, ignore_errors=True)
shutil.copytree(APPLI / "reglages", RACINE / "reglages")
os.environ["APPLI_RACINE"] = str(RACINE)
sys.path[:0] = [str(SOCLE), str(APPLI / "serveur")]

import comptes_donnees as cd  # noqa: E402
import compta  # noqa: E402
import depenses  # noqa: E402
import medias  # noqa: E402
import mes_comptes  # noqa: E402
import stockage  # noqa: E402
import suivi  # noqa: E402
from donnees import DEPENSES, REGLAGES_COMPTA, REMBOURSEMENTS  # noqa: E402
from requetes import Refus, interdit  # noqa: E402

if RACINE.resolve() not in stockage.DOSSIER_DONNEES.resolve().parents:
    raise RuntimeError(f"les tests écriraient dans {stockage.DOSSIER_DONNEES}")

VALIDEE_LE, APRES = "2026-12-29T12:00:00", "2026-12-30T12:00:00"
PHOTO, APERCU = "0123456789abcdef.jpg", "0123456789abcdef-a.jpg"


class SupprimerDepense(unittest.TestCase):
    """Alice (staff) a payé 30 € pour Alice, Bob et Chloé : Bob et Chloé lui doivent 10 € chacun."""

    def setUp(self):
        shutil.rmtree(stockage.DOSSIER_DONNEES, ignore_errors=True)
        medias.MEDIAS.mkdir(parents=True)
        self.config = {**stockage.lire_config(), "comptes": [
            {"nom": "Alice", "staff": True}, {"nom": "Zoé", "staff": True}, {"nom": "Bob"}, {"nom": "Chloé"}]}
        cd.assurer_comptes(self.config)
        self.notifs = []
        for module in (depenses, suivi, mes_comptes):
            ancien = module.notifier
            module.notifier = lambda *a, **k: self.notifs.append((a, k))
            self.addCleanup(setattr, module, "notifier", ancien)
        stockage.ecrire_json(DEPENSES, {"depenses": [self.depense("d1", 3000)]})

    def depense(self, ident, montant, **champs):
        parts = {n: montant // 3 for n in ("Alice", "Bob", "Chloé")}
        return {"id": ident, "auteur": "Alice", "date": "2026-12-29", "saisie": VALIDEE_LE, "motif": "Courses", "montant": montant,
                "mode": "egales", "concernes": list(parts), "lignes": [], "parts": parts, "etat": "validee",
                "valide_le": VALIDEE_LE, "ticket": "", **champs}

    def demande(self, nom, **corps):
        staff = cd.est_staff(self.config, nom)

        def exiger_staff():
            if not staff:
                raise interdit("réservé au staff")
        return SimpleNamespace(config=self.config, corps=corps, nom=nom, staff=staff, exiger_staff=exiger_staff)

    def supprimer(self, nom="Zoé", ident="d1", confirmation=3000, **corps):
        depenses.supprimer_validee(self.demande(nom, id=ident, confirmation=confirmation, **corps))

    def transfert(self, de, a, montant, genre="remboursement", le=APRES, etat="confirme", **champs):
        donnees = mes_comptes.lire()
        donnees["remboursements"].append({"id": stockage.nouvel_id(), "de": de, "a": a, "montant": montant, "quand": le, "le": le,
                                          "type": genre, "etat": etat, "rappel": "", **champs})
        stockage.ecrire_json(REMBOURSEMENTS, donnees)

    def soldes(self):
        return {n: s for n, s in compta.Compta(self.config).soldes().items() if s}

    def refuse(self, extrait, **arguments):
        avant = DEPENSES.read_text(encoding="utf-8")
        with self.assertRaisesRegex(Refus, extrait):
            self.supprimer(**arguments)
        self.assertEqual(DEPENSES.read_text(encoding="utf-8"), avant)

    # --- Les droits et les refus

    def test_refus(self):
        self.refuse("réservé au staff", nom="Bob")
        self.refuse("retape le montant exact", confirmation=2999)
        self.refuse("retape le montant exact", confirmation=None)
        self.refuse("introuvable", ident="inconnue")

    def test_refus_si_pas_validee(self):
        for etat in ("brouillon", "attente"):
            stockage.ecrire_json(DEPENSES, {"depenses": [self.depense("d1", 3000, etat=etat, parts={})]})
            self.refuse("pas validée")

    def test_refus_apres_la_cloture(self):
        stockage.ecrire_json(REGLAGES_COMPTA, {"cloture": "2027-01-04T10:00:00"})
        self.refuse("clôturés")
        self.assertNotIn("suppression", depenses.vue(compta.Compta(self.config), "Zoé", True)[0])

    def test_l_ancienne_route_refuse_toujours_une_validee(self):
        with self.assertRaisesRegex(Refus, "ne se retire pas"):
            depenses.supprimer(self.demande("Alice", id="d1"))

    # --- La suppression

    def test_soldes_photo_journal_et_notifications(self):
        stockage.ecrire_json(DEPENSES, {"depenses": [self.depense("d1", 3000, ticket=PHOTO), self.depense("d2", 600)]})
        for nom in (PHOTO, APERCU):
            (medias.MEDIAS / nom).write_bytes(b"image")
        self.assertEqual(self.soldes(), {"Alice": 2400, "Bob": -1200, "Chloé": -1200})
        self.supprimer(message="essai")
        self.assertEqual([x["id"] for x in depenses.lire()["depenses"]], ["d2"])
        self.assertEqual(self.soldes(), {"Alice": 400, "Bob": -200, "Chloé": -200})
        self.assertEqual(list(medias.MEDIAS.iterdir()), [])
        ligne = stockage.lire_json(stockage.JOURNAL, [])[0]
        self.assertEqual((ligne["par"], ligne["action"], ligne["qui"]), ("Zoé", "depense-supprimee", "Alice"))
        self.assertIn("essai", ligne["detail"])
        self.assertEqual([k["destinataires"] for _, k in self.notifs], [{"Alice"}, {"Bob"}, {"Chloé"}])
        self.assertTrue(all(a[1] is None for a, _ in self.notifs), "toujours reçue : pas de catégorie à couper")

    def test_dette_effacee_par_le_staff(self):
        suivi.effacer(self.demande("Zoé", de="Bob", a="Alice", cle="depense:d1", confirmation=1000))
        self.assertEqual(self.soldes(), {"Alice": 1000, "Chloé": -1000})
        self.supprimer()
        self.assertEqual(self.soldes(), {}, "Alice ne doit rien à Bob : aucun argent n'a circulé")
        grace = mes_comptes.lire()["remboursements"][0]
        self.assertEqual((grace["etat"], grace["montant"], grace["annule"]), ("annule", 0, 1000))

    def test_dette_effacee_sur_une_autre_depense(self):
        stockage.ecrire_json(DEPENSES, {"depenses": [self.depense("d1", 3000), self.depense("d2", 600)]})
        suivi.effacer(self.demande("Zoé", de="Bob", a="Alice", cle="depense:d2", confirmation=200))
        self.supprimer()
        self.assertEqual(self.soldes(), {"Alice": 200, "Chloé": -200})

    def test_remboursement_confirme_reste_du(self):
        self.transfert("Bob", "Alice", 1000)
        effets = depenses.vue(compta.Compta(self.config), "Zoé", True)[0]["suppression"]
        self.assertEqual(effets, [{"nom": "Bob", "graces": [], "a_rendre": 1000}])
        self.supprimer()
        self.assertEqual(self.soldes(), {"Alice": -1000, "Bob": 1000})
        self.assertEqual(compta.Compta(self.config).dettes(), {("Alice", "Bob"): 1000})
        # La sortie proposée si c'était un essai : une dette manuelle dans l'autre sens.
        suivi.creer_dette(self.demande("Zoé", de="Bob", a="Alice", montant=1000, message="essai", confirmation=1000))
        self.assertEqual(self.soldes(), {})

    def test_remboursement_et_grace_melanges(self):
        self.transfert("Bob", "Alice", 600)
        self.transfert("Bob", "Alice", 400, "grace")
        self.supprimer()
        self.assertEqual(self.soldes(), {"Alice": -600, "Bob": 600}, "seul l'argent versé est à rendre")

    def test_grace_annulee_en_partie(self):
        stockage.ecrire_json(DEPENSES, {"depenses": [self.depense("d1", 3000), self.depense("d2", 600)]})
        self.transfert("Bob", "Alice", 1200, "grace")
        self.supprimer()
        self.assertEqual(self.soldes(), {"Alice": 200, "Chloé": -200})
        grace = mes_comptes.lire()["remboursements"][0]
        self.assertEqual((grace["etat"], grace["montant"], grace["annule"]), ("confirme", 200, 1000))

    def test_grace_d_une_autre_dette_reste(self):
        stockage.ecrire_json(DEPENSES, {"depenses": [self.depense("d1", 3000), self.depense("d2", 600)]})
        self.transfert("Bob", "Alice", 200, "grace")
        self.supprimer()
        self.assertEqual(self.soldes(), {"Alice": 200, "Chloé": -200})

    def test_remboursement_en_attente_ne_bouge_pas(self):
        self.transfert("Bob", "Alice", 1000, etat="declare")
        self.supprimer()
        self.assertEqual(self.soldes(), {})
        self.assertEqual(mes_comptes.lire()["remboursements"][0]["etat"], "declare")

    def test_compte_desactive(self):
        suivi.effacer_compte(self.config, "Zoé", "Bob")
        self.supprimer()
        self.assertEqual(self.soldes(), {})

    def test_seul_le_staff_voit_les_effets(self):
        c = compta.Compta(self.config)
        self.assertNotIn("suppression", depenses.vue(c, "Bob", False)[0])
        self.assertEqual(depenses.vue(c, "Zoé", True)[0]["suppression"], [])


if __name__ == "__main__":
    unittest.main()
