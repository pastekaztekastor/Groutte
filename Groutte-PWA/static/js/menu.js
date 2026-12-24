import { app, el, icone, avatar, compte, estStaff, envoyer, afficher, notifier, jourCourt, pluriel, lienContact } from "./commun.js";
import { repasPossibles, mangeurs, estGere, commence, presenceDe } from "./sejour.js";

/* Les plats qu'on cuisine ensemble avec la réserve (le réveillon compris ; un resto n'est pas un menu). La liste est dans
   Repas (repas.js), un repas par ligne. #menu/nouveau : « Je cuisine ». #menu/<id> : un plat, ceux qui en mangent, et à
   qui il ne convient pas. #menu-modifier/<id> : l'auteur le modifie (le staff aussi, sur tous les menus). */

const QUAND = { matin: "matin", midi: "midi", soir: "soir" };
export const trouverMenu = id => app.etat.menus.find(m => m.id === id);
const repasDe = m => `${jourCourt(m.date)}, ${QUAND[m.creneau]}`;
const inscrit = m => m.inscrits.includes(app.moi);
/* Modifier et supprimer : l'auteur, ou le staff sur tous les menus (le serveur vérifie). */
const peutModifier = m => m.auteur === app.moi || estStaff();

/* Les mangeurs de ce repas à qui le plat ne convient pas : un de leurs régimes n'est pas coché dans « Il convient à ». */
function neConvientPas(m) {
  return mangeurs(m.date, m.creneau).map(compte).filter(Boolean)
    .map(c => ({ nom: c.nom, regimes: c.regimes.filter(r => !m.convient.includes(r)) }))
    .filter(x => x.regimes.length);
}

/* Mes régimes que ce plat n'annonce pas. */
export const meConvientPas = m => (compte(app.moi)?.regimes || []).filter(r => !m.convient.includes(r));

const phraseConvient = liste => liste.map(x => `${x.nom} (${x.regimes.join(", ")})`).join(", ");

/* La case « J'en mange », quand il y a plusieurs plats à choisir : seulement si je suis présent à ce repas, qu'il est géré et pas encore commencé. */
export function caseManger(m) {
  const possible = repasPossibles(app.moi).some(([j, c]) => j === m.date && c === m.creneau) && estGere(m.date, m.creneau) && !commence(m.date, m.creneau);
  if (!possible) return null;
  const coche = el("input", { type: "checkbox", class: "case-cocher", checked: inscrit(m), "aria-label": `J'en mange : ${m.plat}` });
  coche.onclick = ev => ev.stopPropagation();
  coche.onchange = () => envoyer("menu/manger", { id: m.id, mange: coche.checked });
  return coche;
}

/* --- Un menu ------------------------------------------------------------------------------------------------- */

export function vueMenuDetail(id) {
  const m = trouverMenu(id);
  if (!m) return [el("p", { class: "doux" }, "Ce menu n'existe plus."), el("a", { class: "btn large", href: "#repas" }, "Voir les repas")];
  const passe = commence(m.date, m.creneau);
  const pasLa = !repasPossibles(m.auteur).some(([j, c]) => j === m.date && c === m.creneau);
  const contre = neConvientPas(m);
  const seul = app.etat.menus.filter(x => x.date === m.date && x.creneau === m.creneau).length === 1;
  const mange = seul ? null : caseManger(m);
  const allergies = mangeurs(m.date, m.creneau).map(compte).filter(c => c?.allergies);
  return [
    el("section", { class: "carte entete-depense" },
      el("span", { class: "doux" }, repasDe(m)),
      el("p", { class: "montant-grand" }, m.plat),
      el("a", { class: "qui", href: lienContact(m.auteur) }, avatar(m.auteur, 24), m.auteur === app.moi ? "Moi" : m.auteur),
      m.modifie_par && el("span", { class: "doux petit" }, `modifié par ${m.modifie_par === app.moi ? "moi" : m.modifie_par}`)),
    pasLa && el("p", { class: "alerte-ligne" }, icone("info"), `${m.auteur} n'est plus présent ce jour-là.`),
    !estGere(m.date, m.creneau) && el("p", { class: "alerte-ligne" }, icone("info"), "Ce repas n'est plus géré par la communauté."),
    mange && el("div", { class: "liste-groupee" }, el("label", { class: "ligne" }, el("span", { class: "ligne-texte" }, "J'en mange"), mange)),
    el("h2", {}, "Il convient à"),
    el("div", { class: "carte" }, el("p", {}, m.convient.length ? m.convient.join(", ") : "Aucun régime coché."),
      contre.length > 0 && el("p", { class: "alerte-texte" }, `Ne convient pas à : ${phraseConvient(contre)}`),
      allergies.length > 0 && el("p", { class: "doux petit" }, "Allergies : ", allergies.map(c => `${c.nom} (${c.allergies})`).join(", "))),
    (m.matos || m.ingredients) && [el("h2", {}, "Organisation"), el("div", { class: "liste-groupee" },
      m.matos && el("div", { class: "ligne" }, el("span", { class: "ligne-texte" }, el("span", { class: "doux petit" }, "Matos"), el("span", { class: "texte-libre" }, m.matos))),
      m.ingredients && el("div", { class: "ligne" }, el("span", { class: "ligne-texte" }, el("span", { class: "doux petit" }, "Ingrédients"), el("span", { class: "texte-libre" }, m.ingredients))))],
    el("h2", {}, seul ? `À table (${m.inscrits.length})` : `Ils en mangent (${m.inscrits.length} sur ${mangeurs(m.date, m.creneau).length} à table)`),
    m.inscrits.length ? el("div", { class: "puces-filtre" }, m.inscrits.map(n => el("a", { class: "puce", href: lienContact(n) }, avatar(n, 20), n === app.moi ? "Moi" : n)))
      : el("p", { class: "doux note" }, "Personne pour l'instant."),
    peutModifier(m) && !passe && el("div", { class: "actions" },
      el("a", { class: "btn large", href: "#menu-modifier/" + m.id }, "Modifier"),
      el("button", { class: "btn danger large", type: "button", onclick: async () => {
        const prevenus = [m.inscrits.length && pluriel(m.inscrits.length, "mangeur"), m.auteur !== app.moi && m.auteur].filter(Boolean).join(" et ");
        if (confirm(`Supprimer ${m.plat} ?${prevenus ? ` Seront prévenus : ${prevenus}.` : ""}`) && await envoyer("menu/supprimer", { id: m.id })) location.replace("#repas");
      } }, "Supprimer")),
    el("p", { class: "doux petit note" }, "Tu as fait les courses ? Dis-le dans ", el("a", { href: "#argent" }, "Argent"), " : elles se partagent selon les repas de chacun."),
  ];
}

/* --- Proposer ou modifier ------------------------------------------------------------------------------------ */

const formulaires = {};   // id ou "nouveau" -> brouillon (la page se redessine toutes les 30 s)

/* Les repas qu'un cuisinier peut viser : gérés par la communauté, où il est présent, pas encore commencés. Quand le
   staff modifie le menu d'un autre, c'est la présence de l'auteur qui compte. */
const repasVisables = nom => repasPossibles(nom).filter(([j, c]) => estGere(j, c) && !commence(j, c));

function champ(f, cle, props) {
  const e = el(props.multi ? "textarea" : "input", { value: f[cle], ...props, multi: null });
  if (props.multi) e.value = f[cle];
  e.addEventListener("input", () => { f[cle] = e.value; });
  return e;
}

/* Le repas d'où l'on vient (« Je cuisine ce repas »), sinon le premier où personne ne cuisine encore. */
let voulu = "";
function repasVoulu(visables) {
  const cles = visables.map(r => r.join("/"));
  return cles.find(c => c === voulu) || cles.find(c => !app.etat.menus.some(m => `${m.date}/${m.creneau}` === c)) || cles[0];
}

export function vueSaisieMenu(id) {
  const m = id ? trouverMenu(id) : null;
  if (id && (!m || !peutModifier(m))) return el("p", { class: "doux" }, "Ce menu n'existe plus, ou ce n'est pas le tien.");
  const visables = repasVisables(m ? m.auteur : app.moi);
  const pourAutre = m && m.auteur !== app.moi;
  if (!m && !visables.length) {
    return [el("p", { class: "doux note" }, presenceDe(app.moi)
      ? "Il n'y a plus de repas du groupe à venir pendant ton séjour."
      : ["Pour cuisiner, ", el("a", { href: "#sejour/dates" }, "donne d'abord tes dates"), "."])];
  }
  const f = formulaires[id || "nouveau"] ??= m
    ? { plat: m.plat, repas: m.date + "/" + m.creneau, convient: [...m.convient], matos: m.matos, ingredients: m.ingredients }
    : { plat: "", repas: repasVoulu(visables), convient: [], matos: "", ingredients: "" };
  const [date, creneau] = f.repas.split("/");
  const choixRepas = el("select", { "aria-label": "Repas" },
    visables.map(([j, c]) => el("option", { value: j + "/" + c, selected: f.repas === j + "/" + c }, `${jourCourt(j)}, ${QUAND[c]}`)),
    !visables.some(([j, c]) => f.repas === j + "/" + c) && el("option", { value: f.repas, selected: true }, `${jourCourt(date)}, ${QUAND[creneau]}`));
  choixRepas.onchange = () => { f.repas = choixRepas.value; afficher(); };
  const essai = { date, creneau, convient: f.convient };
  const contre = neConvientPas(essai);
  const allergies = mangeurs(date, creneau).map(compte).filter(c => c?.allergies);
  const concurrents = app.etat.menus.filter(x => x.date === date && x.creneau === creneau && x.id !== id);
  const envoyerMenu = async () => {
    if (!f.plat.trim()) return notifier("Indique le plat.");
    const r = await envoyer("menu/enregistrer", { id: id || "", plat: f.plat, date, creneau, convient: f.convient, matos: f.matos, ingredients: f.ingredients });
    if (!r) return;
    delete formulaires[id || "nouveau"];
    notifier(id ? "Menu modifié." : "Menu proposé : tout le monde est prévenu.", true);
    location.replace("#menu/" + (id || app.etat.menu));
  };
  return [
    el("div", { class: "carte" },
      el("label", { class: "champ" }, "Le plat", champ(f, "plat", { maxlength: 80, placeholder: "Pâté aux patates", required: true })),
      el("label", { class: "champ" }, "Le repas", choixRepas)),
    pourAutre && el("p", { class: "alerte-ligne" }, icone("info"), `Tu modifies le menu de ${m.auteur}, en tant que staff : il sera prévenu. Seuls les repas où ${m.auteur} est présent sont proposés.`),
    m && f.repas !== m.date + "/" + m.creneau && m.inscrits.length > 0 && el("p", { class: "alerte-ligne" }, icone("info"), "Le plat change de jour : ceux qui en mangeaient seront prévenus."),
    concurrents.length > 0 && el("p", { class: "alerte-ligne" }, icone("info"),
      `${concurrents.map(x => `${x.auteur} propose déjà ${x.plat}`).join(", ")} pour ce repas. Plusieurs plats, c'est permis.`),
    el("h2", {}, "Il convient à"),
    el("div", { class: "liste-groupee" }, app.etat.regimes.map(r => {
      const coche = el("input", { type: "checkbox", role: "switch", checked: f.convient.includes(r) });
      coche.onchange = () => { f.convient = coche.checked ? [...f.convient, r] : f.convient.filter(x => x !== r); afficher(); };
      return el("label", { class: "ligne" }, el("span", { class: "ligne-texte" }, r), coche);
    })),
    el("p", { class: "doux petit note" }, "Coche ce qui convient : sans coche, l'appli signale le plat à ceux qui ont un régime. Halal n'est pas Sans porc : un bœuf non halal convient à Sans porc, pas à Halal."),
    contre.length > 0 && el("p", { class: "alerte-ligne" }, icone("info"), `Ne convient pas à : ${phraseConvient(contre)}.`),
    allergies.length > 0 && el("p", { class: "alerte-ligne" }, icone("info"), "Allergies : ", allergies.map(c => `${c.nom} (${c.allergies})`).join(", ")),
    el("h2", {}, "Organisation"),
    el("div", { class: "carte" },
      el("label", { class: "champ" }, "Le matos dont j'ai besoin (facultatif)", champ(f, "matos", { maxlength: 300, placeholder: "3 plats à tarte", multi: true, rows: 2 })),
      el("label", { class: "champ" }, "Les ingrédients (facultatif)", champ(f, "ingredients", { maxlength: 300, placeholder: "10 kg de patates", multi: true, rows: 2 }))),
    el("div", { class: "actions" }, el("button", { class: "btn principal large", type: "button", onclick: envoyerMenu }, id ? "Enregistrer" : "Proposer")),
    !id && el("p", { class: "doux petit note" }, "Tous ceux qui viennent seront prévenus."),
  ];
}

export const nouveauMenu = repas => { delete formulaires.nouveau; voulu = typeof repas === "string" ? repas : ""; location.hash = "#menu/nouveau"; };
export const titreMenu = id => trouverMenu(id)?.plat || "Menu";
