import { app, el, icone, avatar, estStaff, qui, sansAccent, envoyer, notifier, afficher, dateCourte, iso, ilYa, urlApercu,
  televerserImage, reduireImage, boutonIcone } from "./commun.js";
import { euros, enSaisie, lireEuros } from "./paiement.js";
import { ouvrirVisionneuse } from "./visionneuse.js";
import { envoyerOuGarder, gardees, partEnCours, mettreEnPause, photoGardee, renvoyer, retirer } from "./hors-ligne.js";
import { aLaSalle } from "./lieu.js";

/* Argent > Ce que j'ai payé. #depenses : la liste de mes dépenses. #depenses/nouvelle : « J'ai payé pour les autres ».
   #depenses/tel-<numéro> : une nouvelle dépense gardée sur ce téléphone, qui attend le réseau.
   #depenses/<id> : une dépense (modifiable tant qu'elle est en brouillon, chez son auteur). Le détail sert aussi à Staff > Validation.
   Brouillon -> En attente (envoyée) -> Validée par un staff ; un refus la remet en brouillon, avec un motif. */

/* Cachées tant que le staff ne les a pas ouvertes (Réglages compta) : ni liste, ni saisie, sauf pour lui. */
export const depensesVisibles = () => estStaff() || app.etat.compta.depenses_visibles;
export const mesDepenses = () => app.etat.depenses.filter(d => d.auteur === app.moi);

export const ETATS = { brouillon: "Brouillon", attente: "En attente", validee: "Validée" };
const MODES = { egales: "Parts égales", exacts: "Montants exacts", communaute: "Pour la communauté" };
const REMBOURSEMENT = { remboursee: "remboursée", partielle: "remboursée en partie", "a-rembourser": "à rembourser" };
export const trouverDepense = id => app.etat.depenses.find(d => d.id === id);

/* Les personnes concernées : celles des parts figées, sinon celles qu'on a choisies. */
function concernes(d) {
  if (d.etat === "validee") return Object.keys(d.parts);
  if (d.mode === "egales") return d.concernes;
  if (d.mode === "exacts") return d.lignes.map(l => l.nom);
  return d.apercu ? Object.keys(d.apercu) : [];
}

function avatars(noms) {
  return el("span", { class: "avatars" }, noms.slice(0, 5).map(n => avatar(n, 24)), noms.length > 5 && el("span", { class: "doux petit" }, `+${noms.length - 5}`));
}

export function ligneDepense(d, lien) {
  return el("a", { class: "ligne ligne-depense", href: lien },
    el("span", { class: "ligne-texte" },
      el("span", { class: "rangee-depense" }, el("span", { class: "doux petit" }, dateCourte(d.date)), el("strong", {}, d.motif || "Sans motif")),
      el("span", { class: "rangee-depense" },
        el("span", { class: "etat-depense " + d.etat }, ETATS[d.etat] + (d.remboursement ? ` · ${REMBOURSEMENT[d.remboursement]}` : "")),
        d.etat === "brouillon" && d.refus && el("span", { class: "badge refus" }, "refusée"),
        d.mode === "communaute" && d.etat !== "validee" ? el("span", { class: "doux petit" }, "Communauté") : avatars(concernes(d)))),
    el("span", { class: "ligne-valeur montant" }, euros(d.montant)));
}

/* Mes dépenses, dites comme le payeur les vit : à finir, chez le staff, partagées. */
export function vueDepenses() {
  const groupes = [["À finir", "brouillon"], ["Le staff vérifie", "attente"], ["Partagées", "validee"]]
    .map(([titre, etat]) => [titre, mesDepenses().filter(d => d.etat === etat)]).filter(([, l]) => l.length);
  return [
    vueGardees(),
    !groupes.length && !depensesGardees().length && el("p", { class: "doux" }, "Rien pour l'instant. Tu as payé quelque chose pour les autres ? Dis-le ici : ils te rembourseront."),
    groupes.map(([titre, l]) => [el("h2", {}, titre), el("div", { class: "liste-groupee liste-elements" }, l.map(d => ligneDepense(d, "#depenses/" + d.id)))]),
    el("p", { class: "note" }, el("a", { href: "#faq/paye-pour-groupe" }, "Comment ça marche ?")),
  ];
}

/* --- Sans réseau -------------------------------------------------------------------------------------------
   Une nouvelle dépense attend sur le téléphone que le site réponde (hors-ligne.js du socle), photo comprise. L'argent
   se modifie sur le site : à la salle aussi, elle attend de le retrouver. Un brouillon déjà sur le site, lui, demande
   du réseau : deux versions seraient à départager. */

const ROUTE = "depenses/enregistrer";
const SITE = "principal";   // le nom que le socle donne au site en ligne (environnement.py)
export const depensesGardees = () => gardees(ROUTE);
const numeroGardee = argument => argument?.startsWith("tel-") ? argument.slice(4) : "";
const trouverGardee = argument => depensesGardees().find(x => x.id === numeroGardee(argument));
const resumeGardee = corps => `${corps.motif || "dépense sans motif"}, ${euros(corps.montant)}`;
const etatGardee = x => x.erreur ? "À corriger" : partEnCours(x.id) ? "Envoi en cours" : aLaSalle() ? "Partira vers le site" : "Attend le réseau";

function vueGardees() {
  const l = depensesGardees();
  return l.length > 0 && [
    el("h2", {}, "Sur ce téléphone"),
    el("div", { class: "liste-groupee liste-elements" }, l.map(x => el("a", { class: "ligne ligne-depense", href: "#depenses/tel-" + x.id },
      el("span", { class: "ligne-texte" },
        el("span", { class: "rangee-depense" }, el("span", { class: "doux petit" }, dateCourte(x.corps.date)), el("strong", {}, x.corps.motif || "Sans motif")),
        el("span", { class: "rangee-depense" }, x.erreur ? el("span", { class: "badge refus" }, "à corriger") : el("span", { class: "etat-depense attente" }, etatGardee(x)))),
      el("span", { class: "ligne-valeur montant" }, euros(x.corps.montant))))),
    el("p", { class: "note" }, "Personne d'autre ne les voit encore. Elles partent toutes seules quand tu ouvres l'appli et que le site répond."),
  ];
}

/* La reprendre dans le formulaire : elle ne part plus tant qu'on n'a pas fini, et garde son numéro (envois.py). */
async function modifierGardee(x) {
  if (partEnCours(x.id)) return notifier("Elle est en train de partir : attends un peu.");
  mettreEnPause(x.id, true);
  const photo = x.photo ? await photoGardee(x.id).catch(() => null) : null;
  formulaires.nouvelle = { ...x.saisie, ticket: x.corps.ticket || "", envoi: x.id, origine: undefined, garde: false,
    fichier: photo && new File([photo], "ticket", { type: photo.type }) };
  location.replace("#depenses/nouvelle");
}

function vueGardee(x) {
  const supprimer = async () => {
    if (partEnCours(x.id)) return notifier("Elle est en train de partir : attends un peu.");
    if (!confirm("Supprimer cette dépense du téléphone ? Si elle était déjà arrivée sur le site, elle y reste.")) return;
    await retirer(x.id);
    location.replace("#depenses");
  };
  const envoyerMaintenant = async () => {
    const issue = await renvoyer(x.id);
    if (issue === "envoye") { notifier("Envoyée.", true); location.replace("#depenses"); }
    else if (issue === "garde") notifier(aLaSalle() ? "Ici, c'est le serveur de la salle : elle partira quand le site répondra." : "Le site ne répond pas : elle reste sur ton téléphone.");
  };
  return [
    el("section", { class: "carte entete-depense" },
      el("div", { class: "rangee" }, el("strong", {}, x.corps.motif || "Sans motif"), el("span", { class: "doux" }, `· ${dateCourte(x.corps.date)}`)),
      el("p", { class: "montant-grand" }, euros(x.corps.montant)),
      el("span", { class: "etat-depense attente" }, etatGardee(x) + (x.photo ? " · avec la photo" : ""))),
    x.erreur && el("section", { class: "carte bandeau" }, el("p", {}, el("strong", {}, "Refusée par le site : "), x.erreur, ".")),
    el("p", { class: "note" }, `${x.corps.envoyer ? "Une fois arrivée, un staff la vérifie." : "C'est un brouillon : une fois arrivé, il reste à l'envoyer."} Ne supprime pas l'appli d'ici là : la dépense n'est que sur ce téléphone.`),
    el("div", { class: "actions" },
      el("button", { class: "btn principal large", type: "button", onclick: envoyerMaintenant }, "Envoyer maintenant"),
      el("button", { class: "btn large", type: "button", onclick: () => modifierGardee(x) }, "Modifier"),
      el("button", { class: "btn danger large", type: "button", onclick: supprimer }, "Supprimer")),
  ];
}

/* Une nouvelle dépense : envoyée, ou gardée. Renvoie l'issue (hors-ligne.js), et vide le formulaire si elle est partie ou gardée. */
async function enregistrerNouvelle(f, corps) {
  const photo = f.fichier && ["ticket", await reduireImage(f.fichier, 3000, 0.85)];
  const { issue, corps: parti } = await envoyerOuGarder(ROUTE, { ...corps, ticket: f.fichier ? "" : f.ticket },
    { resume: resumeGardee(corps), saisie: { ...f, fichier: null }, photo, lieu: SITE, id: f.envoi });
  if (issue === "envoye" || issue === "garde") delete formulaires.nouvelle;
  else if (parti.ticket) Object.assign(f, { ticket: parti.ticket, fichier: null });   // refusée, mais la photo est déjà sur le site
  return issue;
}
const GARDEE = () => aLaSalle() ? "Gardée sur ton téléphone : elle partira quand le site répondra." : "Pas de réseau : gardée sur ton téléphone, elle partira toute seule.";

/* --- Saisie ------------------------------------------------------------------------------------------------
   Le formulaire garde son brouillon ici (la page se redessine toutes les 30 s) ; les champs le mettent à jour
   sans redessiner, les changements de structure (mode, personnes, lignes) redessinent. */

const formulaires = {};   // id ou "nouvelle" -> brouillon du formulaire

function nouveauFormulaire(d) {
  if (d) {
    return {
      date: d.date, motif: d.motif, montant: d.montant ? enSaisie(d.montant) : "", mode: d.mode, ticket: d.ticket, fichier: null,
      concernes: d.mode === "egales" ? [...d.concernes] : d.mode === "exacts" ? d.lignes.map(l => l.nom) : [app.moi],
      exacts: Object.fromEntries(d.mode === "exacts" ? d.lignes.map(l => [l.nom, enSaisie(l.montant)]) : []),
      articles: d.articles.map(a => ({ ...a })),
      categories: d.mode === "communaute" ? d.lignes.map(l => ({ categorie: l.categorie, montant: enSaisie(l.montant) })) : [{ categorie: "", montant: "" }],
      melange: d.mode === "communaute" && (d.lignes.length > 1 || (d.lignes.length === 1 && d.lignes[0].montant !== d.montant) || d.articles.length > 0),
    };
  }
  return { date: iso(new Date()), motif: "", montant: "", mode: "communaute", ticket: "", fichier: null, concernes: [app.moi], exacts: {}, articles: [],
    categories: [{ categorie: "", montant: "" }], melange: false };
}

function champTexte(f, cle, props) {
  const e = el("input", { value: f[cle], ...props });
  e.addEventListener("input", () => { f[cle] = e.value; });
  return e;
}

/* Les personnes concernées : pastilles, et « @ » puis un nom pour en ajouter (comme dans le forum). */
function choixPersonnes(f) {
  const entree = el("input", { type: "search", placeholder: "@ puis un nom", "aria-label": "Ajouter une personne", autocomplete: "off" });
  const suggestions = el("div", { class: "suggestions-staff", role: "listbox" });
  entree.addEventListener("input", () => {
    const texte = sansAccent(entree.value.replace(/^@/, "").trim());
    const trouves = texte ? app.etat.comptes.filter(c => !c.desactive && !f.concernes.includes(c.nom) && sansAccent(c.nom).includes(texte)).slice(0, 6) : [];
    suggestions.replaceChildren(...trouves.map(c => el("button", {
      type: "button", class: "ligne entree", role: "option", onclick: () => { f.concernes.push(c.nom); afficher(); },
    }, avatar(c.nom, 28), el("span", { class: "ligne-texte" }, c.nom))));
  });
  const tous = () => { for (const c of app.etat.comptes) if (!c.desactive && !f.concernes.includes(c.nom)) f.concernes.push(c.nom); afficher(); };
  return el("div", { class: "carte choix-membres" },
    el("div", { class: "pastilles" }, f.concernes.map(nom => el("button", {
      type: "button", class: "puce actif", "aria-label": `Retirer ${nom}`, onclick: () => { f.concernes = f.concernes.filter(n => n !== nom); afficher(); },
    }, avatar(nom, 20), nom === app.moi ? "Moi" : nom, " ×")), entree),
    suggestions,
    el("button", { type: "button", class: "discret", onclick: tous }, "Tout le monde"));
}

/* Des boutons à choix unique, comme les réglages de l'iPhone. `choix` : [[valeur, libellé]]. */
function segments(libelle, choix, actuel, choisir) {
  return el("div", { class: "segments", role: "radiogroup", "aria-label": libelle }, choix.map(([v, texte]) => el("button", {
    type: "button", class: v === actuel ? "choisi" : "", role: "radio", "aria-checked": String(v === actuel), onclick: () => { choisir(v); afficher(); } }, texte)));
}

/* Pour tout le groupe : ce que c'était surtout. Une seule catégorie prend tout le montant, sans le retaper ; « Un mélange »
   ouvre la répartition. Les catégories sont celles du staff : c'est lui qui règle qui partage quoi. */
const REGLES = { egale: "à parts égales", repas: "selon les repas de chacun", nuits: "selon les nuits de chacun" };
function choixSurtout(f) {
  const proposees = app.etat.categories.categories.filter(c => c.type !== "speciale");
  const choisie = !f.melange && proposees.find(c => c.id === f.categories[0]?.categorie);
  const puce = (texte, actif, onclick) => el("button", { type: "button", class: "puce" + (actif ? " actif" : ""), role: "radio", "aria-checked": String(Boolean(actif)), onclick }, texte);
  const melanger = () => {
    f.melange = true;
    f.categories = f.categories.filter(l => l.categorie).map(l => ({ ...l, montant: l.montant || f.montant }));
    if (!f.categories.length) f.categories = [{ categorie: proposees[0]?.id || "non-gere", montant: "" }];
    afficher();
  };
  return [
    el("div", { class: "puces-filtre", role: "radiogroup", "aria-label": "C'était surtout" },
      proposees.map(c => puce(c.nom, choisie === c, () => { f.melange = false; f.categories = [{ categorie: c.id, montant: "" }]; afficher(); })),
      puce("Un mélange", f.melange, melanger)),
    choisie && el("p", { class: "doux petit note" }, choisie.type === "obligatoire" ? `Partagé entre tous ceux qui viennent, ${REGLES[choisie.regle]}.`
      : `Partagé seulement entre ceux qui ont coché ${choisie.nom} dans Ma fiche, ${REGLES[choisie.regle]}.`),
    f.melange && [lignesCategories(f), el("p", { class: "doux petit note" }, "Non géré : un achat perso, il reste pour toi.")],
  ];
}

function lignesExactes(f) {
  if (!f.concernes.length) return null;
  return el("div", { class: "liste-groupee" }, f.concernes.map(nom => {
    const champ = el("input", { inputmode: "decimal", value: f.exacts[nom] || "", placeholder: "0,00", "aria-label": `Montant de ${nom}`, class: "champ-montant" });
    champ.addEventListener("input", () => { f.exacts[nom] = champ.value; majTotal(f); });
    return el("label", { class: "ligne" }, avatar(nom, 28), el("span", { class: "ligne-texte" }, nom === app.moi ? "Moi" : nom), champ, el("span", { class: "doux" }, "€"));
  }));
}

/* Le choix d'une catégorie, pour une ligne `l` de la répartition ou un article du ticket. */
function choixCategorie(l, libelle, change = () => {}) {
  const proposees = app.etat.categories.categories;
  const choix = el("select", { "aria-label": libelle }, proposees.map(c => el("option", { value: c.id, selected: c.id === l.categorie }, c.nom)),
    !proposees.some(c => c.id === l.categorie) && el("option", { value: l.categorie, selected: true }, "Catégorie supprimée"));
  choix.onchange = () => { l.categorie = choix.value; change(); };
  return choix;
}

function lignesCategories(f) {
  return el("div", { class: "liste-groupee" }, f.categories.map((l, i) => {
    const champ = el("input", { inputmode: "decimal", value: l.montant, placeholder: "0,00", "aria-label": "Montant", class: "champ-montant" });
    champ.addEventListener("input", () => { l.montant = champ.value; majTotal(f); });
    return el("div", { class: "ligne" }, choixCategorie(l, "Catégorie"), champ, el("span", { class: "doux" }, "€"),
      f.categories.length > 1 && boutonIcone("fermer", "Retirer cette ligne", () => { f.categories.splice(i, 1); afficher(); }));
  }), el("button", { type: "button", class: "ligne entree", onclick: () => { f.categories.push({ categorie: "non-gere", montant: "" }); afficher(); } },
    el("span", { class: "ligne-texte" }, "Ajouter une catégorie")));
}

/* « Reste à répartir » sous les lignes, mis à jour en tapant (sans redessiner la page). */
function totalLignes(f) {
  const montants = f.mode === "exacts" ? f.concernes.map(n => f.exacts[n]) : f.categories.map(l => l.montant);
  return montants.reduce((t, m) => t + (lireEuros(m) || 0), 0);
}

function texteTotal(f) {
  const total = lireEuros(f.montant) || 0;
  const reste = total - totalLignes(f);
  return reste === 0 ? "Le compte est bon." : reste > 0 ? `Reste ${euros(reste)} à répartir.` : `${euros(-reste)} de trop.`;
}

function majTotal(f) {
  const e = document.getElementById("reste-depense");
  if (e) e.textContent = texteTotal(f);
}

function choixTicket(f) {
  const entree = el("input", { type: "file", accept: "image/*", class: "cache" });
  entree.onchange = () => { f.fichier = entree.files[0] || null; entree.value = ""; afficher(); };
  const apercu = f.fichier ? URL.createObjectURL(f.fichier) : f.ticket ? urlApercu(f.ticket) : null;
  return el("div", { class: "carte ticket" },
    apercu && el("img", { src: apercu, alt: "Photo du ticket", class: "apercu-ticket" }),
    el("div", { class: "rangee" },
      el("label", { class: "discret" }, apercu ? "Changer la photo" : app.etat.llm ? "Photo du ticket : l'appli remplit le reste" : "Ajouter la photo du ticket", entree),
      apercu && el("button", { type: "button", class: "discret danger", onclick: () => { f.fichier = null; f.ticket = ""; afficher(); } }, "Retirer")));
}

/* Envoie la photo choisie, et renvoie son identifiant ("" sans photo, null si l'envoi a échoué). Elle est ramenée à
   3000 px : assez pour lire un long ticket, et assez léger pour que le serveur envoie cette photo au LLM, pas son
   aperçu de 1280 px (llm.py, TAILLE_MAX_IMAGE). */
async function envoyerPhoto(f) {
  if (!f.fichier) return f.ticket;
  notifier("Envoi de la photo...", true);
  const fichier = f.fichier;
  const legere = await reduireImage(fichier, 3000, 0.85);
  const ticket = await televerserImage({ type: "image" }, legere === fichier ? fichier : new File([legere], fichier.name, { type: legere.type }));
  if (!ticket) return null;
  f.ticket = ticket;
  if (f.fichier === fichier) f.fichier = null;
  return ticket;
}

/* Préremplir avec le ticket (Réglages LLM) : la photo est envoyée au fournisseur, qui rend la date, le total et les
   lignes par catégorie. Une seule lecture réussie par dépense ; une nouvelle dépense devient un brouillon à ce
   moment-là. `f.lecture` garde l'attente affichée tant que la réponse n'est pas là, `f.erreurLecture` le dernier échec. */
async function preremplir(id, f) {
  if (f.lecture) return;
  f.lecture = true;
  f.erreurLecture = "";
  afficher();
  try {
    await lireTicket(id, f);
  } finally {
    f.lecture = false;
    afficher();
  }
}

async function lireTicket(id, f) {
  const ticket = await envoyerPhoto(f);
  if (ticket === null) return;
  if (!ticket) return notifier("Ajoute d'abord la photo du ticket.");
  if (!await envoyer("depenses/lire", { id, ticket })) return;
  const { lecture, lecture_erreur: erreur, depense } = app.etat;
  if (lecture) {
    Object.assign(f, {
      mode: "communaute", melange: true, montant: enSaisie(lecture.montant), date: lecture.date || f.date, motif: f.motif || lecture.motif,
      categories: lecture.lignes.map(l => ({ categorie: l.categorie, montant: enSaisie(l.montant) })),
      articles: lecture.articles, relecture: lecture.articles.length > 0, articlesChanges: false,
    });
    notifier(lecture.ecart ? `Ticket lu, mais les lignes ne tombent pas juste (écart de ${euros(Math.abs(lecture.ecart))}) : vérifie.` : "Ticket lu : vérifie les catégories.", !lecture.ecart);
  } else {
    f.erreurLecture = erreur.charAt(0).toUpperCase() + erreur.slice(1) + ".";
    notifier(f.erreurLecture);
  }
  if (!id) {
    if (f.envoi) { await retirer(f.envoi); delete f.envoi; }   // elle est maintenant sur le site : plus rien à envoyer d'ici
    formulaires[depense] = f;
    if (formulaires.nouvelle === f) delete formulaires.nouvelle;
    if (location.hash === "#depenses/nouvelle") location.replace("#depenses/" + depense);
  }
}

/* La relecture : une étape à part, ouverte dès que le ticket est lu, et qu'on peut rouvrir depuis la saisie. Chaque article
   garde sa catégorie ; « C'est bon » en refait les totaux de la répartition. Sans changement de catégorie, la répartition
   reste telle quelle : elle a pu être corrigée à la main. */
function totauxArticles(f) {
  const totaux = new Map();
  for (const a of f.articles) totaux.set(a.categorie, (totaux.get(a.categorie) || 0) + a.montant);
  return [...totaux];
}

const nomCategorie = id => app.etat.categories.categories.find(c => c.id === id)?.nom || "Catégorie supprimée";

function vueRelecture(f) {
  const totaux = el("div", { class: "liste-groupee", "aria-live": "polite" });
  const majTotaux = () => totaux.replaceChildren(...totauxArticles(f).map(([id, m]) => el("div", { class: "ligne" },
    el("span", { class: "ligne-texte" }, nomCategorie(id)), el("span", { class: "ligne-valeur" }, euros(m)))));
  majTotaux();
  const total = lireEuros(f.montant) || 0, somme = f.articles.reduce((t, a) => t + a.montant, 0), ecart = total - somme;
  const fermer = () => { f.relecture = false; afficher(); scrollTo(0, 0); };
  return [
    el("h2", {}, "Relis le ticket"),
    el("p", { class: "doux petit note" }, "Change la catégorie d'un article si elle est fausse. Un achat perso va dans Non géré : il reste à la charge du payeur."),
    f.ticket && el("button", { type: "button", class: "discret", onclick: () => ouvrirVisionneuse([f.ticket], 0) }, "Voir la photo du ticket"),
    el("div", { class: "liste-groupee" }, f.articles.map(a => el("div", { class: "ligne" },
      el("span", { class: "ligne-texte" }, a.libelle || "Article sans nom", el("span", { class: "doux petit" }, euros(a.montant))),
      choixCategorie(a, `Catégorie de ${a.libelle || "l'article"}`, () => { f.articlesChanges = true; majTotaux(); })))),
    el("h2", {}, "Total par catégorie"),
    totaux,
    ecart !== 0 && el("p", { class: "alerte-ligne" }, icone("info"),
      `Les articles font ${euros(somme)}, pour un ticket de ${euros(total)} : un montant a été mal lu. Corrige-le à l'étape suivante, dans la répartition.`),
    el("div", { class: "actions" }, el("button", { class: "btn principal large", type: "button", onclick: () => {
      if (f.articlesChanges) {
        const parts = totauxArticles(f);
        const negatif = parts.find(([, m]) => m < 0);
        if (negatif) return notifier(`${nomCategorie(negatif[0])} passe sous zéro : mets la remise dans la même catégorie que son article.`);
        f.mode = "communaute";
        f.melange = true;
        f.categories = parts.filter(([, m]) => m > 0).map(([categorie, m]) => ({ categorie, montant: enSaisie(m) }));
        f.articlesChanges = false;
      }
      fermer();
    } }, "C'est bon")),
  ];
}

function boutonLecture(d, f) {
  const llm = app.etat.llm;
  if (!llm) return null;
  const deja = Boolean(d?.lu_llm);
  return [
    el("button", { class: "btn large", type: "button", disabled: deja || f.lecture || (!f.fichier && !f.ticket), onclick: () => preremplir(d?.id || "", f) },
      deja ? "Ce ticket a déjà été lu" : f.lecture ? "Lecture du ticket en cours..." : f.erreurLecture ? "Réessayer la lecture" : "Préremplir avec le ticket"),
    el("p", { class: "note", role: "status" }, f.lecture ? "Ça peut prendre une minute. Reste sur cette page : elle se remplira toute seule." : !deja && f.erreurLecture),
    el("p", { class: "doux petit" }, `La photo est envoyée à ${llm.fournisseur} pour être lue. Cache ta carte de fidélité si tu préfères. C'est un préremplissage : vérifie tout avant d'envoyer.`),
  ];
}

/* `action` : "brouillon", "envoyer", ou "valider" (un staff, sur le brouillon d'un autre : enregistré et validé d'un coup). */
const simple = f => f.mode === "communaute" && !f.melange;   // une seule catégorie, qui prend tout le montant

function contenuDe(f, montant) {
  const corps = { date: f.date, motif: f.motif, montant: montant || 0, mode: f.mode, articles: f.articles };
  if (f.mode === "egales") corps.concernes = f.concernes;
  else if (f.mode === "exacts") corps.lignes = f.concernes.map(nom => ({ nom, montant: lireEuros(f.exacts[nom]) || 0 }));
  else corps.lignes = f.categories.filter(l => l.categorie).map(l => ({ categorie: l.categorie, montant: (simple(f) ? montant : lireEuros(l.montant)) || 0 }));
  return corps;
}

async function sauver(id, f, action) {
  if (f.lecture) return notifier("Attends la fin de la lecture du ticket.");
  if (action === "envoyer") {
    if (simple(f) && !f.categories[0]?.categorie) return notifier("Dis ce que c'était surtout, ou choisis Un mélange.");
    if (f.mode !== "communaute" && f.concernes.every(n => n === app.moi)) return notifier("Il n'y a que toi : ajoute ceux pour qui tu as payé.");
    // Ce que le site refuserait se dit tout de suite : sans réseau, sa réponse viendrait bien plus tard.
    if (!f.motif.trim()) return notifier("Dis ce que c'était.");
    if (lireEuros(f.montant) === 0) return notifier("Le montant doit être plus grand que zéro.");
    if (lireEuros(f.montant) && f.mode !== "egales" && !simple(f) && totalLignes(f) !== lireEuros(f.montant)) return notifier(texteTotal(f));
  }
  const envoi = action !== "brouillon";
  const montant = lireEuros(f.montant);
  if (montant === null && (envoi || f.montant)) return notifier("Indique un montant valable, par exemple 12,50.");
  if (action === "valider" && !confirm(`Valider « ${f.motif} » (${euros(montant)}) ? Elle ne se modifiera plus.`)) return;
  if (!id) {
    if (f.garde) return;   // un second toucher pendant l'envoi
    f.garde = true;
    try {
      const issue = await enregistrerNouvelle(f, { ...contenuDe(f, montant), envoyer: action === "envoyer", valider: false });
      if (issue !== "envoye" && issue !== "garde") return;
      notifier(issue === "garde" ? GARDEE() : "Envoyé : un staff vérifie, puis chacun saura ce qu'il te doit.", true);
      location.replace("#depenses");
    } finally { f.garde = false; }
    return;
  }
  const ticket = await envoyerPhoto(f);
  if (ticket === null) return;
  const corps = { ...contenuDe(f, montant), ticket, envoyer: action === "envoyer", valider: action === "valider", id };
  if (!await envoyer(ROUTE, corps)) return;
  delete formulaires[id];
  notifier({ brouillon: "Brouillon enregistré.", envoyer: "Envoyé : un staff vérifie, puis chacun saura ce qu'il te doit.", valider: "Dépense validée." }[action], true);
  if (location.hash.startsWith("#validation")) location.replace("#validation");
  else location.replace(envoi ? "#depenses" : "#depenses/" + id);
}

/* Quitter la page garde ce qui est saisi : un brouillon, sur le serveur (ou ici, sans réseau), à retrouver dans « Ce que j'ai payé ». Sans photo
   ni montant ni motif, il n'y a rien à garder ; après l'envoi, le formulaire n'existe plus et rien ne part. */
const empreinte = f => JSON.stringify([f.date, f.motif, f.montant, f.mode, f.ticket, f.fichier?.name, f.concernes, f.exacts, f.categories, f.melange]);

async function garder(cle) {
  const f = formulaires[cle];
  if (f?.envoi && !f.garde && f.origine === empreinte(f)) {   // reprise du téléphone, et pas touchée : elle attend comme avant
    mettreEnPause(f.envoi, false);
    delete formulaires[cle];
    return afficher();
  }
  if (!f || f.lecture || f.garde || f.origine === empreinte(f) || !(f.motif.trim() || f.montant || f.fichier || f.ticket)) return;
  const montant = lireEuros(f.montant);
  if (montant === null && f.montant) return;   // montant illisible : le formulaire reste tel quel dans cette page
  f.garde = true;
  try {
    if (cle === "nouvelle") {
      const issue = await enregistrerNouvelle(f, { ...contenuDe(f, montant), envoyer: false });
      if (issue === "envoye") notifier("Gardé dans « Ce que j'ai payé », à finir quand tu veux.", true);
      if (issue === "garde") notifier(GARDEE(), true);
      return afficher();
    }
    const ticket = await envoyerPhoto(f);
    if (ticket === null) return;
    if (await envoyer(ROUTE, { ...contenuDe(f, montant), ticket, id: cle })) {
      delete formulaires[cle];
      notifier("Gardé dans « Ce que j'ai payé », à finir quand tu veux.", true);
    }
  } finally { f.garde = false; }
}

window.addEventListener("hashchange", ev => {
  const [, avant] = new URL(ev.oldURL).hash.match(/^#depenses\/(.+)$/) || [];
  if (avant && app.etat && location.hash !== "#depenses/" + avant && (avant === "nouvelle" || trouverDepense(avant)?.etat === "brouillon")) garder(avant);
});

/* `pourStaff` : un staff complète le brouillon d'un autre (Validation), puis le valide. */
export function vueSaisie(d, pourStaff = false) {
  const id = d?.id || "";
  const f = formulaires[id || "nouvelle"] ??= nouveauFormulaire(d);
  if (f.relecture) return vueRelecture(f);
  f.origine ??= empreinte(f);
  const groupe = f.mode === "communaute";
  const champ = (libelle, cle, props) => el("label", { class: "champ" }, libelle, champTexte(f, cle, props));
  const montant = champTexte(f, "montant", { inputmode: "decimal", placeholder: "0,00" });
  montant.addEventListener("input", () => majTotal(f));
  const supprimer = async () => {
    if (confirm("Supprimer ce brouillon ?") && await envoyer("depenses/supprimer", { id })) { delete formulaires[id]; location.replace("#depenses"); }
  };
  return [
    pourStaff && el("section", { class: "carte bandeau" }, el("p", {}, `Brouillon de ${d.auteur}, pas encore envoyé. Complète-le et valide-le à sa place : ${d.auteur} reste le payeur, et sera prévenu.`)),
    d?.refus && el("section", { class: "carte bandeau" }, el("p", {}, el("strong", {}, "À corriger : "), d.refus)),
    choixTicket(f),
    boutonLecture(d, f),
    f.articles.length > 0 && !f.lecture && el("button", { class: "btn large", type: "button", onclick: () => { f.relecture = true; afficher(); scrollTo(0, 0); } },
      "Relire le ticket ligne par ligne"),
    el("div", { class: "carte separe" },
      el("label", { class: "champ" }, "Combien ? (en euros)", montant),
      champ("C'était quoi ?", "motif", { maxlength: 120, placeholder: "Courses Leclerc, McDo..." }),
      champ("Quand ?", "date", { type: "date" })),
    el("h2", {}, "Pour qui ?"),
    segments("Pour qui ?", [["groupe", "Tout le groupe"], ["certains", "Certains"]], groupe ? "groupe" : "certains",
      v => { f.mode = v === "groupe" ? "communaute" : groupe ? "egales" : f.mode; }),
    groupe && [el("h2", {}, "C'était surtout"), choixSurtout(f)],
    !groupe && [choixPersonnes(f),
      segments("Partage", [["egales", "Même part pour tous"], ["exacts", "Chacun son montant"]], f.mode, v => { f.mode = v; }),
      f.mode === "exacts" && lignesExactes(f)],
    f.mode !== "egales" && !simple(f) && el("p", { class: "note", id: "reste-depense", "aria-live": "polite" }, texteTotal(f)),
    pourStaff ? el("div", { class: "actions" },
      el("button", { class: "btn principal large", type: "button", onclick: () => sauver(id, f, "valider") }, "Valider"),
      el("button", { class: "btn large", type: "button", onclick: () => sauver(id, f, "brouillon") }, "Enregistrer le brouillon"))
    : el("div", { class: "actions" },
      el("button", { class: "btn principal large", type: "button", onclick: () => sauver(id, f, "envoyer") }, "Envoyer"),
      id && el("button", { class: "btn danger large", type: "button", onclick: supprimer }, "Supprimer")),
    !pourStaff && el("p", { class: "doux petit note" }, "Pas fini ? Quitte la page : c'est gardé. Une photo du ticket suffit, le staff peut compléter."),
  ];
}

export function oublierSaisie(id) {
  delete formulaires[id || "nouvelle"];
}

/* --- Détail (lecture) ---------------------------------------------------------------------------------------- */

function lignesParts(parts) {
  return el("div", { class: "liste-groupee" }, Object.entries(parts).sort((a, b) => b[1] - a[1]).map(([nom, m]) => el("div", { class: "ligne" },
    avatar(nom, 28), el("span", { class: "ligne-texte" }, nom), el("span", { class: "ligne-valeur" }, euros(m)))));
}

const PHRASES = { envoyee: "envoyée", validee: "validée", refusee: "refusée" };

export function detailDepense(d, actions = null) {
  return [
    el("section", { class: "carte entete-depense" },
      el("div", { class: "rangee" }, qui(d.auteur, true), el("strong", {}, d.auteur), el("span", { class: "doux" }, `· ${dateCourte(d.date)}`)),
      el("p", { class: "montant-grand" }, euros(d.montant)),
      el("span", { class: "etat-depense " + d.etat }, ETATS[d.etat] + (d.remboursement ? ` · ${REMBOURSEMENT[d.remboursement]}` : ""))),
    d.ticket && el("button", { type: "button", class: "ticket-grand", onclick: () => ouvrirVisionneuse([d.ticket], 0) },
      el("img", { src: urlApercu(d.ticket), alt: "Photo du ticket" })),
    el("h2", {}, MODES[d.mode]),
    d.mode === "egales" && el("div", { class: "carte" }, el("p", {}, d.concernes.join(", "))),
    d.mode !== "egales" && el("div", { class: "liste-groupee" }, d.lignes.map(l => el("div", { class: "ligne" },
      el("span", { class: "ligne-texte" }, l.nom_categorie || l.nom), el("span", { class: "ligne-valeur" }, euros(l.montant))))),
    d.etat === "validee" && [el("h2", {}, "Les parts, figées à la validation"), lignesParts(d.parts)],
    d.apercu && [el("h2", {}, "Les parts si on validait maintenant"), lignesParts(d.apercu)],
    d.apercu_erreur && el("p", { class: "alerte-ligne" }, icone("info"), `Impossible à valider : ${d.apercu_erreur}.`),
    actions,
    d.historique.length > 0 && [el("h2", {}, "Historique"), el("div", { class: "liste-groupee" }, d.historique.map(h => el("div", { class: "ligne" },
      el("span", { class: "ligne-texte" }, `${PHRASES[h.action] || h.action} par ${h.par}`, h.detail && el("span", { class: "doux petit" }, h.detail)),
      el("span", { class: "ligne-valeur petit" }, ilYa(h.quand)))))],
  ];
}

export function vueDepense(id) {
  if (numeroGardee(id)) {
    const x = trouverGardee(id);
    return x ? vueGardee(x) : el("p", { class: "doux" }, "Cette dépense n'est plus sur ce téléphone : elle est arrivée sur le site, ou tu l'as supprimée.");
  }
  const d = trouverDepense(id);
  if (!d) return el("p", { class: "doux" }, "Cette dépense n'existe pas, ou tu ne peux pas la voir.");
  if (d.auteur === app.moi && d.etat === "brouillon") return vueSaisie(d);
  return detailDepense(d);
}

export const titreDepense = id => trouverDepense(id)?.motif || trouverGardee(id)?.corps.motif || "Dépense";

export function resumeDepenses() {
  const miennes = mesDepenses();
  const attente = miennes.filter(d => d.etat === "attente").length;
  const refusees = miennes.filter(d => d.etat === "brouillon" && d.refus).length;
  const finir = miennes.filter(d => d.etat === "brouillon").length;
  const ici = depensesGardees();
  const bloquees = ici.filter(x => x.erreur).length;
  if (bloquees) return `${bloquees} à corriger`;
  if (ici.length) return `${ici.length} sur ce téléphone`;
  return refusees ? `${refusees} à corriger` : finir ? `${finir} à finir` : attente ? `${attente} chez le staff` : miennes.length ? "Tout est partagé" : "Rien pour l'instant";
}

export const nouvelleDepense = () => { oublierSaisie(""); location.hash = "#depenses/nouvelle"; };
