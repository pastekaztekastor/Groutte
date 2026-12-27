import { app, el, icone, envoyer, lire, televerser, afficher, notifier, ouvrirModale, telechargerFichier, dateCourte, pluriel } from "./commun.js";

/* Le bas de Staff > Site et salle (passerelle.js) : exporter la base et charger celle de l'autre serveur (echange.py). Le fichier passe par
   morceaux dans les deux sens. Rien ne change avant la fenêtre de confirmation, qui montre le résumé du serveur. */

const encours = { quoi: "", part: 0 };   // l'export ou l'envoi en route, et ce qui est fait (de 0 à 1)
let pret = null;                         // l'export téléchargé dans la page : le téléphone demande parfois un second toucher
let remplacer = false;

const quand = h => h ? `${dateCourte(h.slice(0, 10))} à ${h.slice(11, 16).replace(":", " h ")}` : "date inconnue";
const taille = octets => octets < 1e6 ? `${Math.ceil(octets / 1000)} ko` : `${Math.round(octets / 1e6)} Mo`;

function avancer(quoi, part = 0) {
  Object.assign(encours, { quoi, part });
  afficher();
}

/* --- Exporter --------------------------------------------------------------------------------------------- */

async function exporter() {
  pret = null;
  avancer("Préparation de la base");
  try {
    if (!await envoyer("echange/preparer")) return;
    const { id, nom, octets, morceaux } = app.etat.echange_export;
    const contenu = [];
    for (let rang = 0; rang < morceaux; rang++) {
      avancer("Téléchargement de la base", rang / morceaux);
      const binaire = atob((await lire("echange/partie", { id, rang })).octets);
      contenu.push(Uint8Array.from(binaire, c => c.charCodeAt(0)));
    }
    const fichier = new File(contenu, nom, { type: "application/zip" });
    if (fichier.size !== octets) throw new Error("le fichier est incomplet, recommence");
    pret = fichier;
  } catch (e) {
    notifier("Export impossible : " + e.message);
  } finally {
    avancer("");
  }
  if (pret) enregistrer();
}

const enregistrer = () => telechargerFichier("", pret.name, pret);
/* L'heure est dans le nom du fichier : un export resté là n'a pas ce qui a été saisi depuis. */
const heureExport = () => pret.name.match(/(\d+h\d+)\.zip$/)[1].replace("h", " h ");

/* --- Charger ---------------------------------------------------------------------------------------------- */

async function envoyerFichier(fichier) {
  const transfert = [...crypto.getRandomValues(new Uint8Array(8))].map(o => o.toString(16).padStart(2, "0")).join("");
  const { morceau } = app.etat.echange;
  try {
    if (!fichier.size) { notifier("Ce fichier est vide."); return; }
    for (let position = 0; position < fichier.size; position += morceau) {
      avancer("Envoi du fichier", position / fichier.size);
      if (!await televerser({ type: "fichier", nom_fichier: "base.morceau" }, fichier.slice(position, position + morceau))) return;
      if (!await envoyer("echange/morceau", { transfert, position, fichier: app.etat.televerse })) return;
    }
    avancer("Contrôle du fichier", 1);
    if (await envoyer("echange/controler", { transfert, remplacer })) confirmer(app.etat.echange_controle, remplacer);
  } finally {
    avancer("");
  }
}

function resume(l) {
  const morceaux = [l.ajoutes && pluriel(l.ajoutes, "ajout"), l.modifies && `${l.modifies} modifié${l.modifies > 1 ? "s" : ""}`,
    l.retires && `${l.retires} retiré${l.retires > 1 ? "s" : ""}`];
  return morceaux.filter(Boolean).join(", ");
}

function confirmer(c, tout) {
  const { avertissements, changements, photos } = c;
  ouvrirModale("Charger cette base ?", [
    el("p", {}, `Elle vient de : ${c.provenance}. Exportée le ${quand(c.exporte_le)} par ${c.par}.`),
    avertissements.length > 0 && el("section", { class: "carte attention" }, el("h3", {}, "ATTENTION"), avertissements.map(a => el("p", { class: "petit" }, a))),
    c.complet && el("section", { class: "carte attention" }, el("h3", {}, "TOUT SERA REMPLACÉ"),
      el("p", { class: "petit" }, "Les données de ce serveur laissent la place à celles du fichier, y compris ce qui a été saisi ici.")),
    el("h2", {}, "Ce qui va changer"),
    changements.length || photos ? el("div", { class: "liste-groupee" },
      changements.map(l => el("div", { class: "ligne" }, el("span", { class: "ligne-texte" }, l.quoi, el("span", { class: "doux petit" }, resume(l))))),
      photos > 0 && el("div", { class: "ligne" }, el("span", { class: "ligne-texte" }, "Photos", el("span", { class: "doux petit" }, pluriel(photos, "ajout")))))
      : el("p", {}, "Rien : ces données sont déjà là."),
    el("p", { class: "doux petit" }, "Une sauvegarde est faite juste avant. Tu pourras revenir en arrière depuis cette page."),
  ], avertissements.length ? "Charger quand même" : "Charger", async () => {
    if (!await envoyer("echange/charger", { transfert: c.transfert, remplacer: tout, confirme: true })) return false;
    remplacer = false;
    afficher();
    notifier("Base chargée.", true);
    return true;
  });
}

/* --- Revenir en arrière ------------------------------------------------------------------------------------- */

function revenir(s) {
  ouvrirModale("Revenir en arrière ?", [
    el("section", { class: "carte attention" }, el("h3", {}, "ATTENTION"),
      el("p", { class: "petit" }, `Les données reviennent à leur état du ${quand(s.quand)}. Tout ce qui a été saisi depuis disparaît, pour tout le monde.`)),
    el("p", { class: "doux petit" }, "L'état actuel est sauvegardé avant, au cas où."),
  ], "Revenir en arrière", async () => {
    if (!await envoyer("echange/revenir", { sauvegarde: s.id })) return false;
    notifier("Données remises.", true);
    return true;
  });
}

/* --- La partie de la page Site et salle ----------------------------------------------------------------------- */

export function vueEchange() {
  const { local, dernier, sauvegardes } = app.etat.echange;
  const occupe = !!encours.quoi;
  const entree = el("input", { type: "file", accept: ".zip,application/zip", class: "cache", disabled: occupe });
  entree.onchange = () => { if (entree.files[0]) envoyerFichier(entree.files[0]); };
  return [
    occupe && el("section", { class: "carte bandeau", role: "status" }, el("p", {}, encours.quoi + "..."),
      el("div", { class: "barre-progres" }, el("span", { style: `width: ${Math.round(encours.part * 100)}%` })),
      el("p", { class: "doux petit" }, "Garde cette page ouverte.")),
    el("h2", {}, "Exporter la base"),
    el("section", { class: "carte" },
      el("p", {}, local ? "Pour ramener au site ce qui a été saisi à la salle." : "Pour emmener les données du site à la salle, photos comprises."),
      !local && !app.etat.partage.actif && el("p", { class: "alerte-ligne" }, icone("info"), "Démarre d'abord le partage, plus haut : sinon, on ne pourra rien saisir à la salle."),
      el("p", { class: "doux petit" }, local ? "Garde ce fichier pour toi : il contient des données des ploucs."
        : "Garde ce fichier pour toi : il contient les fiches, l'argent, et de quoi retrouver les codes de tout le monde."),
      pret ? el("div", { class: "actions" },
        el("button", { class: "btn principal large", type: "button", onclick: enregistrer }, `Enregistrer l'export de ${heureExport()} (${taille(pret.size)})`),
        el("button", { class: "btn large", type: "button", disabled: occupe, onclick: exporter }, "Refaire un export"))
        : el("button", { class: "btn principal large", type: "button", disabled: occupe, onclick: exporter }, "Exporter la base")),
    el("h2", {}, "Charger une base"),
    el("section", { class: "carte" },
      el("p", {}, local ? "Choisis le fichier exporté depuis le site." : "Choisis le fichier exporté à la salle."),
      el("p", { class: "doux petit" }, dernier ? `Dernier chargement le ${quand(dernier.charge_le)} par ${dernier.par} (export du ${quand(dernier.exporte_le)}).`
        : "Aucune base chargée pour l'instant."),
      local && dernier && el("label", { class: "coche-ligne" },
        el("input", { type: "checkbox", checked: remplacer, disabled: occupe, onchange: ev => { remplacer = ev.target.checked; } }),
        "Tout remplacer, y compris ce qui a été saisi à la salle"),
      el("label", { class: "btn large" + (occupe ? " occupe" : "") }, "Choisir le fichier", entree)),
    sauvegardes.length > 0 && [
      el("h2", {}, "Revenir en arrière"),
      el("div", { class: "liste-groupee" }, sauvegardes.slice(0, 8).map(s => el("div", { class: "ligne" },
        el("span", { class: "ligne-texte" }, quand(s.quand), el("span", { class: "doux petit" }, `${s.motif}, par ${s.par}`)),
        el("button", { class: "btn petit-bouton", type: "button", disabled: occupe, onclick: () => revenir(s) }, "Revenir")))),
    ],
  ];
}
