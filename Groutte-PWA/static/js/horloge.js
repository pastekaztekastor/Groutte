import { app, poster } from "./commun.js";

/* Sur le serveur local (la Raspberry de la salle), la page d'un staff donne l'heure de son téléphone : sans internet,
   la Raspberry n'a pas d'autre moyen de la retrouver après une coupure (serveur/horloge.py). En silence, au plus toutes
   les 5 minutes tant que l'appli est ouverte. Importé par rubriques.js. */
const PAUSE = 5 * 60 * 1000;
let dernier = -PAUSE;

async function donnerHeure() {
  if (!app.etat?.donner_heure || document.hidden || performance.now() - dernier < PAUSE) return;
  dernier = performance.now();
  try {
    await poster("api/horloge", { nom: app.moi, heure: Math.round(Date.now() / 1000) }, true);
  } catch (e) { /* la prochaine fois */ }
}
setInterval(donnerHeure, 10000);
document.addEventListener("visibilitychange", donnerHeure);
