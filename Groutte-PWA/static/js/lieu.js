import { app, el, icone, dateCourte } from "./commun.js";

/* À la salle, l'appli tourne sur un serveur local, sans internet (serveur/lieu.py). Elle le dit discrètement, avec la date
   des données : sur l'accueil et sous « Accueil » dans le menu. Ce qui demande internet l'explique au lieu d'échouer. En
   ligne, tout ce module ne montre rien. */

export const aLaSalle = () => Boolean(app.etat.lieu?.local);

/* « 27/12 à 21 h 40 », sans coupure de ligne au milieu : l'heure du site au moment de l'export, telle qu'écrite, quel que soit le fuseau du téléphone. */
const quand = d => (dateCourte(d) + (d.length > 10 ? ` à ${Number(d.slice(11, 13))} h ${d.slice(14, 16)}` : "")).replaceAll(" ", "\u00a0");

const dateDonnees = () => app.etat.lieu.donnees_du ? `données du ${quand(app.etat.lieu.donnees_du)}` : "date des données inconnue";

/* En haut de l'accueil. */
export const ligneSalle = () => aLaSalle() && el("p", { class: "ligne-salle" }, el("strong", {}, "Serveur de la salle"), ` · ${dateDonnees()}`);

/* Dans le menu, à la place du résumé d'Accueil. */
export const resumeSalle = () => aLaSalle() && `Salle · ${dateDonnees()}`;

/* Une explication à l'endroit où quelque chose ne marche pas sans internet. */
export const sansInternet = texte => aLaSalle() && el("p", { class: "alerte-ligne" }, icone("info"), el("span", {}, texte));
