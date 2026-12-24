import { app, el, envoyer, ouvrirModale, notifier } from "./commun.js";
import { detailDepense, ligneDepense, trouverDepense, vueSaisie } from "./depenses.js";
import { euros, enSaisie, lireEuros } from "./paiement.js";
import { telephone } from "./panneau.js";

/* #validation : Staff > Validation des dépenses. En attente, puis Validées, dans l'ordre d'envoi. #validation/<id> : le
   détail, avec les parts telles qu'elles seraient figées, et Valider ou Refuser (avec un motif). Un staff ne valide pas
   sa propre dépense, sauf s'il est le seul staff. Les brouillons des autres sont là aussi : un staff peut les compléter
   et les valider à leur place (un plouc qui n'a laissé que la photo du ticket). Sur ordinateur, Valider et Refuser restent
   visibles en bas de l'écran, et la dépense suivante s'ouvre d'elle-même : on les traite à la chaîne. Une dépense validée peut être supprimée,
   jusqu'à la clôture, en retapant son montant. */

const envoyeeLe = d => d.historique.filter(h => h.action === "envoyee").pop()?.quand || d.saisie;
const seulStaff = () => app.etat.comptes.filter(c => c.staff && !c.desactive).length <= 1;

export const enAttente = () => app.etat.depenses.filter(d => d.etat === "attente");

const parEnvoi = (a, b) => envoyeeLe(a).localeCompare(envoyeeLe(b));

/* Après avoir traité une dépense : la suivante que je peux valider sur ordinateur, sinon la liste. */
function continuer() {
  const suivante = !telephone.matches && enAttente().filter(d => d.auteur !== app.moi || seulStaff()).sort(parEnvoi)[0];
  location.replace("#validation" + (suivante ? "/" + suivante.id : ""));
  if (suivante) scrollTo(0, 0);
}

export function vueValidation() {
  const attente = enAttente().sort(parEnvoi);
  const brouillons = app.etat.depenses.filter(d => d.etat === "brouillon" && d.auteur !== app.moi).sort((a, b) => a.saisie.localeCompare(b.saisie));
  const validees = app.etat.depenses.filter(d => d.etat === "validee").sort(parEnvoi);
  return [
    el("h2", {}, `En attente (${attente.length})`),
    attente.length ? el("div", { class: "liste-groupee" }, attente.map(d => ligneDepense(d, "#validation/" + d.id)))
      : el("p", { class: "doux note" }, "Rien à valider."),
    brouillons.length > 0 && [el("h2", {}, `Brouillons (${brouillons.length})`),
      el("div", { class: "liste-groupee" }, brouillons.map(d => ligneDepense(d, "#validation/" + d.id))),
      el("p", { class: "doux petit note" }, "Pas encore envoyés. Tu peux en compléter un et le valider à la place de son auteur.")],
    el("h2", {}, `Validées (${validees.length})`),
    validees.length ? el("div", { class: "liste-groupee liste-elements" }, validees.map(d => ligneDepense(d, "#validation/" + d.id)))
      : el("p", { class: "doux note" }, "Aucune pour l'instant."),
  ];
}

function refuser(d) {
  const motif = el("textarea", { maxlength: 300, required: true, rows: 3, placeholder: "Ce qu'il faut corriger" });
  ouvrirModale("Refuser la dépense", [el("label", { class: "champ" }, "Motif (obligatoire)", motif),
    el("p", { class: "doux petit" }, `La dépense revient en brouillon chez ${d.auteur}, avec ce motif.`)], "Refuser",
  async () => {
    if (!motif.value.trim()) { notifier("Indique le motif du refus."); return false; }
    if (!await envoyer("depenses/refuser", { id: d.id, motif: motif.value })) return false;
    continuer();
    return true;
  });
}

/* Supprimer une dépense validée. `d.suppression` (compta.py, effets_suppression) dit ce qui arrive à ce qui a déjà été
   effacé ou remboursé dessus ; absent après la clôture, et le bouton avec. */
function supprimer(d) {
  const message = el("input", { maxlength: 120, placeholder: "ticket d'essai, saisie en double..." });
  const retape = el("input", { inputmode: "decimal", placeholder: enSaisie(d.montant), "aria-label": "Montant retapé" });
  const graces = d.suppression.map(e => [e.nom, e.graces.reduce((t, g) => t + g.montant, 0)]).filter(([, m]) => m);
  const rendus = d.suppression.filter(e => e.a_rendre);
  ouvrirModale("Supprimer la dépense", [
    el("section", { class: "carte attention" }, el("h3", {}, "ZONE DANGEREUSE"),
      el("p", { class: "petit" }, `« ${d.motif} » (${euros(d.montant)}) de ${d.auteur} disparaît des comptes de chacun, avec la photo du ticket. C'est définitif, et tous ceux qui avaient une part sont prévenus.`),
      graces.length > 0 && el("p", { class: "petit" }, `Grâces et dettes effacées annulées avec elle : ${graces.map(([nom, m]) => `${nom} (${euros(m)})`).join(", ")}.`),
      rendus.length > 0 && el("p", { class: "petit" }, `Déjà remboursé, donc à rendre par ${d.auteur} : ${rendus.map(e => `${euros(e.a_rendre)} à ${e.nom}`).join(", ")}. Si ces remboursements étaient des essais, crée ensuite une dette manuelle dans l'autre sens (Suivi des dépenses).`)),
    el("label", { class: "champ" }, "Pourquoi (facultatif)", message),
    el("label", { class: "champ" }, `Retape le montant pour confirmer (${enSaisie(d.montant)})`, retape),
  ], "Supprimer la dépense", async () => {
    if (!await envoyer("depenses/supprimer-validee", { id: d.id, message: message.value, confirmation: lireEuros(retape.value) })) return false;
    notifier("Dépense supprimée.", true);
    location.replace("#validation");
    return true;
  });
}

export function vueValidationDepense(id) {
  const d = trouverDepense(id);
  if (d?.etat === "brouillon" && d.auteur !== app.moi) return vueSaisie(d, true);
  if (!d || d.etat === "brouillon") return el("p", { class: "doux" }, "Cette dépense n'est plus en attente : elle a été refusée, ou n'existe plus.");
  const sienne = d.auteur === app.moi && !seulStaff();
  const actions = d.etat === "validee" ? d.suppression && el("div", { class: "actions" },
    el("button", { class: "btn danger large", type: "button", onclick: () => supprimer(d) }, "Supprimer la dépense"))
  : el("div", { class: "actions actions-collees" },
    sienne && el("p", { class: "doux petit" }, "Un autre staff doit la valider."),
    el("button", { class: "btn principal large", type: "button", disabled: sienne || Boolean(d.apercu_erreur), onclick: async () => {
      if (confirm(`Valider « ${d.motif} » (${euros(d.montant)}) ? Elle ne se modifiera plus.`) && await envoyer("depenses/valider", { id })) {
        notifier("Dépense validée.", true);
        continuer();
      }
    } }, "Valider"),
    el("button", { class: "btn danger large", type: "button", onclick: () => refuser(d) }, "Refuser"));
  return [el("h1", { class: "grand-titre titre-detail" }, d.motif), detailDepense(d, actions)];
}

export const titreValidation = id => trouverDepense(id)?.motif || "Dépense";
export const resumeValidation = () => {
  const n = enAttente().length;
  return n ? `${n} dépense${n > 1 ? "s" : ""} à valider` : "Rien à valider";
};
