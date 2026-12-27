import { app, el, PREFIXE, lireLocal, ecrireLocal, afficher, charger, envoyer, joindre, lire, lieuActuel, notifier, dateCourte } from "./commun.js";

/* Ce téléphone porte à la salle les données du site (serveur/relais.py) : il prend un paquet quand il a du réseau, et le
   dépose quand la Raspberry de la salle répond. Tout seul, mais appli ouverte : un iPhone ne fait rien appli fermée. Le
   paquet est chiffré, la page ne sait pas le lire. Importé par rubriques.js. */
const PAUSE = 60 * 1000;   // entre deux paquets pris, ou deux essais ratés
const PHOTO_MAX = 9e6;     // comme sur le serveur

/* Le paquet gardé : { signature, numero, exporte_le, octets, paquet }, ou null. Il survit à une déconnexion : à la salle, un
   compte tout neuf n'est pas encore reconnu, et c'est ce paquet qui l'y fait connaître. */
let garde = null;
try { garde = JSON.parse(lireLocal("relais")); } catch (e) { /* illisible : on en reprendra un */ }

let pause = 0;              // rien avant ce moment (performance.now)
let occupe = false;
let depose = 0;             // le numéro déjà proposé à la salle : elle a répondu, inutile d'insister
const donnees = new Set();  // les photos déjà proposées

/* L'état montré vient-il d'un serveur, à l'instant ? Celui d'un visiteur (sans `moi`) n'est jamais une copie gardée. */
const serveurRepond = () => app.etat && navigator.onLine !== false && !(app.etat.moi && (app.copie || app.horsLigne));

async function passer() {
  if (occupe || document.hidden || !serveurRepond() || performance.now() < pause) return;
  occupe = true;
  try {
    if (lieuActuel() === "salle") await deposer();
    else await prendre();
  } catch (e) {
    pause = performance.now() + PAUSE;
  } finally { occupe = false; }
}

/* --- Avec du réseau : prendre --------------------------------------------------------------------------------- */

async function prendre() {
  const signature = app.etat.relais?.signature;
  if (!signature || signature === garde?.signature) return;
  pause = performance.now() + PAUSE;
  const recu = await lire("relais/paquet");
  if (!recu.paquet) return;   // la base est devenue trop grosse : la page du staff le dit
  garde = recu;
  ecrireLocal("relais", JSON.stringify(garde));
  if (location.hash === "#passerelle") afficher();
}

/* --- À la salle : déposer -------------------------------------------------------------------------------------- */

async function poser(route, corps) {
  const r = await joindre("api/relais/" + route, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) }, 180000);
  if (r.status >= 500) throw new Error(r.statusText);
  return r.ok ? r.json() : {};   // refusé : elle a ses raisons, et la page du staff les donne
}

async function deposer() {
  const ici = app.etat.relais;   // absent si l'on n'est pas connecté : on propose quand même
  if (garde && garde.numero !== depose && !(ici && ici.numero >= garde.numero) && !(app.etat.moi && !ici)) {
    const { pris } = await poser("deposer", { paquet: garde.paquet });
    depose = garde.numero;
    if (pris) {
      await charger(true);
      notifier("La salle vient d'être mise à jour par ton téléphone.", true);
    }
  }
  if (app.etat.relais?.photos.length) await donnerPhotos(new Set(app.etat.relais.photos));
}

const hexa = octets => Array.from(new Uint8Array(octets), o => o.toString(16).padStart(2, "0")).join("");
const enBase64 = blob => new Promise((ok, rate) => {
  const lecteur = new FileReader();
  lecteur.onload = () => ok(lecteur.result.split(",")[1]);
  lecteur.onerror = rate;
  lecteur.readAsDataURL(blob);
});

/* Les photos que la salle attend et que ce téléphone a déjà affichées (gardées par sw.js). La salle les nomme par une
   empreinte : la même que celle du nom, sans son extension. */
async function donnerPhotos(attendues) {
  if (!window.caches || !window.crypto?.subtle) return;
  const cache = await caches.open(PREFIXE + "-images");
  let prises = 0;
  for (const requete of await cache.keys()) {
    const nom = new URL(requete.url).pathname.split("/media/")[1];
    if (!nom || donnees.has(nom)) continue;
    const empreinte = hexa(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(nom.slice(0, 16)))).slice(0, 16);
    if (!attendues.has(empreinte)) continue;
    const photo = await (await cache.match(requete))?.blob();
    if (photo && photo.size <= PHOTO_MAX && (await poser("photo", { octets: await enBase64(photo) })).prise) prises++;
    donnees.add(nom);
  }
  if (prises) await charger(true);
}

setInterval(passer, 3000);
document.addEventListener("visibilitychange", passer);

/* --- La partie de Staff > Site et salle ------------------------------------------------------------------------- */

const quand = h => `${dateCourte(h.slice(0, 10))} à ${h.slice(11, 16).replace(":", " h ")}`;

function etatRelais({ possible, coupe, trop_gros, echec, photos }, local) {
  if (!possible) return local ? "Charge d'abord une base à la main : elle apporte la clé" : "Impossible sur ce serveur : utilise l'export";
  if (coupe === "retour") return "Coupée par le retour en arrière, que le prochain téléphone aurait annulé";
  if (coupe) return "Coupée : seule une base chargée à la main compte";
  if (echec) return `Le paquet apporté le ${quand(echec.quand)} n'est pas passé : ${echec.pourquoi}`;
  if (trop_gros) return "La base est devenue trop grosse pour les téléphones : utilise l'export";
  if (local) return photos ? `Autorisée. Photos pas encore arrivées : ${photos}` : "Autorisée";
  return app.etat.partage.actif ? "Autorisée : chaque téléphone emporte les données" : "Autorisée. Avant le partage, seuls les téléphones du staff emportent les données";
}

export function vueRelais() {
  const { relais, local } = app.etat.echange;
  return [
    el("h2", {}, "Mise à jour par les téléphones"),
    el("p", { class: "doux petit note" }, "Un téléphone qui ouvre l'appli avec du réseau emporte les données du site. Quand il ouvre l'appli dans la salle, elle se met à jour toute seule. Il ne peut ni les lire ni les changer."),
    el("div", { class: "liste-groupee" },
      el("div", { class: "ligne" },
        el("span", { class: "ligne-texte" }, local ? "Dans la salle" : "Sur le site", el("span", { class: "doux petit" }, etatRelais(relais, local))),
        relais.possible && el("button", { class: "btn petit-bouton", type: "button", onclick: () => envoyer("echange/relais", { actif: Boolean(relais.coupe) }) }, relais.coupe ? "Autoriser" : "Couper")),
      el("div", { class: "ligne" }, el("span", { class: "ligne-texte" }, "Ce téléphone",
        el("span", { class: "doux petit" }, garde ? `Porte les données du ${quand(garde.exporte_le)} (${Math.ceil(garde.octets / 1000)} ko)` : "Ne porte rien pour l'instant")))),
  ];
}
