import { app, el, avatar, compte, jourCourt, pluriel } from "./commun.js";
import { LIBELLES, creneauxDe, nuitsDe, presenceDe, venants } from "./sejour.js";
import { mesDates, vueGroupe } from "./presence.js";
import { blocCouchage } from "./fiche.js";
import { resumeLits, avecQui, litAPrendre, vueLit, vueNuits } from "./lits.js";
import { widget, chiffre, valeur, sous, etat, widgets } from "./tableau.js";

/* #sejour : mon séjour d'un coup d'œil, chaque bloc a sa page courte :
   - #sejour/dates    : quand j'arrive et quand je repars, « Je ne viens pas » (presence.js) ;
   - #sejour/lit      : un lit pour tout mon séjour ; #sejour/nuits : nuit par nuit (lits.js) ;
   - #sejour/affaires : ce que j'apporte pour dormir (fiche.js) ;
   - #sejour/groupe   : qui est là, et quand (presence.js). */

const point = p => `${jourCourt(p.date)}, ${LIBELLES[p.creneau].toLowerCase()}`;

function apporte() {
  const m = compte(app.moi);
  if (m.matelas == null || m.duvets == null) return null;
  const choses = [m.matelas > 0 && `${m.matelas} matelas`, m.duvets > 0 && pluriel(m.duvets, "duvet")].filter(Boolean);
  return choses.length ? choses.join(", ") : "Rien";
}

/* Cinq ronds au plus (le « +N » compte pour un) : c'est ce qui tient dans un bloc étroit, sur téléphone. */
export function pileAvatars(noms) {
  const montres = noms.length > 5 ? 4 : 5;
  return noms.length > 0 && el("span", { class: "pile-avatars" }, noms.slice(0, montres).map(n => avatar(n, 28)),
    noms.length > montres && el("span", { class: "pile-plus" }, `+${noms.length - montres}`));
}

/* Une pastille par nuit du séjour : pleine si j'y dors. */
export function friseNuits() {
  const miennes = new Set(nuitsDe(app.moi));
  return el("span", { class: "frise-nuits", "aria-hidden": "true" }, app.etat.sejour.nuits.map(n =>
    el("span", { class: miennes.has(n) ? "pleine" : "", title: jourCourt(n) })));
}

export function widgetQuiVient() {
  const noms = venants().sort((a, b) => a.localeCompare(b, "fr"));
  return widget("#sejour/groupe", "fa-presence", "Qui est là", [chiffre(noms.length, noms.length > 1 ? "ploucs" : "plouc"), pileAvatars(noms)]);
}

export function widgetLit() {
  const nuits = nuitsDe(app.moi).length;
  return widget("#sejour/lit", "fa-lit", "Je dors", [
    valeur(nuits ? resumeLits() : "Pas encore de dates"), avecQui() && sous(avecQui()), litAPrendre() && etat("Il reste des lits", "dois")]);
}

function vueSejour() {
  const moi = presenceDe(app.moi);
  if (!moi) {
    return [mesDates(), widgets(widgetQuiVient())];
  }
  const nuits = nuitsDe(app.moi).length;
  const affaires = apporte();
  return widgets(
    widget("#sejour/dates", "fa-presence", "Mes dates", [
      chiffre(nuits, nuits > 1 ? "nuits" : "nuit"),
      valeur(`${point(moi.arrivee)} → ${point(moi.depart)}`),
      friseNuits(),
      moi.hors ? etat("Les dates du séjour ont changé : vérifie", "dois") : sous("Changer mes dates, ou dire que je ne viens pas"),
    ], { large: true }),
    widgetLit(),
    widget("#sejour/affaires", "fa-literie", "J'apporte", [valeur(affaires || "À dire"), !affaires && nuits > 0 && etat("Matelas ? Duvet ?", "dois")]),
    widgetQuiVient(),
    widget("#repas", "fa-repas", "Je mange", [chiffre(moi.repas.length, "repas")]));
}

const PAGES = {
  dates: ["Mes dates", mesDates], lit: ["Où je dors", vueLit], affaires: ["Ce que j'apporte", () => blocCouchage(compte(app.moi))],
  groupe: ["Qui est là", vueGroupe],
};

export function ecranSejour(argument) {
  if (argument === "nuits") return { titre: "Lit par nuit", retour: ["#sejour/lit", "Où je dors"], vue: vueNuits };
  const page = PAGES[argument];
  return page ? { titre: page[0], retour: ["#sejour", "Mon séjour"], vue: page[1] } : { titre: "Mon séjour", vue: vueSejour };
}

export function resumeSejour() {
  if (app.etat.gite.tardif) return "Inscription à faire accepter";
  if (!creneauxDe(presenceDe(app.moi)).length) return app.etat.ne_vient_pas ? "Je ne viens pas" : "Dis quand tu viens";
  const nuits = nuitsDe(app.moi).length;
  return nuits ? `${pluriel(nuits, "nuit")} · ${resumeLits()}` : "Pas de nuit au gîte";
}
