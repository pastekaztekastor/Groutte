import { app, el, icone, avatar, compte, estStaff, envoyer, notifier, ouvrirModale, ouvrirFeuille, fermerModale, pluriel, jourCourt, iso, saisie, oublier, brouillons, lienContact } from "./commun.js";
import { widget, chiffre, valeur, sous, etat, widgets } from "./tableau.js";

/* #gages : les gages de 2027 d'un coup d'œil, chaque bloc a sa page courte :
   - #gages/grille         : ma grille de bingo ; on touche une case pour y mettre un gage ;
   - #gages/deadpool       : parier sur qui craquera en premier ;
   - #gages/liste          : tous les gages, tenus et ratés ;
   - #gages/grilles        : les grilles des autres, une fois figées ; #gages/grilles-<nom> : l'une d'elles.
   #gages-staff (et /<id>) : le staff crée les gages, enregistre les échecs, règle la taille et la date limite.
   Le serveur ne donne les grilles et les paris des autres qu'à la fermeture (serveur/gages.py). */

const g = () => app.etat.gages;
const gage = id => g().liste.find(x => x.id === id);
const nomme = nom => nom === app.moi ? "Moi" : nom;
const deQui = x => x.qui ? nomme(x.qui) : "Tout le groupe";
const photo = (x, taille) => x.qui ? avatar(x.qui, taille) : icone("fa-presence");
const rates = () => g().liste.filter(x => x.echec).sort((a, b) => a.echec.le.localeCompare(b.echec.le));
const placees = cases => cases.filter(Boolean).length;
const jour = j => jourCourt(j).toLowerCase();   // « ven. 15/01 », au milieu d'une phrase
const limite = () => jour(g().reglages.limite);
const attendus = () => Math.min(g().grille.length, g().liste.filter(x => !x.echec || g().grille.includes(x.id)).length);
const grilleIncomplete = () => !g().fige && placees(g().grille) < attendus();
const peutParier = () => !g().paris_fermes && g().pariables.some(n => n !== app.moi);
const nombreBingos = b => b.length ? pluriel(b.length, "bingo") : "Pas encore de bingo";

/* --- La grille ------------------------------------------------------------------------------------------------ */

const cote = cases => Math.sqrt(cases.length);

function miniGrille(cases) {
  return el("span", { class: "mini-bingo", style: `--cote: ${cote(cases)}`, "aria-hidden": "true" },
    cases.map(id => el("span", { class: gage(id)?.echec ? "ratee" : id ? "placee" : "" })));
}

/* `toucher(index)` : ce que fait une case ; les cases d'un bingo sont cerclées. */
function grille(cases, bingos, toucher) {
  const gagnantes = new Set(bingos.flat());
  const n = cote(cases);
  return el("div", { class: `grille-bingo cote-${n}`, style: `--cote: ${n}` }, cases.map((id, i) => {
    const x = gage(id);
    const ou = `Ligne ${Math.floor(i / n) + 1}, colonne ${i % n + 1}`;
    const classe = ["case-bingo", !x && "vide", x?.echec && "ratee", gagnantes.has(i) && "ligne-bingo"].filter(Boolean).join(" ");
    return el("button", { class: classe, type: "button", disabled: !x && !toucher, onclick: () => toucher ? toucher(i) : lireGage(x),
      "aria-label": `${ou} : ${x ? `${deQui(x)}, ${x.texte}${x.echec ? ", raté" : ""}` : "vide"}` },
      x ? [photo(x, n === 5 ? 20 : 26), el("span", { class: "extrait" }, x.texte)] : toucher && icone("fa-ajouter"));
  }));
}

const ditEchec = x => `${nomme(x.echec.qui)} ${x.echec.qui === app.moi ? "(j'ai craqué)" : "a craqué"} le ${jour(x.echec.le)}`;

function lireGage(x) {
  ouvrirFeuille(deQui(x), [el("p", { class: "texte-libre" }, x.texte), el("p", { class: "doux" }, x.echec ? ditEchec(x) : "Tient toujours.")]);
}

const enregistrerGrille = cases => envoyer("gages/grille", { cases });

/* Une case de ma grille : choisir son gage. Un gage déjà placé ailleurs échange sa place avec celui-ci. */
function choisirCase(i) {
  const cases = g().grille;
  const actuel = gage(cases[i]);
  if (actuel?.echec) return lireGage(actuel);
  const choisir = async id => {
    const suite = [...g().grille];
    const avant = suite.indexOf(id);
    if (id && avant >= 0) suite[avant] = suite[i];
    suite[i] = id;
    if (await enregistrerGrille(suite)) fermerModale();
  };
  const choix = g().liste.filter(x => !x.echec && x.id !== cases[i]).sort((a, b) => cases.includes(a.id) - cases.includes(b.id));
  ouvrirFeuille(actuel ? "Changer cette case" : "Quel gage ici ?", [
    actuel && el("p", {}, el("strong", {}, deQui(actuel)), ` : ${actuel.texte}`),
    actuel && el("button", { class: "btn large", type: "button", onclick: () => choisir("") }, "Vider la case"),
    actuel && choix.length > 0 && el("h2", {}, "Mettre à la place"),
    choix.length ? el("div", { class: "liste-groupee" }, choix.map(x => el("button", { class: "ligne ligne-gage", type: "button", onclick: () => choisir(x.id) },
      photo(x, 32), el("span", { class: "ligne-texte" }, x.texte, el("span", { class: "doux petit" }, deQui(x), cases.includes(x.id) && " · déjà placé, échange les deux cases")))))
      : el("p", { class: "doux" }, "Il n'y a pas d'autre gage à placer."),
  ]);
}

/* Les cases vides, remplies au sort avec les gages pas encore placés. */
function completerAuHasard() {
  const cases = [...g().grille];
  const libres = g().liste.filter(x => !x.echec && !cases.includes(x.id)).map(x => x.id);
  cases.forEach((id, i) => {
    if (!id && libres.length) [cases[i]] = libres.splice(Math.floor(Math.random() * libres.length), 1);
  });
  return enregistrerGrille(cases);
}

const sansGage = () => el("p", { class: "doux" }, "Aucun gage pour l'instant : le staff doit encore les saisir.");

function vueGrille() {
  const e = g();
  if (!e.liste.length) return sansGage();
  const reste = attendus() - placees(e.grille);
  return [
    el("p", { class: "doux" }, e.fige ? "Les grilles sont figées. Une case se coche quand son gage est raté."
      : `Touche une case pour y mettre un gage, jusqu'au ${limite()} compris. Une case se coche quand son gage est raté : une ligne, une colonne ou une diagonale entière, c'est un bingo.`),
    grille(e.grille, e.bingos, e.fige ? null : choisirCase),
    e.bingos.length > 0 && el("p", { class: "alerte-ligne" }, icone("fa-valider"), `${pluriel(e.bingos.length, "bingo")} !`),
    grilleIncomplete() && el("div", { class: "actions" }, el("button", { class: "btn large", type: "button", onclick: completerAuHasard }, "Compléter au hasard")),
    !e.fige && reste === 0 && placees(e.grille) < e.grille.length && el("p", { class: "doux petit note" }, "Tous les gages sont placés. Une case vide ne se coche jamais : mets-la où elle gêne le moins."),
  ];
}

/* --- La dead pool ---------------------------------------------------------------------------------------------- */

function prix() {
  return el("p", { class: "doux" }, g().reglages.prix ? `À gagner : ${g().reglages.prix}` : "À gagner : la gloire, tant que le staff n'a rien décidé.");
}

function vueDeadPool() {
  const e = g();
  if (!e.liste.length) return sansGage();
  if (e.paris_fermes) {
    const parCible = {};
    for (const [n, sur] of Object.entries(e.paris)) (parCible[sur] ??= []).push(n);
    const gagnants = Object.keys(e.paris).filter(n => e.premiers.includes(e.paris[n]));
    return [
      el("section", { class: "carte" },
        el("h3", {}, e.premiers.length ? `Premier à craquer : ${e.premiers.map(nomme).join(", ")}` : "Personne n'a encore craqué"),
        e.premiers.length > 0 && el("p", {}, gagnants.length ? `Bien vu : ${gagnants.map(nomme).join(", ")}` : "Personne ne l'avait vu venir."),
        prix()),
      el("h2", {}, "Les paris"),
      Object.keys(parCible).length ? el("div", { class: "liste-groupee" }, Object.keys(parCible).sort((a, b) => parCible[b].length - parCible[a].length).map(sur =>
        el("div", { class: "ligne" }, avatar(sur, 32), el("span", { class: "ligne-texte" }, nomme(sur), el("span", { class: "doux petit" }, `Par ${parCible[sur].map(nomme).join(", ")}`)),
          el("span", { class: "ligne-valeur" }, parCible[sur].length))))
        : el("p", { class: "doux" }, "Personne n'avait parié."),
    ];
  }
  const autres = e.pariables.filter(n => n !== app.moi);
  return [
    el("p", { class: "doux" }, `Qui craquera en premier ? Tu peux changer d'avis jusqu'au ${limite()} compris, ou jusqu'au premier gage raté. Les paris restent secrets jusque-là.`),
    prix(),
    autres.length ? el("div", { class: "liste-groupee liste-membres" }, autres.map(n => {
      const choisi = e.pari === n;
      return el("button", { class: "ligne entree", type: "button", "aria-pressed": String(choisi), onclick: () => envoyer("gages/parier", { qui: choisi ? "" : n }) },
        avatar(n, 32), el("span", { class: "ligne-texte" }, n), choisi && icone("fa-valider"));
    })) : el("p", { class: "doux" }, "Personne d'autre que toi n'a de gage pour l'instant."),
    el("p", { class: "doux petit note" }, `${pluriel(e.nb_paris, "pari")} pour l'instant. On ne parie pas sur soi.`),
  ];
}

/* --- La liste et les grilles des autres ---------------------------------------------------------------------------- */

function ligneGage(x, lien) {
  const contenu = [photo(x, 32), el("span", { class: "ligne-texte" }, x.texte, el("span", { class: "doux petit" }, x.echec ? ditEchec(x) : deQui(x))),
    x.echec && el("span", { class: "badge refus" }, "Raté")];
  return lien ? el("a", { class: "ligne ligne-gage", href: lien }, contenu, icone("chevron-droite")) : el("div", { class: "ligne ligne-gage" }, contenu);
}

function groupesDeGages(lien = () => "") {
  const tenus = g().liste.filter(x => !x.echec).sort((a, b) => a.qui.localeCompare(b.qui, "fr"));
  return [
    rates().length > 0 && [el("h2", {}, `Ratés (${rates().length})`), el("div", { class: "liste-groupee" }, rates().map(x => ligneGage(x, lien(x))))],
    tenus.length > 0 && [el("h2", {}, `Ils tiennent (${tenus.length})`), el("div", { class: "liste-groupee" }, tenus.map(x => ligneGage(x, lien(x))))],
  ];
}

const vueListe = () => g().liste.length ? groupesDeGages() : sansGage();

function vueGrilles() {
  const e = g();
  if (!e.fige) return el("p", { class: "doux" }, `Les grilles des autres se découvrent une fois figées, après le ${limite()}.`);
  const noms = Object.keys(e.grilles).filter(n => n !== app.moi).sort((a, b) => e.grilles[b].bingos.length - e.grilles[a].bingos.length || a.localeCompare(b, "fr"));
  return noms.length ? el("div", { class: "liste-groupee" }, noms.map(n => el("a", { class: "ligne", href: "#gages/grilles-" + encodeURIComponent(n) },
    avatar(n, 32), el("span", { class: "ligne-texte" }, nomme(n), el("span", { class: "doux petit" }, nombreBingos(e.grilles[n].bingos))), icone("chevron-droite"))))
    : el("p", { class: "doux" }, "Personne d'autre n'a rempli sa grille.");
}

function vueGrilleDe(nom) {
  const x = g().grilles?.[nom];
  return x ? [el("p", { class: "doux" }, nombreBingos(x.bingos)), grille(x.cases, x.bingos, null)] : vueGrilles();
}

/* --- Le tableau de bord ---------------------------------------------------------------------------------------- */

function motDeadPool() {
  const e = g();
  if (e.premiers.length) return [valeur(`${e.premiers.map(nomme).join(", ")} en premier`), e.pari && (e.premiers.includes(e.pari) ? etat("J'ai gagné", "doit") : sous(`J'avais dit ${e.pari}`))];
  if (e.pari) return [valeur(e.pari), sous("Mon pari")];
  return [valeur("Pas de pari"), peutParier() && etat("À toi de jouer", "dois")];
}

function vueGages() {
  const e = g();
  if (!e.liste.length) return [sansGage(), estStaff() && el("a", { class: "btn principal large", href: "#gages-staff" }, "Saisir les gages")];
  const autres = Object.entries(e.grilles || {}).filter(([n]) => n !== app.moi);
  return widgets(
    widget("#gages/grille", "fa-checklist", "Ma grille", [
      miniGrille(e.grille), valeur(e.bingos.length ? nombreBingos(e.bingos) : e.fige ? nombreBingos([]) : `${placees(e.grille)} sur ${attendus()} gages placés`),
      grilleIncomplete() ? etat(`À finir avant le ${limite()} au soir`, "dois") : !e.fige && sous(`Modifiable jusqu'au ${limite()}`)], { large: true }),
    widget("#gages/deadpool", "fa-tournois", "Dead pool", motDeadPool()),
    widget("#gages/liste", "fa-valider", "Les gages", [chiffre(e.liste.length - rates().length, `sur ${e.liste.length}`), sous("tiennent encore")]),
    widget("#gages/grilles", "fa-presence", "Les grilles des autres", e.fige ? [valeur(pluriel(autres.length, "grille")), sous(`${autres.filter(([, x]) => x.bingos.length).length} avec un bingo`)]
      : sous(`Secrètes jusqu'au ${limite()}`), { large: true }));
}

const PAGES = { grille: ["Ma grille", vueGrille], deadpool: ["Dead pool", vueDeadPool], liste: ["Les gages", vueListe], grilles: ["Les grilles des autres", vueGrilles] };

export function ecranGages(argument) {
  if (argument.startsWith("grilles-")) {
    const nom = argument.slice(8);
    return { titre: compte(nom) ? `Grille de ${nom}` : "Grille", retour: ["#gages/grilles", "Les grilles"], vue: () => vueGrilleDe(nom) };
  }
  const page = PAGES[argument];
  return page ? { titre: page[0], retour: ["#gages", "Gages 2027"], vue: page[1] } : { titre: "Gages 2027", vue: vueGages };
}

export function resumeGages() {
  const e = g();
  if (!e.liste.length) return "Bingo et dead pool";
  if (grilleIncomplete()) return "Grille à remplir";
  return rates().length ? `${pluriel(rates().length, "gage")} raté${rates().length > 1 ? "s" : ""}` : "Tout le monde tient";
}

/* Sur l'accueil : ce qui m'attend avant la date limite, et le bloc de la rubrique. */
export const aFaireGages = () => [
  grilleIncomplete() && ["#gages/grille", "Remplir ma grille de bingo"],
  peutParier() && !g().pari && ["#gages/deadpool", "Parier sur le premier qui craque"],
];

export function widgetGages() {
  const e = g();
  return e.liste.length > 0 && widget("#gages", "fa-checklist", "Gages 2027", [miniGrille(e.grille), valeur(e.bingos.length ? nombreBingos(e.bingos) : resumeGages())]);
}

/* --- Staff ---------------------------------------------------------------------------------------------------- */

const choixPersonne = (valeurActuelle, vide) => el("select", { "aria-label": "Qui", required: !vide }, el("option", { value: "" }, vide || "Choisir"),
  app.etat.comptes.filter(c => !c.desactive || c.nom === valeurActuelle).map(c => c.nom).sort((a, b) => a.localeCompare(b, "fr"))
    .map(n => el("option", { value: n, selected: n === valeurActuelle }, n)));

/* Ajouter (x absent) ou modifier un gage. En ajoutant, la personne d'avant reste choisie : on en saisit plusieurs de suite. */
let dernier = null;
function saisirGage(x) {
  const cle = "gages.texte." + (x?.id || "nouveau");
  const texte = saisie(cle, { valeur: x?.texte || "", maxlength: 120, placeholder: "Courir un semi-marathon", required: true });
  const qui = choixPersonne(x ? x.qui : dernier ?? app.moi, "Tout le groupe");
  ouvrirModale(x ? "Modifier le gage" : "Nouveau gage", [
    el("label", { class: "champ" }, "Le gage ou l'objectif", texte), el("label", { class: "champ" }, "Pour qui", qui),
    x && el("p", { class: "doux petit" }, "Il reste où il est dans les grilles déjà faites."),
  ], x ? "Enregistrer" : "Ajouter", async () => {
    if (!await envoyer("gages/enregistrer", { id: x?.id || "", texte: texte.value, qui: qui.value })) return false;
    oublier(cle);
    if (!x) dernier = qui.value;
    notifier(x ? "Gage modifié." : "Gage ajouté.", true);
    return true;
  });
}

function enregistrerEchec(x) {
  const le = el("input", { type: "date", value: iso(new Date()), max: iso(new Date()), required: true });
  const qui = !x.qui && choixPersonne("");
  const premier = !rates().length;
  ouvrirModale("Gage raté", [
    el("p", {}, x.qui && el("strong", {}, `${x.qui} : `), x.texte),
    qui && el("label", { class: "champ" }, "Qui a craqué", qui), el("label", { class: "champ" }, "Quel jour", le),
    el("p", { class: "doux petit" }, `Tout le monde sera prévenu, et la case se cochera dans les grilles.${premier ? " C'est le premier : la dead pool sera fermée et les paris révélés." : ""}`),
  ], "Enregistrer l'échec", () => envoyer("gages/echec", { id: x.id, le: le.value, qui: qui ? qui.value : x.qui }));
}

function vueGageStaff(id) {
  const x = gage(id);
  if (!x) return el("p", { class: "doux" }, "Ce gage n'existe plus.");
  return [
    el("section", { class: "carte" }, el("p", { class: "texte-libre" }, x.texte), el("p", { class: "doux" }, x.qui ? el("a", { href: lienContact(x.qui) }, x.qui) : "Tout le groupe"),
      x.echec && el("p", {}, ditEchec(x))),
    el("div", { class: "actions" },
      x.echec ? el("button", { class: "btn large", type: "button", onclick: () => confirm(`Annuler l'échec de ${x.echec.qui} ? La case se décochera partout.`) && envoyer("gages/annuler", { id }) }, "Annuler l'échec")
        : el("button", { class: "btn principal large", type: "button", onclick: () => enregistrerEchec(x) }, "Enregistrer l'échec"),
      el("button", { class: "btn large", type: "button", onclick: () => saisirGage(x) }, "Modifier"),
      !x.echec && !g().fige && el("button", { class: "btn danger large", type: "button", onclick: async () => {
        if (confirm(`Supprimer « ${x.texte} » ? Sa case sera vide dans les grilles déjà faites.`) && await envoyer("gages/supprimer", { id })) location.replace("#gages-staff");
      } }, "Supprimer")),
  ];
}

function reglagesBingo() {
  const r = g().reglages;
  const date = el("input", { type: "date", value: r.limite, "aria-label": "Date limite" });
  date.onchange = () => {
    const rouvre = g().fige && date.value >= iso(new Date());
    if (!date.value || (rouvre && !confirm("Rouvrir les grilles ? Chacun a déjà pu voir celles des autres."))) { date.value = r.limite; return; }
    envoyer("gages/reglages", { limite: date.value });
  };
  const taille = el("select", { "aria-label": "Taille des grilles", disabled: g().fige }, [3, 4, 5].map(t => el("option", { value: t, selected: t === r.taille }, `${t} x ${t}`)));
  taille.onchange = () => {
    const t = Number(taille.value);
    if (t < r.taille && !confirm(`Passer en ${t} x ${t} ? Dans les grilles déjà faites, les cases qui dépassent seront perdues.`)) { taille.value = r.taille; return; }
    envoyer("gages/reglages", { taille: t });
  };
  const cle = "gages.prix";
  const prixChamp = saisie(cle, { valeur: r.prix, maxlength: 120, placeholder: "Une tournée offerte par le perdant" });
  prixChamp.onchange = async () => { if (await envoyer("gages/reglages", { prix: brouillons[cle] ?? r.prix }, { siLibre: true })) oublier(cle); };
  const n = r.taille * r.taille;
  return [
    el("h2", {}, "Le bingo et la dead pool"),
    el("div", { class: "liste-groupee" },
      el("label", { class: "ligne" }, el("span", { class: "ligne-texte" }, "Taille des grilles", el("span", { class: "doux petit" }, `${n} cases pour ${pluriel(g().liste.length, "gage")}`)), taille),
      el("label", { class: "ligne" }, el("span", { class: "ligne-texte" }, "Dernier jour pour jouer", el("span", { class: "doux petit" }, g().fige ? "Les grilles sont figées" : "Ensuite, tout est figé")), date)),
    el("div", { class: "carte prix-gages" }, el("label", { class: "champ" }, "Ce que gagne le bon parieur (facultatif)", prixChamp)),
    g().liste.length > 0 && g().liste.length < n && !g().fige && el("p", { class: "alerte-ligne" }, icone("info"),
      `Il manque ${pluriel(n - g().liste.length, "gage")} pour remplir une grille : des cases resteront vides, et ne se cocheront jamais.`),
  ];
}

const vueGagesStaff = () => [reglagesBingo(), g().liste.length ? groupesDeGages(x => "#gages-staff/" + x.id) : el("p", { class: "doux" }, "Aucun gage. Touche + pour saisir le premier.")];

export function ecranGagesStaff(argument) {
  if (argument) return { titre: "Gage", retour: ["#gages-staff", "Gages 2027"], liste: "#gages-staff", vue: () => vueGageStaff(argument) };
  return { titre: "Gages 2027", action: g().fige ? null : ["fa-ajouter", "Nouveau gage", () => saisirGage(null)], detailVide: "Choisis un gage pour le modifier ou enregistrer un échec.", vue: vueGagesStaff };
}

export const resumeGagesStaff = () => g().liste.length ? `${pluriel(g().liste.length, "gage")}, ${rates().length} raté${rates().length > 1 ? "s" : ""}` : "Créer les gages, noter les échecs";
