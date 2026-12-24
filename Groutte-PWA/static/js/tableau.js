import { el, icone } from "./commun.js";

/* Les tableaux de bord : l'accueil, puis un par rubrique (Argent, Mon séjour, Repas, Tournois). Chacun donne la vue
   générale et l'action du moment ; chaque bloc mène à une page de détail courte, jamais à un long défilement. */

/* Un bloc : une carte cliquable, un petit titre avec son icône, puis son contenu. `large` : toute la largeur. */
export function widget(lien, nomIcone, titre, contenu, { large = false, classe = "" } = {}) {
  return el("a", { class: `widget ${classe}${large ? " large" : ""}`, href: lien },
    el("span", { class: "widget-titre" }, icone(nomIcone), titre), contenu);
}

/* Un montant s'écrit d'autant plus petit qu'il est long, pour tenir dans un bloc en demi-largeur : `long` dès 100 €,
   `tres-long` dès 1 000 €. */
const taille = valeur => ["", " long", " tres-long"][Math.min(2, Math.max(0, String(valeur).length - 7))];
export const chiffre = (valeur, unite) => el("span", { class: "widget-chiffre" + taille(valeur) }, valeur, unite && el("small", {}, unite));
export const valeur = texte => el("span", { class: "widget-valeur" }, texte);
export const sous = texte => el("span", { class: "widget-sous" }, texte);
export const etat = (texte, classe = "") => el("span", { class: "widget-etat " + classe }, texte);
export const widgets = (...blocs) => el("div", { class: "widgets" }, blocs);
