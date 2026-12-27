"""Exporter et charger la base : l'aller et le retour, ce qui est refusé, et le retour en arrière.

Deux serveurs dans un seul processus : chacun a son data/, mis en place le temps d'agir. La répartition est remplacée par
une table toute simple (la salle possède les tournois) : la vraie a ses propres tests.

    python3 -m unittest discover -s Groutte-PWA/tests      (depuis la racine du dépôt)
"""
import base64
import hashlib
import io
import json
import shutil
import unittest
import zipfile
from contextlib import contextmanager, redirect_stderr
from types import SimpleNamespace
from unittest import mock

from projet_jetable import RACINE  # avant tout import du serveur
import app  # noqa: E402,F401  (toute l'appli : l'état se recalcule après un chargement)
import acces  # noqa: E402
import comptes_donnees as cd  # noqa: E402
import echange  # noqa: E402
import lieu  # noqa: E402
import medias  # noqa: E402
import stockage  # noqa: E402
from requetes import Refus  # noqa: E402

DATA = stockage.DOSSIER_DONNEES
if RACINE.resolve() not in DATA.resolve().parents:
    raise RuntimeError(f"les tests écriraient dans {DATA}")

FICHIERS = ("comptes.json", "profils.json", "forum.json", "depenses.json", "tournois.json")
PHOTO, APERCU, ORPHELINE = "a" * 16 + ".png", "a" * 16 + "-a.jpg", "b" * 16 + ".png"
TRANSFERT = "c" * 16


def fusionner(ici, recu, origine):
    pris = ("tournois.json",) if origine == "local" else [n for n in FICHIERS if n != "tournois.json"]
    return {**ici, **{n: recu[n] for n in pris if n in recu}}


def alleger(donnees, origine):
    return donnees if origine == "site" else {"tournois.json": donnees.get("tournois.json", {})}


def lire(nom):
    return json.loads((DATA / nom).read_text(encoding="utf-8"))


def photo_des_donnees():
    """Les données, sauf la clé des notifications, que l'appli crée quand elle en a besoin."""
    return {f.name: f.read_bytes() for f in DATA.glob("*.json") if f.name != "vapid.json"}


def comptes(**staffs):
    vide = {"couleur": "", "roles": [], "muet": False, "desactive": False, "code": "", "code_provisoire": False, "cree": ""}
    return {nom: dict(vide, staff=staff) for nom, staff in staffs.items()}


class Echange(unittest.TestCase):
    def setUp(self):
        for cible, valeur in (("FICHIERS", FICHIERS), ("fusionner", fusionner), ("alleger", alleger)):
            remplace = mock.patch.object(echange.repartition, cible, valeur, create=True)
            remplace.start()
            self.addCleanup(remplace.stop)
        # Les codes de départ (config.json) se hachent lentement, exprès : ici, on ne se connecte pas.
        lent = mock.patch.object(cd, "hacher", lambda code: "")
        lent.start()
        self.addCleanup(lent.stop)
        for nom in ("site", "salle", "essai"):
            shutil.rmtree(RACINE / f"data-{nom}", ignore_errors=True)
        shutil.rmtree(DATA, ignore_errors=True)
        self.addCleanup(shutil.rmtree, DATA, True)
        with self.sur("site"):
            self.poser("comptes.json", comptes(Mathurin=True, Bob=False))
            self.poser("forum.json", {"sujets": [{"id": "11111111", "titre": "Plan", "auteur": "Bob", "cree_le": "2026-12-20T10:00:00",
                                                  "images": [PHOTO]}]})
            self.poser("tournois.json", {"guilty-gear": {"joueurs": ["Bob"]}})
            medias.MEDIAS.mkdir()
            for photo in (PHOTO, APERCU, ORPHELINE):
                (medias.MEDIAS / photo).write_bytes(photo.encode())
            (DATA / "acces.json").write_text('{"jetons": {"secret-du-site": "Bob"}}')
            (DATA / "abonnements.json").write_text('{"Bob": []}')

    @contextmanager
    def sur(self, nom):
        """Agir sur un des serveurs : « site », « salle », ou « essai » (un autre site en ligne)."""
        garde = RACINE / f"data-{nom}"
        garde.mkdir(exist_ok=True)
        garde.rename(DATA)
        try:
            with mock.patch.object(lieu, "LOCAL", nom == "salle"):
                yield
        finally:
            DATA.rename(garde)

    def poser(self, nom, contenu):
        stockage.ecrire_json(DATA / nom, contenu)

    def demande(self, nom="Mathurin", **corps):
        config = stockage.lire_config()

        def exiger_staff():
            if not cd.est_staff(config, nom):
                raise Refus("réservé au staff")
        return SimpleNamespace(nom=nom, corps=corps, config=config, jeton="le-mien", environ={"HTTP_HOST": "la-groutte.fr"},
                               exiger_staff=exiger_staff)

    def exporter(self):
        r = echange.preparer(self.demande())["echange_export"]
        parties = [echange.partie("Mathurin", {"id": r["id"], "rang": str(i)}.get)["octets"] for i in range(r["morceaux"])]
        octets = b"".join(map(base64.b64decode, parties))
        self.assertEqual(len(octets), r["octets"])
        return octets

    def envoyer(self, octets, pas=1000):
        medias.MEDIAS.mkdir(parents=True, exist_ok=True)
        for position in range(0, len(octets), pas):
            nom = f"{position:016x}.morceau"
            (medias.MEDIAS / nom).write_bytes(octets[position:position + pas])
            echange.morceau(self.demande(transfert=TRANSFERT, position=position, fichier=nom))
        self.assertEqual(list(medias.MEDIAS.glob("*.morceau")), [])

    def controler(self, octets, **corps):
        self.envoyer(octets)
        return echange.controler(self.demande(transfert=TRANSFERT, **corps))["echange_controle"]

    def charger(self, octets, **corps):
        self.envoyer(octets)
        echange.charger(self.demande(transfert=TRANSFERT, **corps))

    def aller(self):
        with self.sur("site"):
            base = self.exporter()
        with self.sur("salle"):
            self.charger(base)
        return base

    def refuse(self, octets, message):
        """Le fichier est refusé au contrôle et au chargement, et rien n'a bougé."""
        avant = photo_des_donnees()
        for action in (self.controler, self.charger):
            with self.assertRaisesRegex(Refus, message):
                action(octets)
        self.assertEqual(photo_des_donnees(), avant)

    # --- L'aller et le retour ---

    def test_aller_et_retour(self):
        self.aller()
        with self.sur("salle"):
            self.assertEqual(lire("forum.json")["sujets"][0]["titre"], "Plan")
            self.assertEqual((medias.MEDIAS / PHOTO).read_bytes(), PHOTO.encode())
            self.assertTrue((medias.MEDIAS / APERCU).is_file())
            self.assertTrue(lieu.donnees_du())
            self.poser("tournois.json", {"guilty-gear": {"joueurs": ["Bob", "Mathurin"]}})
            self.poser("forum.json", {"sujets": []})   # la salle ne possède pas le forum
            retour = self.exporter()
        with self.sur("site"):
            self.poser("depenses.json", {"depenses": []})
            resume = self.controler(retour)
            self.assertEqual([(l["quoi"], l["modifies"]) for l in resume["changements"]], [("Tournois", 1)])
            self.assertEqual(lire("tournois.json")["guilty-gear"]["joueurs"], ["Bob"])   # le contrôle ne change rien
            self.charger(retour)
            self.assertEqual(lire("tournois.json")["guilty-gear"]["joueurs"], ["Bob", "Mathurin"])
            self.assertEqual(len(lire("forum.json")["sujets"]), 1)
            self.assertIn("secret-du-site", lire("acces.json")["jetons"])
            self.assertEqual(lire("journal-staff.json")[0]["action"], "echange-charge")

    def test_ce_que_le_fichier_contient(self):
        with self.sur("site"):
            octets = self.exporter()
        noms = set(zipfile.ZipFile(io.BytesIO(octets)).namelist())
        self.assertEqual(noms, {"manifeste.json", "donnees/comptes.json", "donnees/forum.json", "donnees/tournois.json",
                                "medias/" + PHOTO, "medias/" + APERCU})
        self.assertNotIn(b"secret-du-site", octets)

    def test_un_second_aller_garde_ce_que_la_salle_possede(self):
        self.aller()
        with self.sur("salle"):
            self.poser("tournois.json", {"guilty-gear": {"joueurs": []}})
        self.aller()
        with self.sur("salle"):
            self.assertEqual(lire("tournois.json")["guilty-gear"]["joueurs"], [])

    def test_tout_remplacer_a_la_salle(self):
        self.aller()
        with self.sur("site"):
            base = self.exporter()
        with self.sur("salle"):
            self.poser("tournois.json", {"guilty-gear": {"joueurs": []}})
            self.poser("depenses.json", {"depenses": []})
            self.assertTrue(self.controler(base, remplacer=True)["complet"])
            self.charger(base, remplacer=True)
            self.assertEqual(lire("tournois.json")["guilty-gear"]["joueurs"], ["Bob"])
            self.assertFalse((DATA / "depenses.json").exists())

    def test_le_site_ne_remplace_jamais_tout(self):
        self.aller()
        with self.sur("salle"):
            retour = self.exporter()
        with self.sur("site"):
            self.assertFalse(self.controler(retour, remplacer=True)["complet"])

    def test_premier_chargement_deconnecte_les_autres(self):
        with self.sur("salle"):
            self.poser("acces.json", {"jetons": {"le-mien": "Mathurin", "autre": "Bob"}})
        self.aller()
        with self.sur("salle"):
            self.assertEqual(lire("acces.json")["jetons"], {"le-mien": "Mathurin"})
            self.poser("acces.json", {"jetons": {"le-mien": "Mathurin", "autre": "Bob"}})
        self.aller()
        with self.sur("salle"):
            self.assertEqual(len(lire("acces.json")["jetons"]), 2)

    def test_avec_la_vraie_repartition(self):
        mock.patch.stopall()
        with self.sur("site"):
            self.poser("tournois.json", {})
            self.poser("partage.json", {"id": "12345678", "actif": True, "proprietaires": {"tournois": "local", "sejour": "local"}})
        self.aller()
        with self.sur("salle"):
            self.poser("tournois.json", {"guilty-gear": {"joueurs": ["Bob"]}})
            self.poser("comptes.json", comptes(Mathurin=True, Bob=True))
            retour = self.exporter()
        self.assertNotIn("donnees/comptes.json", zipfile.ZipFile(io.BytesIO(retour)).namelist())
        with self.sur("site"):
            self.charger(retour)
            self.assertEqual(lire("tournois.json")["guilty-gear"]["joueurs"], ["Bob"])
            self.assertFalse(lire("comptes.json")["Bob"]["staff"])
            self.poser("partage.json", dict(lire("partage.json"), id="87654321"))
            base = self.exporter()
        with self.sur("salle"):
            self.assertIn("sera remplacé", self.controler(base)["avertissements"][0])

    def test_plusieurs_bases_du_site_pendant_le_sejour(self):
        """Mathurin rapporte du dehors des bases récentes : tout suit, sauf les tournois, qui se jouent dans la salle."""
        mock.patch.stopall()
        with self.sur("site"):
            self.poser("profils.json", {"Bob": {"prenom": "Bob", "tournois": ["gg"]}})
            self.poser("tournois.json", {"gg": {"joueurs": ["Bob"], "resultats": {}}})
            self.poser("partage.json", {"id": "12345678", "actif": True, "proprietaires": echange.repartition.reglage()})
        self.aller()
        scores = {"gg": {"joueurs": ["Bob"], "resultats": {"jeu": {"Bob": {"texte": "12", "millis": 12000}}}}}
        with self.sur("salle"):
            self.poser("tournois.json", scores)
        # Dehors : une dépense, un repas, un nouveau compte, qui n'a encore aucun profil sur le site.
        depenses, repas = {"depenses": []}, {"choix": [{"nom": "Bob", "date": "2026-12-29", "creneau": "midi", "pris": False, "quand": ""}]}
        with self.sur("site"):
            self.poser("comptes.json", comptes(Mathurin=True, Bob=False, Zoe=False))
            self.poser("depenses.json", depenses)
            self.poser("repas.json", repas)
            deuxieme = self.exporter()
        with self.sur("salle"):
            self.charger(deuxieme)
            self.assertEqual((lire("tournois.json"), lire("depenses.json"), lire("repas.json")), (scores, depenses, repas))
            self.assertIn("Zoe", lire("comptes.json"))
            profils = lire("profils.json")
            profils["Zoe"] = {"guide_vu": True, "tournois": ["gg"]}   # elle s'inscrit dans la salle
            self.poser("profils.json", profils)
        with self.sur("site"):
            self.poser("profils.json", {"Bob": {"prenom": "Robert", "tournois": ["gg"]}})
            troisieme = self.exporter()
        with self.sur("salle"):
            self.charger(troisieme)
            self.assertEqual(lire("tournois.json"), scores)
            self.assertEqual(lire("profils.json"), {"Bob": {"prenom": "Robert", "tournois": ["gg"]},
                                                    "Zoe": {"guide_vu": True, "tournois": ["gg"]}})
            retour = self.exporter()
        with self.sur("site"):
            self.poser("depenses.json", {"depenses": [], "suite": 1})
            self.charger(retour)
            self.assertEqual(lire("tournois.json"), scores)
            self.assertEqual(lire("profils.json")["Zoe"]["tournois"], ["gg"])
            self.assertEqual((lire("depenses.json"), lire("repas.json")), ({"depenses": [], "suite": 1}, repas))

    def test_charger_par_le_vrai_chemin(self):
        """Avec les requêtes que fait la page : le socle lit aussi le corps d'une action, avant elle."""
        with self.sur("site"):
            base = self.exporter()

        def requete(chemin, octets, parametres=""):
            statuts = []
            reponse = b"".join(app.application({
                "REQUEST_METHOD": "POST", "PATH_INFO": "/api/" + chemin, "QUERY_STRING": parametres, "CONTENT_LENGTH": str(len(octets)),
                "wsgi.input": io.BytesIO(octets), "HTTP_X_JETON": "le-mien", "HTTP_HOST": "la-groutte.fr"}, lambda s, e: statuts.append(s)))
            self.assertEqual(statuts, ["200 OK"], reponse.decode()[:300])
            return json.loads(reponse)

        def agir(chemin, **corps):
            return requete(chemin, json.dumps({"nom": "Mathurin", **corps}).encode())

        with self.sur("salle"):
            self.poser("comptes.json", comptes(Mathurin=True))
            self.poser("acces.json", {"jetons": {"le-mien": "Mathurin"}})
            fichier = requete("televerser", base, "nom=Mathurin&type=fichier&nom_fichier=base.morceau")["televerse"]
            agir("echange/morceau", transfert=TRANSFERT, position=0, fichier=fichier)
            resume = agir("echange/controler", transfert=TRANSFERT, remplacer=False)["echange_controle"]
            self.assertEqual(agir("echange/charger", transfert=resume["transfert"], confirme=True)["echange"]["dernier"]["provenance"], "le site")
            self.assertEqual(lire("forum.json")["sujets"][0]["titre"], "Plan")

    # --- Ce qui est refusé ---

    def test_mauvais_sens(self):
        self.aller()
        with self.sur("site"):
            self.refuse(self.exporter(), "vient d'un site en ligne")
        with self.sur("salle"):
            self.refuse(self.exporter(), "vient de la salle")

    def test_salle_chargee_depuis_un_autre_site(self):
        with self.sur("essai"):
            self.poser("comptes.json", comptes(Mathurin=True))
            base = self.exporter()
        with self.sur("salle"):
            self.charger(base)
            retour = self.exporter()
        with self.sur("site"):
            self.exporter()
            self.refuse(retour, "ne sont pas parties de ce site")

    def test_fichier_abime(self):
        with self.sur("site"):
            base = self.exporter()
        with self.sur("salle"):
            for octets in (b"bonjour", base[:-200], base[:len(base) // 2], base.replace(PHOTO.encode(), b"z" * len(PHOTO))):
                self.refuse(octets, "abîmé")

    def refaire(self, base, changer=lambda m, f: None):
        """Le même fichier, modifié mais bien formé : les empreintes sont refaites, sauf si `changer` y touche."""
        source = zipfile.ZipFile(io.BytesIO(base))
        fichiers = {n: source.read(n) for n in source.namelist()}
        manifeste = json.loads(fichiers.pop("manifeste.json"))
        changer(manifeste, fichiers)
        manifeste["fichiers"] = {n: {"octets": len(o), "sha256": hashlib.sha256(o).hexdigest()} for n, o in fichiers.items()}
        sortie = io.BytesIO()
        with zipfile.ZipFile(sortie, "w") as archive:
            for nom, octets in {**fichiers, "manifeste.json": json.dumps(manifeste)}.items():
                archive.writestr(nom, octets)
        return sortie.getvalue()

    def test_contenu_refuse(self):
        with self.sur("site"):
            base = self.exporter()
        cas = [
            (lambda m, f: m.update(format=99), "autre version"),
            (lambda m, f: m.update(type="photos"), "abîmé"),
            (lambda m, f: m.update(numero="1"), "abîmé"),
            (lambda m, f: m.update(exporte_le="hier"), "abîmé"),
            (lambda m, f: f.update({"donnees/acces.json": b"{}"}), "données inconnues"),
            (lambda m, f: f.update({"medias/../../serveur/app.py": b"x"}), "données inconnues"),
            (lambda m, f: f.update({"donnees/forum.json": b"[[["}), "abîmé"),
            (lambda m, f: f.update({"donnees/forum.json": b'"texte"'}), "abîmé"),
            (lambda m, f: f.pop("donnees/comptes.json"), "abîmé"),
        ]
        with self.sur("salle"):
            for changer, message in cas:
                self.refuse(self.refaire(base, changer), message)

    def test_reserve_au_staff(self):
        self.aller()
        with self.sur("salle"):
            for action in (echange.preparer, echange.morceau, echange.controler, echange.charger, echange.revenir):
                with self.assertRaisesRegex(Refus, "staff"):
                    action(self.demande("Bob", transfert=TRANSFERT, position=0, fichier="x", sauvegarde="x"))
            with self.assertRaisesRegex(Refus, "staff"):
                echange.partie("Bob", {"id": TRANSFERT, "rang": "0"}.get)
            self.assertEqual(echange.vue("Bob", {}, False), {})

    def test_morceau_ne_touche_pas_aux_photos(self):
        with self.sur("site"):
            with self.assertRaises(Refus):
                echange.morceau(self.demande(transfert=TRANSFERT, position=0, fichier=PHOTO))
            self.assertTrue((medias.MEDIAS / PHOTO).is_file())

    def test_plus_ancien_demande_une_confirmation(self):
        with self.sur("site"):
            vieux, recent = self.exporter(), self.exporter()
        with self.sur("salle"):
            self.charger(recent)
            self.assertIn("plus ancien", self.controler(vieux)["avertissements"][0])
            self.assertIn("déjà été chargé", self.controler(recent)["avertissements"][0])
            with self.assertRaisesRegex(Refus, "confirme"):
                self.charger(vieux)
            self.charger(vieux, confirme=True)

    # --- Tout passe ou rien ne change ---

    def test_donnees_qui_font_planter_l_appli(self):
        self.aller()
        with self.sur("site"):
            mauvais = self.refaire(self.exporter(), lambda m, f: f.update({"donnees/forum.json": b'{"sujets": [3]}'}))
        with self.sur("salle"), redirect_stderr(io.StringIO()):
            avant = photo_des_donnees()
            with self.assertRaisesRegex(Refus, "remis comme avant"):
                self.charger(mauvais)
            self.assertEqual(photo_des_donnees(), avant)
            self.assertFalse(echange.EN_COURS.exists())

    def test_la_fenetre_previent_des_fichiers_mal_choisis(self):
        echange.repartition.FICHIERS = (*FICHIERS, "partage.json")   # setUp la remet
        with self.sur("site"):
            oublie = self.exporter()
            self.poser("partage.json", {"id": "p1", "actif": True})
            bon = self.exporter()
        shutil.copytree(RACINE / "data-site", RACINE / "data-essai")
        with self.sur("essai"):
            (DATA / "echange.json").unlink()   # un autre site, avec les mêmes données
            autre = self.exporter()
        with self.sur("salle"):
            self.assertIn("pas démarré", self.controler(oublie)["avertissements"][0])
            self.assertEqual(self.controler(bon)["avertissements"], [])
            self.charger(bon)
            self.poser("partage.json", {"id": "p1", "actif": True})
            self.assertIn("autre site", self.controler(autre)["avertissements"][0])

    def test_celui_qui_charge_doit_rester_staff(self):
        with self.sur("site"):
            base = self.refaire(self.exporter(), lambda m, f: f.update({"donnees/comptes.json": json.dumps(comptes(Paul=True)).encode()}))
        with self.sur("salle"):
            with self.assertRaisesRegex(Refus, "pas staff"):
                self.charger(base)
            self.assertFalse((DATA / "comptes.json").exists())

    def test_serveur_coupe_en_pleine_ecriture(self):
        self.aller()
        with self.sur("salle"):
            avant = lire("forum.json")
            sauvegarde = echange._sauvegarder("Mathurin", "essai")
            stockage.ecrire_json(echange.EN_COURS, {"sauvegarde": sauvegarde})
            self.poser("forum.json", {"sujets": []})
            self.poser("depenses.json", {"depenses": []})
            with redirect_stderr(io.StringIO()):
                echange.reparer()
            self.assertEqual(lire("forum.json"), avant)
            self.assertFalse((DATA / "depenses.json").exists())
            self.assertFalse(echange.EN_COURS.exists())

    def test_revenir_en_arriere_et_en_revenir(self):
        self.aller()
        with self.sur("salle"):
            self.poser("tournois.json", {"guilty-gear": {"joueurs": ["Mathurin"]}})
        with self.sur("site"):
            base = self.exporter()
        with self.sur("salle"):
            importe = lire("import.json")
            self.charger(base, remplacer=True)
            echange.revenir(self.demande(sauvegarde=echange._liste_sauvegardes()[0]))
            self.assertEqual(lire("tournois.json")["guilty-gear"]["joueurs"], ["Mathurin"])
            self.assertEqual(lire("import.json"), importe)
            retour = next(s for s in echange.vue("Mathurin", {}, True)["echange"]["sauvegardes"] if "retour" in s["motif"])
            echange.revenir(self.demande(sauvegarde=retour["id"]))
            self.assertEqual(lire("tournois.json")["guilty-gear"]["joueurs"], ["Bob"])
            with self.assertRaises(Refus):
                echange.revenir(self.demande(sauvegarde="../../reglages"))

    def test_copie_de_data_ailleurs(self):
        with self.sur("site"):
            self.exporter()
            suivi = lire("echange.json")
            self.poser("echange.json", dict(suivi, racine="/ailleurs"))
            self.exporter()
            self.assertNotEqual(lire("echange.json")["installation"], suivi["installation"])


if __name__ == "__main__":
    unittest.main()
