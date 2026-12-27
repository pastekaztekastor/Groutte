import { app, el, envoyer } from "./commun.js";
import { vuePings, nonLus } from "./pings.js";

/* Quoi de neuf (#pings) : la page des pings du socle, avec « Tout effacer » en haut. Et une notification passe en lue
   dès que je vais voir la page dont elle parle, par n'importe quel chemin : plus besoin de la toucher aussi. */

const envoyes = new Set();   // déjà partis : la page se redessine avant la réponse du serveur

/* `page` : l'adresse affichée, `adresse` : où mène un lien aujourd'hui (rubriques.js), sans « # ». Une page de détail vaut
   aussi pour sa rubrique, et la liste des repas montre tous les plats. */
function montre(page, cible) {
  return page === cible || page.startsWith(cible + "/") || (cible.startsWith("menu/") && page.split("/")[0] === "repas");
}

/* Les annonces du staff attendent « J'ai vu » (ou qu'on les touche) : voir la page ne dit pas qu'on a lu leur texte. */
export function lireCellesDe(page, adresse) {
  if (!page || document.hidden) return;
  const ids = app.etat.pings.filter(p => !p.lu && p.genre !== "annonce" && !envoyes.has(p.id))
    .filter(p => { const cible = adresse(p.lien); return cible && montre(page, cible); }).map(p => p.id);
  if (!ids.length) return;
  ids.forEach(id => envoyes.add(id));
  // Après le dessin en cours, et sans redessiner sous un champ où l'on tape.
  setTimeout(async () => {
    if (!await envoyer("pings/lu", { ids }, { siLibre: true, discret: true })) ids.forEach(id => envoyes.delete(id));
  });
}

function toutEffacer() {
  const n = nonLus();
  if (confirm(`Effacer toutes tes notifications${n ? `, dont ${n} pas encore lue${n > 1 ? "s" : ""}` : ""} ? On ne peut pas les retrouver ensuite.`)) {
    envoyer("pings/effacer", { jusqua: app.etat.pings[0].id });
  }
}

export const vueNouveautes = () => [
  app.etat.pings.length > 0 && el("div", { class: "tout-effacer" }, el("button", { class: "btn large", type: "button", onclick: toutEffacer }, "Tout effacer")),
  vuePings(),
];
