import { app, el, envoyer, dateCourte, pluriel } from "./commun.js";
import { euros } from "./paiement.js";

/* Le gîte et la salle, pour les pages d'Argent (argent.js) : ma part et son calcul, et, pour celui qui a avancé
   l'argent, le suivi de chacun. Le suivi sert aussi à Staff > Gîte et salle. Payer et confirmer : argent.js. */

const LIEU = { gite: "Gîte", salle: "Salle" };
const QUOI = ["gite", "salle"];

function barre(fait, total) {
  const pourcent = total > 0 ? Math.min(100, Math.round(100 * fait / total)) : 0;
  return el("div", { class: "barre-progres", role: "progressbar", "aria-valuenow": pourcent, "aria-valuemin": 0, "aria-valuemax": 100 },
    el("span", { style: `width: ${pourcent}%` }));
}

/* Ma part, qu'on puisse déjà la payer ou non. */
export const maPart = quoi => app.etat.creances[quoi].hebergeur ? 0 : app.etat.creances[quoi].part;

/* Où j'en suis pour un lieu, en une phrase. */
function etatPart(quoi) {
  const b = app.etat.creances[quoi], reglage = app.etat.gite[quoi];
  if (b.exempte) return "Tu es exempté";
  if (!reglage.montant) return "Le montant n'est pas encore fixé";
  if (b.hebergeur) return "Tu as avancé l'argent : ta part est déjà déduite";
  if (!reglage.ouverture) return b.part ? "Estimation : elle bouge encore avec les inscriptions" : "Donne d'abord tes dates";
  if (!b.part && b.retard) return `Arrivé après l'ouverture des paiements : ${euros(b.retard)} à rembourser aux autres ploucs`;
  if (!b.part) return "Tu n'as pas de part à payer";
  return [
    b.confirme > 0 && `payé ${euros(b.confirme)}`,
    b.declare > 0 && `${euros(b.declare)} à confirmer par ${reglage.hebergeur}`,
    b.reste - b.declare > 0 && `reste ${euros(b.reste - b.declare)}`,
    b.reste < 0 && `${euros(-b.reste)} de trop : ${reglage.hebergeur} te les doit`,
    b.efface > 0 && `${euros(b.efface)} effacés par le staff`,
    b.reporte > 0 && `${euros(b.reporte)} à régler plus tard`,
    b.retard > 0 && `${euros(b.retard)} de nuits en plus à rembourser aux autres`,
  ].filter(Boolean).join(", ").replace(/^./, c => c.toUpperCase());
}

function mesParts() {
  const c = app.etat.creances, limite = app.etat.gite.limite_paiement;
  return [
    el("div", { class: "liste-groupee" }, QUOI.map(q => el("div", { class: "ligne" },
      el("span", { class: "ligne-texte" }, LIEU[q], el("span", { class: "doux petit" }, etatPart(q))),
      maPart(q) > 0 && el("span", { class: "ligne-valeur montant" }, euros(maPart(q)))))),
    c.gite.nuits_figees != null && c.gite.nuits_figees !== c.mes_nuits
      && el("p", { class: "doux petit note" }, `Ta part compte tes ${pluriel(c.gite.nuits_figees, "nuit")} à l'ouverture des paiements. Tu en as ${c.mes_nuits} aujourd'hui.`),
    limite && el("p", { class: "note" + (c.limite_passee ? " alerte-texte" : "") }, `À payer avant le ${dateCourte(limite)}/${limite.slice(0, 4)}.`),
  ];
}

/* D'où viennent les montants : ma part, puis le calcul avec les vrais chiffres. */
export function methode() {
  const c = app.etat.creances, g = app.etat.gite;
  const gite = c.gite, salle = c.salle;
  const prix = gite.nuitees ? Math.round(g.gite.montant / gite.nuitees) : 0;
  const egale = g.salle.repartition === "egale";
  return [mesParts(), el("section", { class: "carte methode separe" },
    g.gite.repartition === "egale" ? [
      el("p", {}, "Le gîte se partage à parts égales entre ceux qui viennent, quelle que soit la durée."),
      g.gite.montant > 0 && gite.nb_parts > 0 && el("p", { class: "calcul" }, `${euros(g.gite.montant)} / ${pluriel(gite.nb_parts, "plouc")} = ${euros(Math.round(g.gite.montant / gite.nb_parts))}`),
    ] : [
      el("p", {}, "Le gîte, c'est l'endroit où l'on dort : chacun paie ses nuits. Plus on est nombreux, moins la nuitée coûte cher."),
      g.gite.montant > 0 && gite.nuitees > 0 && [
        el("p", { class: "calcul" }, `${euros(g.gite.montant)} / ${pluriel(gite.nuitees, "nuitée")} = ${euros(prix)} la nuitée`),
        gite.part > 0 && !gite.hebergeur && el("p", { class: "calcul" }, `${euros(prix)} × ${pluriel(gite.nuits_figees ?? c.mes_nuits, "nuit")} = ${euros(gite.part)} (arrondi au centime)`)],
    ],
    el("p", {}, egale
      ? "La salle, c'est la vie de la semaine : elle se partage à parts égales entre ceux qui viennent, quelle que soit la durée."
      : "La salle se répartit au prorata des nuits."),
    g.salle.montant > 0 && salle.nb_parts > 0 && el("p", { class: "calcul" }, egale
      ? `${euros(g.salle.montant)} / ${pluriel(salle.nb_parts, "plouc")} = ${euros(Math.round(g.salle.montant / salle.nb_parts))}`
      : `${euros(g.salle.montant)} / ${pluriel(salle.nuitees, "nuitée")} = ${euros(salle.nuitees ? Math.round(g.salle.montant / salle.nuitees) : 0)} la nuitée`),
    el("p", { class: "doux petit" }, "Les centimes en trop vont à l'hébergeur. À l'ouverture des paiements, les parts sont figées.",
      g.nb_exemptes.gite + g.nb_exemptes.salle > 0 && ` Personnes exemptées : ${g.nb_exemptes.gite} pour le gîte, ${g.nb_exemptes.salle} pour la salle.`))];
}

/* --- Celui qui a avancé l'argent ------------------------------------------------------------------------------- */

export const hebergeurDe = () => QUOI.filter(q => app.etat.creances[q].hebergeur && app.etat.creances[q].suivi);
const manqueDe = b => b.suivi.filter(s => !s.hebergeur).reduce((t, s) => t + Math.max(0, s.reste), 0);

export const resumeHebergeur = () => hebergeurDe().map(q => {
  const manque = manqueDe(app.etat.creances[q]);
  return `${LIEU[q]} : ${manque ? `il manque ${euros(manque)}` : "tout est payé"}`;
}).join(" · ");

/* #argent/hebergeur : avancé, reçu, manquant, et le suivi de chacun. Les paiements à confirmer sont dans « On te doit ». */
export function vueHebergeur() {
  const lieux = hebergeurDe();
  if (!lieux.length) return el("p", { class: "doux" }, "Tu n'as rien avancé pour le gîte ni pour la salle.");
  const attente = app.etat.argent.a_confirmer.length;
  return [
    attente > 0 && el("a", { class: "btn principal large", href: "#argent/recevoir" }, `${pluriel(attente, "paiement")} à confirmer`),
    lieux.map(q => {
      const b = app.etat.creances[q];
      return [el("h2", {}, LIEU[q]), el("section", { class: "carte" },
        el("p", {}, `Avancé ${euros(b.avance)}, reçu ${euros(b.recu)}, il manque ${euros(manqueDe(b))}.`), barre(b.recu, b.avance - (b.part || 0))),
      suivi(q, b)];
    }),
  ];
}

/* Le suivi par plouc (aussi dans Staff > Gîte et salle) : part, payé, reste ; « Accepter le report » après la date limite. */
export function suivi(quoi, b) {
  const lignes = b.suivi.filter(s => !s.hebergeur);
  if (!lignes.length) return el("p", { class: "doux note" }, "Personne n'a encore de part.");
  return el("div", { class: "tableau-defile" }, el("table", { class: "tableau-suivi" },
    el("thead", {}, el("tr", {}, ["Nom", "Nuits", "Part", "Payé", "Reste", ""].map(t => el("th", {}, t)))),
    el("tbody", {}, lignes.sort((a, z) => z.reste - a.reste).map(s => el("tr", {},
      el("td", {}, s.nom), el("td", {}, String(s.nuits)), el("td", {}, euros(s.part)),
      el("td", {}, euros(s.confirme), s.declare > 0 && el("span", { class: "doux petit" }, ` (+${euros(s.declare)})`)),
      el("td", { class: s.reste > 0 ? "du" : "" }, euros(s.reste), s.reporte > 0 && el("span", { class: "doux petit" }, ` (report ${euros(s.reporte)})`),
        s.efface > 0 && el("span", { class: "doux petit" }, ` (effacé ${euros(s.efface)})`)),
      el("td", {}, s.reste > 0 && app.etat.creances.limite_passee && el("button", {
        class: "discret", type: "button",
        onclick: () => { if (confirm(`Reporter les ${euros(s.reste)} de ${s.nom} ? Ils deviennent une dette envers l'hébergeur.`)) envoyer("creances/reporter", { qui: s.nom, quoi }); },
      }, "Accepter le report")))))));
}
