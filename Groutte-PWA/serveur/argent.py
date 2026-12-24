"""Argent : ce que je dois payer maintenant, une ligne par personne, quelle que soit la raison.

Un plouc se moque de savoir si 121 € viennent du gîte (creances.py) ou des courses (mes_comptes.py) : il doit 121 € à
Martine, il fait un seul virement, il touche une seule fois « J'ai payé ». Ce module ne calcule et n'enregistre rien de
nouveau : il additionne ce que compta.py calcule déjà, puis range la déclaration dans les fichiers existants, une par
raison. Ces déclarations portent le même « lot » : celui qui reçoit les confirme d'un coup.

« lot » : un champ de plus dans creances.json et remboursements.json. Absent (avant cette page, ou les anciennes
routes) : la déclaration forme un lot à elle seule, désigné par son identifiant.
"""
import compta
import creances
import mes_comptes
from donnees import CREANCES, REMBOURSEMENTS
from euros import centimes, euros
from extensions import partie_etat
from notifications import notifier
from requetes import Refus
from routes import route
from stockage import ecrire_json, maintenant, nouvel_id

LIEUX = {"gite": "le gîte", "salle": "la salle"}


def cle_lot(x):
    return x.get("lot") or x["id"]


def paie_encore(c, nom, quoi):
    """J'ai une part du gîte ou de la salle à payer à quelqu'un d'autre."""
    return bool(c.hebergeur(quoi)) and c.hebergeur(quoi) != nom and not c.exempte(nom, quoi) and bool(c.parts(quoi).get(nom))


def a_payer(c, nom):
    """[{"nom", "montant", "lignes": [{"quoi": "gite" | "salle" | "dettes", "montant"}]}] : ce que je peux payer
    aujourd'hui, une fois retiré ce que j'ai déjà déclaré. Le gîte et la salle d'abord : eux seuls ont une date limite."""
    dus = {}

    def ajouter(a, quoi, montant):
        if montant > 0:
            dus.setdefault(a, []).append({"quoi": quoi, "montant": montant})

    for quoi in LIEUX:
        if c.ouvert(quoi) and paie_encore(c, nom, quoi):
            declare = sum(p["montant"] for p in c.cr["paiements"] if p["nom"] == nom and p["quoi"] == quoi and p["etat"] == "declare")
            ajouter(c.hebergeur(quoi), quoi, c.reste(nom, quoi) - declare)
    declares = {}
    for r in c.remb["remboursements"]:
        if r["de"] == nom and r["etat"] == "declare":
            declares[r["a"]] = declares.get(r["a"], 0) + r["montant"]
    for (de, a), montant in c.dettes().items():
        if de == nom:
            ajouter(a, "dettes", montant - declares.get(a, 0))
    lignes = [{"nom": a, "montant": sum(l["montant"] for l in ls), "lignes": ls} for a, ls in dus.items()]
    return sorted(lignes, key=lambda x: (x["lignes"][0]["quoi"] == "dettes", -x["montant"], x["nom"]))


def raisons(quois):
    """« le gîte, la salle et des dépenses », pour une notification."""
    noms = [LIEUX[q] for q in LIEUX if q in quois] + (["des dépenses"] if "dettes" in quois else [])
    return " et ".join([", ".join(noms[:-1]), noms[-1]]) if len(noms) > 1 else noms[0]


@route("/api/argent/payer")
def payer(d):
    """Je déclare « j'ai payé X € » à quelqu'un, pour tout ce que je lui dois. Moins que le total : le gîte, puis la salle,
    puis le reste, dans cet ordre. Plus que le total : le surplus va sur la dernière raison, comme avant (un avoir pour le
    gîte et la salle, une dette dans l'autre sens pour les dépenses)."""
    a = mes_comptes.personne(d, "a")
    montant = centimes(d.corps.get("montant"))
    c = compta.Compta(d.config)
    du = next((x for x in a_payer(c, d.nom) if x["nom"] == a), None)
    if not du:
        raise Refus(f"tu n'as rien à payer à {a}")
    lot, quand, reste, quois = nouvel_id(), maintenant(), montant, []
    paiements, remboursements = creances.lire(), mes_comptes.lire()
    for i, l in enumerate(du["lignes"]):
        part = reste if i == len(du["lignes"]) - 1 else min(reste, l["montant"])
        if part <= 0:
            break
        reste -= part
        quois.append(l["quoi"])
        if l["quoi"] == "dettes":
            remboursements["remboursements"].append({"id": nouvel_id(), "lot": lot, "de": d.nom, "a": a, "montant": part, "quand": quand,
                                                     "type": "remboursement", "etat": "declare", "le": "", "rappel": ""})
        else:
            paiements["paiements"].append({"id": nouvel_id(), "lot": lot, "nom": d.nom, "quoi": l["quoi"], "montant": part,
                                           "quand": quand, "etat": "declare", "par": "", "le": ""})
    if set(quois) & set(LIEUX):
        ecrire_json(CREANCES, paiements)
    if "dettes" in quois:
        ecrire_json(REMBOURSEMENTS, remboursements)
    # Le gîte et la salle ne se coupent pas (catégorie None), comme dans creances.py.
    notifier(d.config, None if set(quois) & set(LIEUX) else "comptes", "Paiement à confirmer",
             f"{d.nom} dit t'avoir payé {euros(montant)} pour {raisons(quois)}. À confirmer.", "#argent/recevoir",
             destinataires={a}, sauf=d.nom)


def a_confirmer(c, nom, paiements=None, remboursements=None):
    """{lot: [(type, déclaration)]} : ce qu'on dit m'avoir payé, et que je n'ai pas encore confirmé."""
    lots = {}
    for p in (paiements or c.cr)["paiements"]:
        if p["etat"] == "declare" and c.hebergeur(p["quoi"]) == nom:
            lots.setdefault(cle_lot(p), []).append((p["quoi"], p))
    for r in (remboursements or c.remb)["remboursements"]:
        if r["etat"] == "declare" and r["a"] == nom:
            lots.setdefault(cle_lot(r), []).append(("dettes", r))
    return lots


@route("/api/argent/confirmer")
def confirmer(d):
    """J'ai reçu l'argent (`recu`), ou rien n'est arrivé : tout le `lot` est confirmé ou annulé d'un coup."""
    c = compta.Compta(d.config)
    paiements, remboursements = creances.lire(), mes_comptes.lire()
    lot = a_confirmer(c, d.nom, paiements, remboursements).get(d.corps.get("lot"))
    if not lot:
        raise Refus("ce paiement est déjà traité, ou il n'est pas pour toi")
    recu = d.corps.get("recu")
    if not isinstance(recu, bool):
        raise Refus("reçu, oui ou non ?")
    quois = {quoi for quoi, _ in lot}
    for quoi, x in lot:
        x.update(etat="confirme" if recu else "refuse", le=maintenant())
        if quoi != "dettes":
            x["par"] = d.nom
    if quois & set(LIEUX):
        ecrire_json(CREANCES, paiements)
    if "dettes" in quois:
        ecrire_json(REMBOURSEMENTS, remboursements)
    total = euros(sum(x["montant"] for _, x in lot))
    payeur = lot[0][1].get("nom") or lot[0][1]["de"]
    notifier(d.config, None if quois & set(LIEUX) else "comptes", "Paiement confirmé" if recu else "Paiement refusé",
             f"{d.nom} confirme avoir reçu tes {total}. Merci !" if recu
             else f"{d.nom} n'a pas reçu tes {total} : le paiement est annulé. Vérifie ton virement.", "#argent",
             destinataires={payeur}, sauf=d.nom)


# --- Ce que la page reçoit -------------------------------------------------------------------------

@partie_etat
def vue(nom, config, est_staff):
    c = compta.Compta(config)
    dus = a_payer(c, nom)
    attente = {}
    for p in c.cr["paiements"]:
        if p["nom"] == nom and p["etat"] == "declare" and c.hebergeur(p["quoi"]) != nom:
            attente[c.hebergeur(p["quoi"])] = attente.get(c.hebergeur(p["quoi"]), 0) + p["montant"]
    for r in c.remb["remboursements"]:
        if r["de"] == nom and r["etat"] == "declare":
            attente[r["a"]] = attente.get(r["a"], 0) + r["montant"]
    return {"argent": {
        "a_payer": dus,
        "total": sum(x["montant"] for x in dus),
        "attente": [{"nom": n, "montant": m} for n, m in sorted(attente.items(), key=lambda x: -x[1])],
        # Pas encore ouvert au paiement : une estimation, elle bouge avec les inscriptions.
        "bientot": [{"quoi": q, "montant": c.parts(q)[nom]} for q in LIEUX if not c.ouvert(q) and paie_encore(c, nom, q)],
        "a_confirmer": [{"lot": lot, "nom": xs[0][1].get("nom") or xs[0][1]["de"], "montant": sum(x["montant"] for _, x in xs),
                         "quand": xs[0][1]["quand"], "quoi": [q for q, _ in xs]}
                        for lot, xs in sorted(a_confirmer(c, nom).items(), key=lambda kv: kv[1][0][1]["quand"])],
    }}
