import { app, el, icone, envoyer, ouvrirModale, notifier, dateCourte } from "./commun.js";
import { vueEchange } from "./echange.js";
import { vueRelais } from "./relais.js";

/* #passerelle : Staff > Site et salle. Le partage des données entre le site et le serveur local de la salle, qui n'a pas
   internet : chaque type de données se modifie d'un seul côté (repartition.py). Et la mention, en haut des autres pages,
   qui dit où aller quand ça se modifie de l'autre côté. Le serveur refuse de toute façon : ici, on prévient. */

const DOMAINES_DE = {
  argent: ["argent"], sejour: ["sejour"], repas: ["sejour"], tournois: ["tournois"], souvenirs: ["souvenirs"],
  "argent-staff": ["argent"], "sejour-staff": ["argent", "sejour"], "tournois-staff": ["tournois"], "ploucs-staff": ["comptes"],
};
const NOMS = { argent: "L'argent", sejour: "Les dates, les lits, les repas et les menus", tournois: "Les tournois", comptes: "Les comptes et les codes", souvenirs: "Les photos, les vidéos et le DJ set" };

/* La mention d'une page, d'après la famille de sa rubrique (rubriques.js) ; rien si tout s'y modifie ici. */
export function mentionPartage(famille) {
  const p = app.etat.partage;
  if (location.hash === "#reglages-llm") return null;   // en salle, cette page dit déjà qu'il lui faut internet
  const ailleurs = (DOMAINES_DE[famille] || (location.hash === "#fiche" ? ["comptes"] : [])).filter(d => p && !p.ici[d]);
  if (!ailleurs.length) return null;
  const quoi = ailleurs.map((d, i) => i ? NOMS[d].toLowerCase() : NOMS[d]).join(" et ");
  const verbe = ailleurs.length === 1 && ailleurs[0] === "argent" ? "se modifie" : "se modifient";
  return el("p", { class: "alerte-ligne" }, icone("info"), `${quoi} ${verbe} ${p.local ? "sur le site, avec internet" : "dans la salle, sur son wifi"}. Ici, on regarde.`);
}

function demarrer() {
  const p = app.etat.partage;
  const salle = p.domaines.filter(d => d.lieu === "local").map(d => d.nom).join(", ");
  ouvrirModale("Démarrer le partage", [
    el("p", {}, `Dès maintenant, plus personne ne pourra modifier ici : ${salle}. Ça se fera dans la salle.`),
    el("p", { class: "doux petit" }, "Exporte la base juste après, et charge-la dans la salle : elle n'accepte rien avant."),
    p.codes_a_changer.length > 0 && el("p", { class: "petit" }, `Ils ont encore un code provisoire, et ne pourront pas entrer dans la salle : ${p.codes_a_changer.join(", ")}.`),
  ], "Démarrer", async () => {
    if (!await envoyer("partage/demarrer")) return false;
    notifier(app.etat.partage_repris ? "Partage repris : la base de la salle reste valable." : "Partage démarré : exporte la base pour la salle.", true);
    return true;
  });
}

function arreter() {
  ouvrirModale("Arrêter le partage", [
    el("p", {}, "Le site reprend tous ses droits."),
    el("p", {}, "À faire au retour, pas pendant le séjour. As-tu chargé ici la dernière base de la salle ? Ce qui a été saisi là-bas depuis ne sera pas sur le site, et la salle continuera d'accepter des saisies tant qu'elle est allumée."),
  ], "Arrêter", () => envoyer("partage/arreter"));
}

export function vuePasserelle() {
  const p = app.etat.partage;
  const lieux = { site: "Sur le site", local: "Dans la salle" };
  return [
    el("p", { class: "doux petit note" }, "La salle a son propre serveur, sans internet. Chaque chose se modifie d'un seul côté. Les téléphones apportent à la salle les données du site ; le retour se fait à la main."),
    el("h2", {}, "Le partage"),
    el("div", { class: "liste-groupee" },
      el("div", { class: "ligne" }, el("span", { class: "ligne-texte" }, p.actif ? "Démarré" : "Arrêté",
        el("span", { class: "doux petit" }, p.actif ? `Le ${dateCourte(p.depuis.slice(0, 10))} à ${p.depuis.slice(11, 16)}, par ${p.par}`
          : p.local ? "Ici, rien ne se modifie : démarre-le sur le site" : "Tout se modifie sur le site"))),
      !p.local && el("div", { class: "ligne rangee a-droite" },
        p.actif ? el("button", { class: "btn petit-bouton danger", type: "button", onclick: arreter }, "Arrêter")
          : el("button", { class: "btn petit-bouton principal", type: "button", onclick: demarrer }, "Démarrer"))),
    el("h2", {}, p.actif ? "Qui modifie quoi" : "Une fois le partage démarré"),
    el("div", { class: "liste-groupee" }, p.domaines.map(d => el("div", { class: "ligne" },
      el("span", { class: "ligne-texte" }, d.nom[0].toUpperCase() + d.nom.slice(1), el("span", { class: "doux petit" }, lieux[d.lieu]))))),
    vueRelais(),
    vueEchange(),
  ];
}

export function resumePasserelle() {
  return app.etat.partage.actif ? "Partage démarré" : "Partage arrêté";
}
