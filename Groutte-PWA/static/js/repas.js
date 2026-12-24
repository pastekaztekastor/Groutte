import { app, el, icone, avatar, compte, envoyer, dateCourte, jourCourt, lienContact } from "./commun.js";
import { REPAS, LIBELLES, presenceDe, repasPossibles, repasPris, mangeurs, estGere, commence } from "./sejour.js";
import { caseManger, meConvientPas, nouveauMenu } from "./menu.js";
import { widget, sous, valeur } from "./tableau.js";

/* #repas : les repas qu'on prend ensemble, une ligne chacun : ce qu'on mange, qui cuisine, combien on est, et une seule
   case, « j'y mange ». S'il n'y a qu'un plat, y manger c'est en manger (menu.py) ; s'il y en a plusieurs, on choisit dans
   la page du repas. Seuls les repas gérés par la communauté (Réglages compta, par défaut le soir) sont là.
   - #repas/<date>-<créneau> : un repas, ses plats, ceux qui y mangent, leurs régimes ;
   - #repas/passes           : les repas déjà commencés, figés. */

const platsDe = (j, c) => app.etat.menus.filter(m => m.date === j && m.creneau === c);
const prisPar = (nom, j, c) => repasPris(nom).some(([x, y]) => x === j && y === c);
const present = (j, c) => repasPossibles(app.moi).some(([x, y]) => x === j && y === c);
const geres = () => app.etat.sejour.jours.flatMap(j => REPAS.filter(c => estGere(j, c)).map(c => [j, c]));
const lien = (j, c) => `#repas/${j}-${c}`;
/* Le soir va de soi : c'est le seul repas pris ensemble, sauf réglage du staff. */
const quand = (j, c) => c === "soir" ? jourCourt(j) : `${jourCourt(j)}, ${LIBELLES[c].toLowerCase()}`;

/* La seule case de la page. Elle est figée quand le repas commence, ou quand les comptes sont clôturés. */
function caseRepas(j, c) {
  if (!present(j, c)) return null;
  const pris = prisPar(app.moi, j, c);
  const coche = el("input", { type: "checkbox", class: "case-cocher", checked: pris, disabled: commence(j, c) || Boolean(app.etat.compta.cloture),
    "aria-label": `${quand(j, c)} : j'y mange` });
  coche.onchange = () => {
    // Celui qui cuisine et décoche : on vérifie, ce serait le plus souvent une erreur.
    const mien = platsDe(j, c).find(m => m.auteur === app.moi);
    if (!coche.checked && mien && !confirm(`C'est toi qui cuisines (${mien.plat}). Tu n'y manges pas ?`)) { coche.checked = true; return; }
    envoyer("repas", { date: j, creneau: c, pris: coche.checked });
  };
  return coche;
}

/* Ce qui me concerne à ce repas : je dois choisir mon plat, ou le plat n'est pas noté pour mon régime. */
function alerte(j, c) {
  if (commence(j, c) || !prisPar(app.moi, j, c)) return null;
  const plats = platsDe(j, c);
  const miens = plats.filter(m => m.inscrits.includes(app.moi));
  if (plats.length > 1 && !miens.length) return "Choisis ton plat";
  const regimes = miens.flatMap(meConvientPas);
  return regimes.length ? `Pas noté ${[...new Set(regimes)].join(", ").toLowerCase()}` : null;
}

function ligneRepas([j, c]) {
  const plats = platsDe(j, c);
  const mien = plats.length > 1 && plats.find(m => m.inscrits.includes(app.moi));
  const n = mangeurs(j, c).length;
  const attention = alerte(j, c);
  return el("div", { class: "ligne ligne-menu" },
    el("a", { class: "qui-lien", href: lien(j, c) }, el("span", { class: "ligne-texte" },
      el("span", { class: "doux petit" }, `${quand(j, c)} · ${n} à table`),
      plats.length ? el("strong", {}, mien ? mien.plat : plats.map(m => m.plat).join(" ou ")) : el("span", {}, "Personne ne cuisine encore"),
      plats.length > 0 && el("span", { class: "doux petit" }, `par ${[...new Set((mien ? [mien] : plats).map(m => m.auteur === app.moi ? "moi" : m.auteur))].join(" et ")}`),
      attention && el("span", { class: "alerte-texte petit" }, attention))),
    caseRepas(j, c));
}

function vueRepas() {
  const avenir = geres().filter(([j, c]) => !commence(j, c));
  const passes = geres().length - avenir.length;
  const miens = presenceDe(app.moi) ? avenir.filter(([j, c]) => present(j, c)) : avenir;
  return [
    !presenceDe(app.moi) && el("p", { class: "note" }, "Pour manger avec nous, ", el("a", { href: "#sejour/dates" }, "dis d'abord quand tu viens"), "."),
    miens.length > 0 && presenceDe(app.moi) && el("p", { class: "doux petit note" }, "Coché : tu manges avec le groupe. Décoche si tu manges ailleurs, tu ne paieras pas ta part."),
    miens.length ? el("div", { class: "liste-groupee" }, miens.map(ligneRepas)) : el("p", { class: "doux note" }, "Plus de repas à venir."),
    el("div", { class: "actions" }, el("button", { class: "btn large", type: "button", onclick: nouveauMenu }, icone("fa-ajouter"), "Je cuisine")),
    passes > 0 && el("p", { class: "note" }, el("a", { href: "#repas/passes" }, `Voir les repas passés (${passes})`)),
  ];
}

const vuePasses = () => el("div", { class: "liste-groupee" }, geres().filter(([j, c]) => commence(j, c)).reverse().map(ligneRepas));

/* --- Un repas --------------------------------------------------------------------------------------------------------- */

/* Ce que le cuisinier doit savoir : « Végétarien : Emma, Léa », puis les allergies. */
function contraintes(noms) {
  const parRegime = new Map();
  for (const n of noms) for (const r of compte(n)?.regimes || []) parRegime.set(r, [...(parRegime.get(r) || []), n]);
  return [...[...parRegime].map(([r, qui]) => [r, qui.join(", ")]),
    ...noms.map(compte).filter(x => x?.allergies).map(x => [`Allergies de ${x.nom}`, x.allergies])];
}

function vueUnRepas(j, c) {
  const plats = platsDe(j, c);
  const noms = mangeurs(j, c);
  const attentions = contraintes(noms);
  const coche = caseRepas(j, c);
  return [
    coche && el("div", { class: "liste-groupee" }, el("label", { class: "ligne" }, el("span", { class: "ligne-texte" }, "J'y mange",
      coche.disabled && el("span", { class: "doux petit" }, app.etat.compta.cloture ? "Les comptes sont clôturés" : "Le repas a commencé : ça ne change plus")), coche)),
    el("h2", {}, plats.length > 1 ? "Choisis ton plat" : "Au menu"),
    plats.length ? el("div", { class: "liste-groupee" }, plats.map(m => el("div", { class: "ligne ligne-menu" },
      el("a", { class: "qui-lien", href: "#menu/" + m.id }, el("span", { class: "ligne-texte" }, el("strong", {}, m.plat),
        el("span", { class: "doux petit" }, `par ${m.auteur === app.moi ? "moi" : m.auteur}${plats.length > 1 ? ` · ${m.inscrits.length} en mangent` : ""}`))),
      plats.length > 1 ? caseManger(m) : icone("chevron-droite"))))
      : el("p", { class: "doux note" }, "Personne ne cuisine encore."),
    !commence(j, c) && present(j, c) && el("div", { class: "actions" },
      el("button", { class: "btn large", type: "button", onclick: () => nouveauMenu(`${j}/${c}`) }, icone("fa-ajouter"), plats.length ? "Je cuisine autre chose" : "Je cuisine ce repas")),
    el("h2", {}, `À table (${noms.length})`),
    attentions.length > 0 && el("section", { class: "carte" }, attentions.map(([titre, texte]) => el("p", { class: "petit" }, el("strong", {}, titre), " : ", texte))),
    noms.length ? el("div", { class: "puces-filtre" }, noms.map(n => el("a", { class: "puce", href: lienContact(n) }, avatar(n, 20), n === app.moi ? "Moi" : n)))
      : el("p", { class: "doux note" }, "Personne pour l'instant."),
  ];
}

export function ecranRepas(argument) {
  const retour = ["#repas", "Repas"];
  if (argument === "passes") return { titre: "Repas passés", retour, vue: vuePasses };
  const [, jour, creneau] = argument.match(/^(\d{4}-\d{2}-\d{2})-([a-z]+)$/) || [];
  if (jour && estGere(jour, creneau)) return { titre: `${jourCourt(jour)}, ${LIBELLES[creneau].toLowerCase()}`, retour, vue: () => vueUnRepas(jour, creneau) };
  return { titre: "Repas", lu: "menu", vue: vueRepas };
}

/* --- Le reste de l'appli ---------------------------------------------------------------------------------------------- */

const prochain = () => geres().find(([j, c]) => !commence(j, c) && prisPar(app.moi, j, c));
const nomsPlats = (j, c) => platsDe(j, c).map(m => m.plat).join(" ou ");

/* Le bloc de l'accueil : le prochain repas que je prends, ce qu'on y mange et combien on sera. */
export function widgetRepas() {
  const [j, c] = prochain() || [];
  if (!j) return widget("#repas", "fa-repas", "Prochain repas", [valeur("Aucun"), sous(presenceDe(app.moi) ? "Tu manges ailleurs" : "Donne d'abord tes dates")]);
  return widget(lien(j, c), "fa-repas", "Prochain repas", [
    valeur(nomsPlats(j, c) || "Pas encore de menu"), sous(`${quand(j, c)} · ${mangeurs(j, c).length} à table`), alerte(j, c) && sous(alerte(j, c))]);
}

export function resumeRepas() {
  const [j, c] = prochain() || [];
  return j ? `${dateCourte(j)} : ${nomsPlats(j, c) || `${mangeurs(j, c).length} à table`}` : presenceDe(app.moi) ? "Aucun repas à venir" : "Ce qu'on mange ensemble";
}
