import { app, el, icone, avatar, compte, envoyer, ouvrirModale, ouvrirFeuille, notifier, dateCourte, ilYa, lienContact, pluriel, saisie, oublier } from "./commun.js";
import { euros, enSaisie, lireEuros, moyensPaiement, moyenRenseigne, MOYENS } from "./paiement.js";
import { widget, chiffre, valeur, sous, etat, widgets } from "./tableau.js";
import { sansInternet } from "./lieu.js";
import { hebergeurDe, maPart, methode, resumeHebergeur, vueHebergeur } from "./creances.js";
import { depensesVisibles, mesDepenses, resumeDepenses } from "./depenses.js";

/* #argent : tout ce que je dois, une ligne par personne à payer, que ce soit pour le gîte, la salle ou des courses
   (argent.py les additionne). « Payer » est sur la première page ; le reste a chacun sa page courte :
   - #payer/<nom>       : ses moyens de paiement, puis « J'ai payé » ;
   - #argent/recevoir   : ce qu'on me doit, et ce qu'on dit m'avoir payé, à confirmer ;
   - #argent/calcul     : d'où viennent les montants du gîte et de la salle ;
   - #argent/historique : tout ce qui a fait bouger mes comptes ;
   - #argent/hebergeur  : pour celui qui a avancé le gîte ou la salle, le suivi de chacun ;
   - #depenses          : ce que j'ai payé pour les autres (depenses.js). */

const NOMS = { gite: "le gîte", salle: "la salle" };
const ETATS = { remboursee: "remboursée", partielle: "remboursée en partie", "a-rembourser": "à rembourser" };
const TYPES = { depense: "", report: "Report", avoir: "Avoir", manque: "Manque", retard: "Nuits en plus", remboursement: "Remboursement", grace: "Grâce", manuelle: "" };
export const enumerer = noms => noms.length > 1 ? `${noms.slice(0, -1).join(", ")} et ${noms.at(-1)}` : noms[0] || "";
const majuscule = t => t.charAt(0).toUpperCase() + t.slice(1);
const aUneLimite = x => x.lignes.some(l => l.quoi !== "dettes");

/* « avant le 27/12 », pour le gîte et la salle seulement : les autres dettes n'ont pas de date. */
function limite() {
  const l = app.etat.gite.limite_paiement;
  return l ? app.etat.creances.limite_passee ? `à payer depuis le ${dateCourte(l)}` : `avant le ${dateCourte(l)}` : "";
}

/* Pourquoi je dois cet argent, en peu de mots : « Le gîte, Courses Leclerc et 2 autres ». */
function raisons(x) {
  const noms = x.lignes.filter(l => l.quoi !== "dettes").map(l => NOMS[l.quoi]);
  if (x.lignes.some(l => l.quoi === "dettes")) {
    const detail = (app.etat.compta.je_dois.find(l => l.nom === x.nom)?.detail || []).filter(d => d.etat !== "remboursee");
    const motifs = detail.map(d => [TYPES[d.type], d.libelle].filter(Boolean).join(" : "));
    noms.push(...motifs.slice(0, 2));
    if (motifs.length > 2) noms.push(`${motifs.length - 2} autre${motifs.length > 3 ? "s" : ""}`);
    if (!motifs.length) noms.push("les dépenses du groupe");
  }
  return majuscule(enumerer(noms));
}

/* Le détail d'une dette, dépense par dépense (en mode direct seulement : sinon, il n'y a pas de détail). */
function detail(titre, elements) {
  ouvrirFeuille(titre, el("div", { class: "liste-groupee" }, elements.map(e => el(e.lien ? "a" : "div", { class: "ligne", href: e.lien || null },
    el("span", { class: "ligne-texte" }, e.texte, e.sous && el("span", { class: "doux petit" }, e.sous)),
    el("span", { class: "ligne-valeur" }, euros(e.montant))))));
}

const elementsDette = liste => liste.slice().reverse().map(e => ({
  lien: e.ref && e.type === "depense" ? "#depenses/" + e.ref : "", montant: e.montant,
  texte: [TYPES[e.type], e.libelle].filter(Boolean).join(" : "),
  sous: [e.date && dateCourte(e.date.slice(0, 10)), ETATS[e.etat]].filter(Boolean).join(" · "),
}));

function detailAPayer(x) {
  detail(`Ce que je dois à ${x.nom}`, [
    ...x.lignes.filter(l => l.quoi !== "dettes").map(l => ({ texte: majuscule(NOMS[l.quoi]), sous: limite(), montant: l.montant, lien: "#argent/calcul" })),
    ...elementsDette(app.etat.compta.je_dois.find(l => l.nom === x.nom)?.detail || []),
  ]);
}

function ligneAPayer(x) {
  return el("div", { class: "ligne ligne-dette" },
    el("button", { type: "button", class: "qui-lien", "aria-label": `Détail de ce que je dois à ${x.nom}`, onclick: () => detailAPayer(x) },
      avatar(x.nom, 40), el("span", { class: "ligne-texte" }, el("strong", {}, x.nom),
        el("span", { class: "doux petit" }, raisons(x)),
        aUneLimite(x) && limite() && el("span", { class: "alerte-texte petit" }, limite()))),
    el("span", { class: "montant" }, euros(x.montant)),
    el("a", { class: "btn principal petit-bouton", href: "#payer/" + encodeURIComponent(x.nom) }, "Payer"));
}

/* En grand : ce que je dois payer maintenant. Tout est payé : ce qu'on me doit, sinon « Rien à payer ». */
function total() {
  const { total: du, a_payer: lignes } = app.etat.argent;
  const recevoir = aRecevoir();
  const texte = du ? `Tu dois ${euros(du)}` : recevoir ? `On te doit ${euros(recevoir)}` : "Rien à payer";
  return el("section", { class: "solde", style: `--t-vert: ${!du && recevoir ? 100 : 0}%; --t-rouge: ${du ? 100 : 0}%` },
    el("strong", {}, texte),
    lignes.length > 1 && el("span", { class: "doux petit" }, `à ${lignes.length} personnes`),
    app.etat.compta.cloture && el("span", { class: "doux petit" }, "Comptes clôturés"));
}

const aRecevoir = () => app.etat.compta.on_me_doit.reduce((t, l) => t + l.montant, 0);
const VISIBLES = 4;   // au-delà, la liste a sa page : le tableau de bord tient sur un écran

export function vueArgent() {
  const a = app.etat.argent;
  const recevoir = aRecevoir(), confirmer = a.a_confirmer.length;
  return [
    total(),
    a.a_payer.length > 0 && el("div", { class: "liste-groupee" },
      a.a_payer.slice(0, a.a_payer.length > VISIBLES ? VISIBLES - 1 : VISIBLES).map(ligneAPayer),
      a.a_payer.length > VISIBLES && el("a", { class: "ligne", href: "#argent/payer" },
        el("span", { class: "ligne-texte" }, `Voir les ${a.a_payer.length - VISIBLES + 1} autres`), icone("chevron-droite"))),
    a.attente.length > 0 && el("p", { class: "doux petit note" }, `Déjà payé, pas encore confirmé : ${enumerer(a.attente.map(x => `${euros(x.montant)} à ${x.nom}`))}.`),
    a.bientot.length > 0 && el("p", { class: "doux petit note" },
      `Bientôt : environ ${euros(a.bientot.reduce((t, x) => t + x.montant, 0))} pour ${enumerer(a.bientot.map(x => NOMS[x.quoi]))}. Rien à faire pour l'instant.`),
    depensesVisibles() && el("div", { class: "actions" },
      el("a", { class: "btn large", href: "#depenses/nouvelle" }, icone("fa-ajouter"), "J'ai payé pour les autres")),
    widgets(
      widget("#argent/recevoir", "fa-comptes", "On te doit", [
        chiffre(euros(recevoir)),
        confirmer > 0 ? etat(`${confirmer} à confirmer`, "dois") : sous(recevoir ? pluriel(app.etat.compta.on_me_doit.length, "personne") : "Personne ne te doit rien"),
      ]),
      (depensesVisibles() || mesDepenses().length > 0) && widget("#depenses", "fa-depenses", "Ce que j'ai payé", [
        chiffre(euros(mesDepenses().reduce((t, d) => t + d.montant, 0))), sous(resumeDepenses())]),
      widget("#argent/calcul", "fa-gite", "Gîte et salle", [chiffre(euros(maPart("gite") + maPart("salle"))), sous("Ma part, et le calcul")]),
      widget("#argent/historique", "fa-suivi", "Historique", [chiffre(app.etat.compta.historique.length, app.etat.compta.historique.length > 1 ? "lignes" : "ligne"), sous("Tout ce qui a compté")]),
      hebergeurDe().length > 0 && widget("#argent/hebergeur", "fa-creances", "Ce que j'ai avancé pour le groupe", [valeur(resumeHebergeur())], { large: true })),
  ];
}

export function vueAPayer() {
  const lignes = app.etat.argent.a_payer;
  return lignes.length ? el("div", { class: "liste-groupee" }, lignes.map(ligneAPayer)) : el("p", { class: "doux" }, "Rien à payer.");
}

/* --- Payer quelqu'un ------------------------------------------------------------------------------------------- */

/* Les anciennes adresses « #payer/gite » et « #payer/salle » (des notifications déjà parties) : l'hébergeur. */
export const aPayerA = argument => ["gite", "salle"].includes(argument) ? app.etat.gite[argument].hebergeur : argument;

export function vuePayer(nom) {
  const x = app.etat.argent.a_payer.find(l => l.nom === nom);
  if (!x) return [el("p", { class: "doux" }, nom ? `Tu n'as rien à payer à ${nom}.` : "Rien à payer."), el("a", { class: "btn large", href: "#argent" }, "Retour à Argent")];
  const p = app.etat.paiements_de?.[nom] || {};
  const cle = "payer." + nom;
  const champ = saisie(cle, { valeur: enSaisie(x.montant), inputmode: "decimal", autocomplete: "off", "aria-label": "Montant en euros" });
  const declarer = async ev => {
    ev.preventDefault();
    const montant = lireEuros(champ.value);
    if (!montant) return notifier("Indique un montant valable, par exemple 12,50.");
    if (montant > x.montant && !confirm(`${euros(montant)}, c'est plus que les ${euros(x.montant)} que tu dois. ${nom} te devra la différence. Continuer ?`)) return;
    if (!await envoyer("argent/payer", { a: nom, montant })) return;
    oublier(cle);
    notifier(`C'est noté : ${nom} va confirmer.`, true);
    location.replace("#argent");
  };
  return [
    el("section", { class: "carte entete-paiement" }, avatar(nom, 48),
      el("div", {}, el("strong", {}, `${euros(x.montant)} à ${nom}`), el("p", { class: "doux petit" }, raisons(x)))),
    el("p", { class: "doux petit note" }, "L'appli ne fait pas de virement : paie avec un de ces moyens, puis dis-le en bas de la page."),
    sansInternet("Pas d'internet à la salle : PayPal, Lydia, Revolut et ta banque ne s'ouvriront que si ton téléphone capte. Déclare seulement ce qui est vraiment payé."),
    Object.keys(MOYENS).some(m => moyenRenseigne(p, m))
      ? el("div", { class: "moyens" }, moyensPaiement(nom, p, x.montant, `Groutte - ${app.moi}`))
      : el("section", { class: "carte" }, el("p", {}, `${nom} n'a pas dit comment on peut le payer : demande-lui.`),
        el("a", { class: "btn large", href: lienContact(nom) }, `Contacter ${nom}`)),
    el("h2", {}, "C'est fait ?"),
    el("form", { class: "carte", onsubmit: declarer },
      el("label", { class: "champ" }, "Montant payé (en euros)", champ),
      el("button", { class: "btn principal large", type: "submit" }, "J'ai payé")),
    aUneLimite(x) && app.etat.creances.limite_passee && el("p", { class: "note" }, el("a", { href: "#contact" }, "Je ne peux pas payer tout de suite")),
  ];
}

/* --- Ce qu'on me doit --------------------------------------------------------------------------------------------- */

function faireGrace(ligne) {
  const champ = el("input", { inputmode: "decimal", value: enSaisie(ligne.montant), "aria-label": "Montant en euros" });
  ouvrirModale(`Faire grâce à ${ligne.nom}`, [
    el("label", { class: "champ" }, "Montant (en euros)", champ),
    el("p", { class: "doux petit" }, `Tu renonces à tout ou partie des ${euros(ligne.montant)} que ${ligne.nom} te doit. C'est irréversible, et c'est toi qui absorbes le montant. ${ligne.nom} sera prévenu.`),
  ], "Faire grâce", async () => {
    const montant = lireEuros(champ.value);
    if (!montant) { notifier("Indique un montant valable."); return false; }
    if (!confirm(`Faire grâce de ${euros(montant)} à ${ligne.nom} ? C'est définitif.`)) return false;
    return envoyer("comptes/grace", { qui: ligne.nom, montant });
  });
}

/* Relancer : sans notifications, la personne ne verra la relance qu'à sa prochaine ouverture de l'appli (Pings reçus). */
async function relancer(l) {
  const go = async () => { if (await envoyer("comptes/relancer", { qui: l.nom })) { notifier(`${l.nom} a reçu un petit rappel.`, true); return true; } return false; };
  if (compte(l.nom)?.notifs) return go();
  ouvrirModale(`Relancer ${l.nom}`, [
    el("p", {}, `${l.nom} n'a pas les notifications. Il verra ta relance à sa prochaine ouverture de l'appli, mais tu ferais mieux de le prévenir aussi autrement.`),
    el("a", { class: "btn large", href: lienContact(l.nom) }, "Son contact"),
  ], "Relancer quand même", go);
}

/* On dit m'avoir payé : les deux boutons sous le nom, ils ne tiennent pas à côté sur un téléphone étroit. */
function aConfirmer(p) {
  const refuser = () => { if (confirm(`Tu n'as rien reçu de ${p.nom} ? Le paiement sera annulé.`)) envoyer("argent/confirmer", { lot: p.lot, recu: false }); };
  const quoi = p.quoi.filter(q => q !== "dettes").map(q => NOMS[q]);
  if (p.quoi.includes("dettes")) quoi.push("des dépenses");
  return el("div", { class: "ligne ligne-dette colonne" },
    el("div", { class: "rangee-dette" }, avatar(p.nom, 40),
      el("span", { class: "ligne-texte" }, el("strong", {}, p.nom), el("span", { class: "doux petit" }, `${majuscule(enumerer(quoi))} · ${ilYa(p.quand)}`)),
      el("span", { class: "montant" }, euros(p.montant))),
    el("div", { class: "rangee a-droite" },
      el("button", { class: "btn petit-bouton", type: "button", onclick: refuser }, "Rien reçu"),
      el("button", { class: "btn principal petit-bouton", type: "button", onclick: () => envoyer("argent/confirmer", { lot: p.lot, recu: true }) }, "Bien reçu")));
}

function quiMeDoit(l) {
  const attente = l.attente.reduce((t, r) => t + r.montant, 0);
  return el("div", { class: "ligne ligne-dette colonne" },
    el("div", { class: "rangee-dette" },
      el("button", { type: "button", class: "qui-lien", disabled: !l.detail.length, onclick: () => detail(`Ce que ${l.nom} me doit`, elementsDette(l.detail)) },
        avatar(l.nom, 40), el("span", { class: "ligne-texte" }, el("strong", {}, l.nom),
          attente > 0 && el("span", { class: "doux petit" }, `dit avoir payé ${euros(attente)}`))),
      el("span", { class: "montant" }, euros(l.montant))),
    el("div", { class: "rangee a-droite" },
      el("button", { class: "discret", type: "button", disabled: !l.relance, title: l.relance ? null : "Une relance par 24 h au plus",
        onclick: () => relancer(l) }, "Relancer", compte(l.nom)?.notifs === false && icone("cloche-barree")),
      el("button", { class: "discret", type: "button", onclick: () => faireGrace(l) }, "Faire grâce")));
}

export function vueRecevoir() {
  const confirmer = app.etat.argent.a_confirmer;
  const dus = app.etat.compta.on_me_doit.filter(l => l.montant > 0);
  const sansMoyen = !Object.keys(MOYENS).some(m => moyenRenseigne(app.etat.moi.paiement || {}, m));
  return [
    confirmer.length > 0 && [el("h2", {}, "As-tu bien reçu ?"), el("div", { class: "liste-groupee" }, confirmer.map(aConfirmer))],
    dus.length > 0 && [el("h2", {}, "On te doit"), el("div", { class: "liste-groupee" }, dus.map(quiMeDoit))],
    !confirmer.length && !dus.length && el("p", { class: "doux" }, "Personne ne te doit rien pour l'instant."),
    dus.length > 0 && app.etat.compta.mode === "minimum" && el("p", { class: "doux petit note" }, "Pour faire le moins de virements possible, quelqu'un peut te devoir de l'argent sans que tu aies payé pour lui. ",
      el("a", { href: "#faq/direct-ou-minimum" }, "Pourquoi ?")),
    el("a", { class: sansMoyen ? "btn principal large separe" : "btn large separe", href: "#rembourser" }, sansMoyen ? "Dire comment me payer" : "Changer comment on me paie"),
  ];
}

/* --- D'où viennent ces montants ? L'historique ----------------------------------------------------------------------- */

export function vueCalcul() {
  return [
    methode(),
    el("p", { class: "doux petit note" }, "Les courses et les autres dépenses : leur détail est dans ", el("a", { href: "#argent/historique" }, "l'historique"),
      ". Une question ? ", el("a", { href: "#faq/qui-paie-quoi" }, "Qui paie quoi"), "."),
  ];
}

export function vueHistorique() {
  const h = app.etat.compta.historique;
  if (!h.length) return el("p", { class: "doux" }, "Rien pour l'instant.");
  return el("div", { class: "liste-groupee liste-elements" }, h.slice(0, 80).map(x => {
    const avec = x.avec.join(", ");
    const texte = x.type === "remboursement" ? (x.montant > 0 ? `Payé à ${avec}` : `Reçu de ${avec}`)
      : x.type === "grace" && x.par ? `Dette ${x.montant > 0 ? `envers ${avec}` : `de ${avec}`} effacée par le staff (${x.par})${x.libelle ? ` : ${x.libelle}` : ""}`
      : x.type === "grace" ? (x.montant > 0 ? `Grâce de ${avec}` : `Grâce à ${avec}`)
      : x.type === "manuelle" ? `${x.libelle} (${avec}), par le staff (${x.par})`
      : x.type === "depense" ? `${x.libelle} (${x.montant > 0 ? "j'ai payé" : `${avec} a payé`})`
      : `${x.libelle} (${avec})`;
    return el(x.type === "depense" ? "a" : "div", { class: "ligne", href: x.type === "depense" ? "#depenses/" + x.ref : null },
      el("span", { class: "ligne-texte" }, texte, el("span", { class: "doux petit" }, (x.date ? dateCourte(x.date.slice(0, 10)) : "") + (x.office ? " · confirmé d'office" : ""))),
      el("span", { class: "ligne-valeur " + (x.montant > 0 ? "positif" : "negatif") }, (x.montant > 0 ? "+" : "") + euros(x.montant)));
  }));
}

/* --- Le reste de l'appli ------------------------------------------------------------------------------------------------ */

const PAGES = {
  payer: ["À payer", vueAPayer], recevoir: ["On te doit", vueRecevoir], calcul: ["Gîte et salle", vueCalcul],
  historique: ["Historique", vueHistorique], hebergeur: ["Ce que j'ai avancé", vueHebergeur],
};

export function ecranArgent(argument) {
  const page = PAGES[argument];
  return page ? { titre: page[0], retour: ["#argent", "Argent"], vue: page[1] } : { titre: "Argent", vue: vueArgent };
}

export function resumeArgent() {
  const { total: du, a_confirmer: confirmer } = app.etat.argent;
  const recevoir = aRecevoir();
  return [du ? `Tu dois ${euros(du)}` : recevoir ? `On te doit ${euros(recevoir)}` : "Rien à payer", confirmer.length > 0 && `${confirmer.length} à confirmer`].filter(Boolean).join(" · ");
}

/* Pastille : des paiements à confirmer. */
export const aConfirmerArgent = () => app.etat.argent.a_confirmer.length;

/* Le bloc de l'accueil. */
export function widgetArgent() {
  const { total: du, a_payer: lignes, attente } = app.etat.argent;
  const recevoir = aRecevoir();
  return widget("#argent", "fa-comptes", "Argent", [
    chiffre(euros(du || recevoir)),
    etat(du ? "Je dois" : recevoir ? "On me doit" : "Rien à payer", du ? "dois" : recevoir ? "doit" : ""),
    du > 0 && lignes.some(aUneLimite) && limite() ? sous(majuscule(limite())) : attente.length > 0 && sous("Paiement à confirmer par l'autre"),
    aConfirmerArgent() > 0 && sous(`${aConfirmerArgent()} à confirmer par toi`),
  ]);
}

/* Les lignes « Payer » de la liste À faire : la plus urgente nommée, les autres ensemble. */
export const afaireArgent = () => app.etat.argent.a_payer.length > 3
  ? [["#argent", `Payer ${euros(app.etat.argent.total)} à ${app.etat.argent.a_payer.length} personnes`]]
  : app.etat.argent.a_payer.map(x => ["#payer/" + encodeURIComponent(x.nom), `Payer ${euros(x.montant)} à ${x.nom}${aUneLimite(x) && limite() ? `, ${limite()}` : ""}`]);
