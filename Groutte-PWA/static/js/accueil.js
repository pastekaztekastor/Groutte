import { app, el, icone, compte, estStaff, nombreNouveautes, jourCourt, pluriel, iso } from "./commun.js";
import { presenceDe, nuitsDe } from "./sejour.js";
import { widget, chiffre, sous, widgets } from "./tableau.js";
import { depensesGardees } from "./depenses.js";
import { afaireArgent, aConfirmerArgent, widgetArgent } from "./argent.js";
import { widgetLit, widgetQuiVient } from "./mon-sejour.js";
import { widgetRepas } from "./repas.js";
import { litAPrendre } from "./lits.js";
import { nonLus } from "./pings.js";
import { enAttente } from "./validation.js";
import { widgetTournois } from "./tournois.js";
import { aFaireGages, widgetGages } from "./gages.js";
import { ligneSalle } from "./lieu.js";

/* # : l'accueil, le tableau de bord de tout le reste : le compte à rebours, quoi de neuf, ce qui m'attend, puis un bloc
   par rubrique, qui s'ouvre sur sa page. Chaque rubrique dessine son bloc ; rien n'est recalculé ici. */

/* Le compte à rebours : J-12 avant, « Jour 3 sur 7 » pendant, puis « C'est fini ». Le seul grand chiffre de la page. */
function compteARebours() {
  const s = app.etat.sejour;
  const aujourdhui = iso(new Date());
  const jours = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);
  let grand, texte;
  if (aujourdhui < s.debut) [grand, texte] = [`J-${jours(aujourdhui, s.debut)}`, `avant la Groutte · du ${jourCourt(s.debut)} au ${jourCourt(s.fin)}`];
  else if (aujourdhui <= s.fin) [grand, texte] = [`Jour ${jours(s.debut, aujourdhui) + 1}`, `sur ${s.jours.length} · jusqu'au ${jourCourt(s.fin)}`];
  else [grand, texte] = ["C'est fini", `du ${jourCourt(s.debut)} au ${jourCourt(s.fin)}`];
  return el("a", { class: "widget large widget-hero", href: "#sejour" }, el("span", { class: "hero-chiffre" }, grand), sous(texte));
}

/* Quoi de neuf : en haut, comme la cloche des autres applis. Rien de neuf : une ligne discrète, pour relire les anciens. */
function nouveautes() {
  const pings = nonLus();
  const forum = nombreNouveautes("forum");
  const annonce = app.etat.pings.filter(p => !p.lu && p.genre === "annonce").sort((a, b) => b.quand.localeCompare(a.quand))[0];
  return widget("#pings", "fa-cloche", "Quoi de neuf", [
    pings ? chiffre(pings, pings > 1 ? "nouvelles" : "nouvelle") : sous("Rien de nouveau"),
    annonce && el("span", { class: "widget-annonce" }, el("strong", {}, annonce.titre), " ", annonce.texte),
    forum > 0 && sous(`${pluriel(forum, "fil")} du forum avec du nouveau`),
  ], { large: true });
}

/* Ce qui m'attend : une liste courte, chaque point avec sa page. Vide : « Tout est en ordre ». */
function aFaire() {
  const m = compte(app.moi);
  const g = app.etat.gite;
  const compta = app.etat.compta;
  const moi = presenceDe(app.moi);
  const nuits = nuitsDe(app.moi).length;
  const sansMoyen = !Object.keys(app.etat.moi.paiement || {}).some(k => k !== "prefere")
    && (compta.on_me_doit.length > 0 || g.sans_moyen?.includes(app.moi));
  const points = [
    aConfirmerArgent() > 0 && ["#argent/recevoir", `Dire si tu as bien reçu ${pluriel(aConfirmerArgent(), "paiement")}`],
    ...afaireArgent(),
    g.tardif && ["#sejour/dates", "Faire accepter mon inscription"],
    !g.tardif && !moi && !app.etat.ne_vient_pas && ["#sejour/dates", "Dire quand je viens"],
    moi?.hors && ["#sejour/dates", "Vérifier mes dates"],
    litAPrendre() && ["#sejour/lit", "Prendre un lit"],
    nuits > 0 && (m.matelas == null || m.duvets == null) && ["#sejour/affaires", "Dire ce que j'apporte pour dormir"],
    (!m.prenom || !m.telephone) && ["#fiche", "Compléter ma fiche"],
    ...app.etat.depenses.filter(d => d.auteur === app.moi && d.etat === "brouillon" && d.refus).map(d => ["#depenses/" + d.id, `Corriger « ${d.motif || "sans motif"} »`]),
    ...depensesGardees().filter(x => x.erreur).map(x => ["#depenses/tel-" + x.id, `Corriger « ${x.corps.motif || "sans motif"} », pas encore partie`]),
    ...aFaireGages(),
    sansMoyen && ["#rembourser", "Dire comment me payer"],
  ].filter(Boolean);
  return el("section", { class: "widget large widget-liste" },
    el("span", { class: "widget-titre" }, icone("fa-valider"), points.length ? `À faire (${points.length})` : "À faire"),
    points.length
      ? el("ul", {}, points.map(([lien, texte]) => el("li", {}, el("a", { href: lien }, el("span", { class: "case", "aria-hidden": "true" }), texte))))
      : sous("Tout est en ordre."));
}

function staff() {
  const nombres = [
    ["#validation", enAttente().filter(d => d.auteur !== app.moi).length, "à valider"],
    ["#validation", app.etat.depenses.filter(d => d.etat === "brouillon" && d.auteur !== app.moi).length, "brouillons"],
    ["#gite-salle", app.etat.gite.tardifs?.length || 0, "tardifs"],
  ];
  return el("section", { class: "widget large widget-staff" },
    el("span", { class: "widget-titre" }, icone("fa-staff"), "Staff"),
    el("span", { class: "trio" }, nombres.map(([lien, n, libelle]) =>
      el("a", { href: lien, class: n ? "" : "zero" }, el("span", { class: "widget-chiffre" }, n), el("span", { class: "widget-sous" }, libelle)))));
}

export function vueAccueil() {
  return [ligneSalle(), widgets(
    compteARebours(),
    nouveautes(),
    aFaire(),
    widgetArgent(), widgetRepas(),
    widgetLit(), widgetQuiVient(),
    widgetTournois(widget),
    widgetGages(),
    estStaff() && staff())];
}
