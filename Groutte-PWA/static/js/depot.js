import { app, el, icone, saisie, oublier, estStaff, envoyer, lire, charger, joindre, entetes, suivreLieu, reduireImage, telechargerFichier,
  telechargerLourd, afficher, notifier, ouvrirModale, ouvrirFeuille, fermerModale, pluriel, sansAccent, avatar } from "./commun.js";
import { ouvrirVisionneuse, fermerVisionneuse } from "./visionneuse.js";
import { widget, widgets, chiffre, sous } from "./tableau.js";
import { aLaSalle, sansInternet } from "./lieu.js";

/* Les dropbox (serveur/depot.py) :
   - #photos : celle de tout le monde. Le tableau de bord, puis #photos/tout, #photos/miennes et #photos/telecharger ;
   - #coffre : les fichiers du staff, #coffre/<dossier> pour un dossier.
   Un fichier part par morceaux. Le téléphone qui s'endort, le réseau qui tombe ou la page fermée ne font rien perdre : on
   reprend là où le serveur en est. choisirFichier() sert aux autres pages (le DJ set, les matchs). */

export const poids = o => o < 1e6 ? `${Math.max(1, Math.round(o / 1e3))} ko` : o < 1e9 ? `${Math.round(o / 1e6)} Mo`
  : `${(o / 1e9).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Go`;
const LOURD = 50e6;          // octets : au-delà, l'enregistrement ne passe plus par la mémoire de la page
const PAR_PAGE = 60;         // vignettes montrées d'un coup

/* --- Les listes, lues à part (GET /api/depot) et relues quand leur version change ------------------------------ */

const listes = { tous: null, staff: null };   // { version, dossiers, fichiers, interrompus }
const lectures = {};                           // espace -> lecture en route
const lues = {};                               // espace -> la version qu'annonçait l'état à la dernière lecture
let echec = "";

function chargerListe(espace) {
  lues[espace] = app.etat.depot.version;
  lectures[espace] ??= lire("depot", { espace }).then(l => { listes[espace] = l; echec = ""; }, e => { echec = e.message; })
    .finally(() => { delete lectures[espace]; });
  return lectures[espace];
}

/* La liste à montrer, ou null si elle n'est pas encore là. Dessiner la page lance sa lecture quand elle a vieilli. */
function liste(espace) {
  const l = listes[espace];
  if (!lectures[espace] && !echec && (!l || lues[espace] !== app.etat.depot.version)) chargerListe(espace).then(afficher);
  return l;
}

/* Relu avec l'état général (rubriques.js) : une lecture ratée se retente. */
export async function rafraichirDepot() { echec = ""; }

const patience = () => echec
  ? [el("p", { class: "doux" }, "Impossible de lire la liste : " + echec + "."), el("button", { class: "btn large", type: "button", onclick: () => { echec = ""; afficher(); } }, "Réessayer")]
  : el("p", { class: "doux" }, "Chargement...");

/* Les plus récents d'abord, d'après la date du fichier : celle de la prise de vue, sur la plupart des téléphones. */
const recents = fichiers => [...fichiers].sort((a, b) => b.date - a.date || b.quand.localeCompare(a.quand));
const photosEtVideos = fichiers => {
  const videos = fichiers.filter(f => f.genre === "video").length, photos = fichiers.length - videos;
  return [photos && pluriel(photos, "photo"), videos && pluriel(videos, "vidéo")].filter(Boolean).join(" et ") || "Rien pour l'instant";
};

/* --- Envoyer ----------------------------------------------------------------------------------------------------- */

const file = [];        // [{ fichier, espace, dossier, etat: "attente" | "envoi" | "fini" | "deja" | "erreur", recu, message }]
let actif = false;      // la file avance
let coupure = false;    // pas de réseau : on réessaie tout seul
let reveiller = null;   // écourte l'attente avant de réessayer
let ecran = null;       // l'écran reste allumé pendant l'envoi : un téléphone en veille coupe tout

const pause = ms => new Promise(ok => { const m = setTimeout(ok, ms); reveiller = () => { clearTimeout(m); ok(); }; });
window.addEventListener("online", () => reveiller?.());
window.addEventListener("beforeunload", ev => { if (actif) ev.preventDefault(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) { reveiller?.(); if (actif) garderAllume(); } });
async function garderAllume() { try { ecran = await navigator.wakeLock?.request("screen"); } catch (e) { /* pas ici : la page le dit */ } }

/* Un POST au corps brut. Une erreur sans `definitif` se retente : le réseau, ou le serveur qui redémarre. */
async function poster(route, parametres, corps) {
  const r = await joindre(`api/depot/${route}?` + new URLSearchParams({ ...parametres, nom: app.moi }), { method: "POST", body: corps, headers: entetes() }, 180000);
  suivreLieu(r);
  const reponse = await r.json().catch(() => ({}));
  if (r.ok) return reponse;
  throw Object.assign(new Error(reponse.erreur || "le serveur ne répond pas bien"), { definitif: r.status < 500 && ![408, 409, 429].includes(r.status), plein: r.status === 507 });
}

async function insister(action) {
  for (let essai = 0; ; essai++) {
    try {
      const reponse = await action();
      if (coupure) { coupure = false; avancer(); }
      return reponse;
    } catch (e) {
      if (e.definitif || e.plein) throw e;
      coupure = true;
      avancer();
      await pause(Math.min(30000, 2000 * 2 ** essai));
    }
  }
}

async function envoyerUn(e) {
  const f = e.fichier;
  let r = await insister(() => poster("ouvrir", { espace: e.espace, dossier: e.dossier, nom_fichier: f.name, octets: f.size, date: f.lastModified || 0 }));
  const { envoi, deja } = r;
  while (!r.fini) {
    e.recu = r.recu;
    avancer();
    const morceau = f.slice(e.recu, e.recu + app.etat.depot.morceau);
    // Lu avant de partir : un fichier déplacé ou modifié depuis son choix se voit ici, et pas comme une panne de réseau.
    const octets = await morceau.arrayBuffer().catch(() => { throw new Error("ce fichier n'est plus lisible, choisis-le de nouveau"); });
    r = await insister(() => poster("morceau", { envoi, position: e.recu }, octets));
  }
  e.recu = f.size;
  e.etat = deja ? "deja" : "fini";
  ajouter(r.fini);
  if (!r.fini.apercu) {
    const image = await apercuDe(f, r.fini.genre);
    if (image) await poster("apercu", { id: r.fini.id }, image).then(a => ajouter(a.fini), () => { /* sans aperçu : une icône */ });
  }
}

/* Le fichier arrivé rejoint la liste tout de suite, sans tout relire. */
function ajouter(f) {
  const l = listes[f.espace];
  if (l) l.fichiers = [...l.fichiers.filter(x => x.id !== f.id), f];
}

async function avancerFile() {
  if (actif) return;
  actif = true;
  garderAllume();
  for (let e; (e = file.find(x => x.etat === "attente"));) {
    e.etat = "envoi";
    avancer();
    try { await envoyerUn(e); } catch (erreur) {
      Object.assign(e, { etat: "erreur", message: erreur.message });
      if (erreur.plein) file.filter(x => x.etat === "attente").forEach(x => Object.assign(x, { etat: "erreur", message: erreur.message }));
    }
    avancer(true);
  }
  actif = false;
  ecran?.release().catch(() => {});
  const arrives = file.filter(e => e.etat === "fini").length, rates = file.filter(e => e.etat === "erreur").length;
  for (let i = file.length - 1; i >= 0; i--) if (file[i].etat !== "erreur") file.splice(i, 1);
  if (!rates) notifier(arrives ? `${pluriel(arrives, "fichier")} bien arrivé${arrives > 1 ? "s" : ""}.` : "Ces fichiers étaient déjà envoyés.", true);
  charger(true);
  afficher();
}

const PHOTO_OU_VIDEO = /\.(jpe?g|png|webp|gif|hei[cf]|avif|mp4|m4v|mov|webm|mkv|avi|3gp|mts|ts)$/i;
const MAL_LUES = /\.(mkv|avi|mts|ts)$/i;   // des vidéos que les téléphones ne lisent pas

function ajouterALaFile(fichiers, espace, dossier = "") {
  const bons = [...fichiers].filter(f => espace === "staff" || PHOTO_OU_VIDEO.test(f.name));
  if (bons.length < fichiers.length) notifier("Ici, seulement des photos et des vidéos.");
  const nouveaux = bons.filter(f => !file.some(e => e.espace === espace && e.etat !== "erreur" && e.fichier.name === f.name && e.fichier.size === f.size && e.fichier.lastModified === f.lastModified));
  for (let i = file.length - 1; i >= 0; i--) if (file[i].etat === "erreur") file.splice(i, 1);
  file.push(...nouveaux.map(f => ({ fichier: f, espace, dossier, etat: "attente", recu: 0, message: "" })));
  if (nouveaux.length) avancerFile();
  afficher();
}

/* La progression se dessine seule, dans sa carte : redessiner toute la page à chaque morceau la ferait clignoter. */
function avancer(tout = false) {
  const carte = document.querySelector(".envoi-depot");
  if (tout && !document.activeElement?.matches("input[type=text], textarea")) afficher();
  else if (carte) carte.replaceWith(carteEnvoi());
}

function carteEnvoi() {
  if (!file.length) return null;
  const total = file.reduce((s, e) => s + e.fichier.size, 0);
  const fait = file.reduce((s, e) => s + (e.etat === "erreur" ? e.fichier.size : e.recu), 0);
  const rates = file.filter(e => e.etat === "erreur");
  const courant = file.find(e => e.etat === "envoi");
  const rang = file.filter(e => !["attente", "envoi"].includes(e.etat)).length + 1;
  const recommencer = () => { rates.forEach(e => Object.assign(e, { etat: "attente", message: "" })); avancerFile(); };
  return el("section", { class: "carte bandeau envoi-depot", role: "status" },
    courant && [
      el("p", {}, coupure ? "Pas de réseau : l'envoi reprendra tout seul." : `Envoi ${file.length > 1 ? `${Math.min(rang, file.length)} sur ${file.length}` : "en cours"} : ${courant.fichier.name}`),
      el("div", { class: "barre-progres" }, el("span", { style: `width: ${Math.floor(fait / total * 100)}%` })),
      el("p", { class: "doux petit" }, `${poids(fait)} sur ${poids(total)}. Garde l'appli ouverte. Si ça coupe, choisis de nouveau les mêmes fichiers : rien ne repart de zéro.`)],
    rates.length > 0 && [
      el("p", {}, `${pluriel(rates.length, "fichier")} pas envoyé${rates.length > 1 ? "s" : ""}`),
      rates.slice(0, 5).map(e => el("p", { class: "petit" }, `${e.fichier.name} : ${e.message}`)),
      !actif && el("div", { class: "rangee" }, el("button", { class: "btn petit-bouton", type: "button", onclick: recommencer }, "Réessayer"),
        el("button", { class: "btn petit-bouton", type: "button", onclick: () => { file.length = 0; afficher(); } }, "Laisser tomber"))]);
}

/* Les envois coupés avant la fin, sur cet appareil ou un autre : le navigateur ne garde pas le fichier, il faut le rechoisir. */
function interrompus(l, espace) {
  const restes = (l?.interrompus || []).filter(i => !file.some(e => e.espace === espace && e.fichier.name === i.nom && e.fichier.size === i.octets));
  return restes.length > 0 && el("section", { class: "carte" }, el("h3", {}, "Pas fini d'envoyer"),
    restes.map(i => el("p", { class: "petit" }, `${i.nom} : ${Math.floor(i.recu / i.octets * 100)} % sur ${poids(i.octets)}`)),
    el("p", { class: "doux petit" }, "Choisis de nouveau le même fichier : il reprend où il en était."));
}

function boutonEnvoi(libelle, espace, dossier, accept) {
  const entree = el("input", { type: "file", multiple: true, accept, class: "cache" });
  entree.onchange = () => { ajouterALaFile(entree.files, espace, dossier); entree.value = ""; };
  return el("label", { class: "btn principal large" }, icone("fa-ajouter"), libelle, entree);
}

/* Ordinateur : des fichiers glissés n'importe où sur la page. */
function deposable(contenu, espace, dossier) {
  const zone = el("div", { class: "zone-depot" }, contenu);
  const avecFichier = ev => ev.dataTransfer?.types.includes("Files");
  zone.addEventListener("dragover", ev => { if (avecFichier(ev)) { ev.preventDefault(); zone.classList.add("survolee"); } });
  zone.addEventListener("dragleave", ev => { if (!zone.contains(ev.relatedTarget)) zone.classList.remove("survolee"); });
  zone.addEventListener("drop", ev => { if (avecFichier(ev)) { ev.preventDefault(); zone.classList.remove("survolee"); ajouterALaFile(ev.dataTransfer.files, espace, dossier); } });
  return zone;
}

/* --- Les aperçus, faits par l'appareil qui envoie --------------------------------------------------------------- */

async function apercuDe(fichier, genre) {
  try {
    if (genre === "video") return await imageDeVideo(fichier);
    if (genre !== "image") return null;
    const petite = await reduireImage(fichier, 800, .78);
    return petite.size <= 1e6 && /jpeg|png|webp/.test(petite.type) ? petite : null;
  } catch (e) { return null; }
}

/* Une image prise au début de la vidéo ; null si ce navigateur ne sait pas la lire. */
function imageDeVideo(fichier) {
  const adresse = URL.createObjectURL(fichier);
  const video = el("video", { muted: true, playsinline: true, preload: "auto" });
  video.muted = true;
  return new Promise(ok => {
    setTimeout(() => ok(null), 10000);
    video.onerror = () => ok(null);
    video.onloadeddata = () => { video.currentTime = Math.min(1, (video.duration || 0) / 2); };
    video.onseeked = () => {
      const echelle = Math.min(1, 800 / Math.max(video.videoWidth, video.videoHeight));
      const toile = el("canvas", { width: Math.round(video.videoWidth * echelle), height: Math.round(video.videoHeight * echelle) });
      toile.getContext("2d").drawImage(video, 0, 0, toile.width, toile.height);
      toile.toBlob(ok, "image/jpeg", .78);
    };
    video.src = adresse;
  }).finally(() => { video.removeAttribute("src"); video.load(); URL.revokeObjectURL(adresse); });
}

/* --- Regarder ------------------------------------------------------------------------------------------------------- */

function effacer(f, apres = () => {}) {
  ouvrirModale("Effacer ce fichier ?", [
    el("p", {}, `« ${f.nom} »${f.par === app.moi ? "" : `, envoyé par ${f.par}`}, disparaît pour tout le monde.`),
    el("p", { class: "doux petit" }, "On ne pourra pas le récupérer depuis l'appli."),
  ], "Effacer", async () => {
    if (!await envoyer("depot/effacer", { id: f.id })) return false;
    listes[f.espace].fichiers = listes[f.espace].fichiers.filter(x => x.id !== f.id);
    apres();
    afficher();
    notifier("Fichier effacé.", true);
    return true;
  });
}

function regarder(fichiers, depart) {
  ouvrirVisionneuse(fichiers.map(f => ({
    id: f.id, nom: f.nom, adresse: f.adresse, apercu: f.apercu, octets: f.octets, video: f.genre === "video", legende: f.par,
    outils: f.espace === "tous" && (f.par === app.moi || estStaff()) ? [["poubelle", "Effacer", () => { fermerVisionneuse(); effacer(f); }]] : [],
  })), depart);
}

function grille(fichiers) {
  return el("div", { class: "grille-photos" }, fichiers.map((f, i) => el("button", {
    type: "button", class: "photo-depot", "aria-label": `${f.genre === "video" ? "Vidéo" : "Photo"} de ${f.par} : ${f.nom}`, onclick: () => regarder(fichiers, i),
  }, f.apercu ? el("img", { src: f.apercu, alt: "", loading: "lazy" }) : el("span", { class: "sans-apercu" }, icone(f.genre === "video" ? "fa-lecture" : "fa-photos"), f.nom),
  f.genre === "video" && f.apercu && el("span", { class: "marque-video" }, icone("fa-lecture")))));
}

/* --- #photos ------------------------------------------------------------------------------------------------------------ */

const vue = { qui: "", montrees: PAR_PAGE };   // #photos/tout : la personne choisie, et jusqu'où on a déroulé
let lots = null;                               // #photos/telecharger : les archives prêtes

const ACCEPTE = "image/*,video/*,.heic,.heif,.mkv,.mov";
const reserveAuSite = () => sansInternet("Les photos et les vidéos restent sur le site : reviens ici avec internet.");

export const resumePhotos = () => {
  const { photos, videos } = app.etat.depot;
  return [photos && pluriel(photos, "photo"), videos && pluriel(videos, "vidéo")].filter(Boolean).join(", ") || "Dépose tes souvenirs";
};

export function ecranPhotos(page) {
  const retour = ["#photos", "Photos et vidéos"];
  if (page === "tout") return { titre: "Toutes les photos", retour, vue: vueTout };
  if (page === "miennes") return { titre: "Ce que j'ai envoyé", retour, vue: vueMiennes };
  if (page === "telecharger") return { titre: "Tout télécharger", retour, vue: vueTelecharger };
  return { titre: "Photos et vidéos", vue: vuePhotos };
}

function vuePhotos() {
  if (aLaSalle()) return reserveAuSite();
  const l = liste("tous"), { autres } = app.etat.depot;
  const miennes = l?.fichiers.filter(f => f.par === app.moi) || [];
  return deposable([
    carteEnvoi(),
    boutonEnvoi("Ajouter mes photos et vidéos", "tous", "", ACCEPTE),
    interrompus(l, "tous"),
    !l ? patience() : [
      el("div", { class: "separe" }, widgets(
        widget("#photos/tout", "fa-photos", "Tout voir", [chiffre(l.fichiers.length), sous(photosEtVideos(l.fichiers))], { large: true }),
        widget("#photos/telecharger", "telecharger", "Télécharger", [chiffre(autres.nombre), sous(autres.nombre ? `des autres, ${poids(autres.octets)}` : "des autres")]),
        widget("#photos/miennes", "fa-fiche", "Les miennes", [chiffre(miennes.length), sous(miennes.length ? poids(miennes.reduce((s, f) => s + f.octets, 0)) : "Rien envoyé")]))),
      l.fichiers.length > 0 && [el("h2", {}, "Les dernières"), grille(recents(l.fichiers).slice(0, 6))]],
  ], "tous", "");
}

function pagination(fichiers) {
  return [grille(fichiers.slice(0, vue.montrees)),
    fichiers.length > vue.montrees && el("button", { class: "btn large separe", type: "button", onclick: () => { vue.montrees += PAR_PAGE; afficher(); } },
      `Voir la suite (${fichiers.length - vue.montrees})`)];
}

function vueTout() {
  if (aLaSalle()) return reserveAuSite();
  const l = liste("tous");
  if (!l) return patience();
  if (!l.fichiers.length) return el("p", { class: "doux" }, "Aucune photo pour l'instant. Ajoute les tiennes, les autres suivront.");
  const gens = [...new Set(l.fichiers.map(f => f.par))].sort((a, b) => a.localeCompare(b));
  if (!gens.includes(vue.qui)) vue.qui = "";
  const puce = (nom, libelle) => el("button", { type: "button", class: "puce" + (vue.qui === nom ? " choisi" : ""), "aria-pressed": String(vue.qui === nom),
    onclick: () => { Object.assign(vue, { qui: nom, montrees: PAR_PAGE }); afficher(); } }, nom && avatar(nom), libelle);
  return [
    gens.length > 1 && el("div", { class: "puces-filtre" }, puce("", "Tout le monde"), gens.map(n => puce(n, n))),
    pagination(recents(vue.qui ? l.fichiers.filter(f => f.par === vue.qui) : l.fichiers))];
}

function vueMiennes() {
  if (aLaSalle()) return reserveAuSite();
  const l = liste("tous");
  if (!l) return patience();
  const miennes = l.fichiers.filter(f => f.par === app.moi);
  return deposable([carteEnvoi(), boutonEnvoi("En ajouter", "tous", "", ACCEPTE), interrompus(l, "tous"),
    miennes.length ? [el("p", { class: "doux petit separe" }, "Pour en effacer une, ouvre-la et touche la poubelle."), pagination(recents(miennes))]
      : el("p", { class: "doux separe" }, "Tu n'as encore rien envoyé.")], "tous", "");
}

async function preparer(ev) {
  ev.target.disabled = true;
  if (await envoyer("depot/lots")) lots = { version: app.etat.depot.version, liste: app.etat.depot_lots };
  afficher();
}

function vueTelecharger() {
  if (aLaSalle()) return reserveAuSite();
  const { autres, version } = app.etat.depot;
  if (!autres.nombre) return el("p", { class: "doux" }, "Les autres n'ont encore rien envoyé.");
  return [
    el("section", { class: "carte" },
      el("p", {}, `Tout ce que les autres ont envoyé, sans les tiennes : ${pluriel(autres.nombre, "fichier")}, ${poids(autres.octets)}.`),
      el("p", { class: "doux petit" }, "Mieux vaut être en wifi, ou sur un ordinateur s'il y a beaucoup de vidéos."),
      !lots && el("button", { class: "btn principal large", type: "button", onclick: preparer }, "Préparer le téléchargement")),
    lots && [
      el("h2", {}, lots.liste.length > 1 ? `En ${lots.liste.length} parties` : "C'est prêt"),
      el("div", { class: "liste-groupee" }, lots.liste.map((l, i) => el("button", { class: "ligne", type: "button", onclick: () => telechargerLourd(l.adresse) },
        el("span", { class: "ligne-texte" }, lots.liste.length > 1 ? `Partie ${i + 1}` : "Tout télécharger", el("span", { class: "doux petit" }, `${pluriel(l.nombre, "fichier")}, ${poids(l.octets)}`)), icone("telecharger")))),
      el("p", { class: "doux petit note" }, "Sur iPhone, l'archive arrive dans l'appli Fichiers : touche-la pour l'ouvrir. Pour mettre une photo dans ta photothèque, ouvre-la ici et touche Enregistrer."),
      lots.version !== version && el("button", { class: "btn large", type: "button", onclick: preparer }, "Il y a du nouveau : refaire la liste")]];
}

/* --- #coffre : les fichiers du staff --------------------------------------------------------------------------------- */

const ICONES_GENRE = { image: "fa-photos", video: "fa-lecture", audio: "fa-musique", autre: "fa-fichier", dossier: "fa-dossier" };
const dossierDe = id => listes.staff?.dossiers.find(d => d.id === id);
const parNom = (a, b) => sansAccent(a.nom).localeCompare(sansAccent(b.nom), "fr", { numeric: true });
const contenuDe = (l, id) => ({ dossiers: l.dossiers.filter(d => d.parent === id).sort(parNom), fichiers: l.fichiers.filter(f => f.dossier === id).sort(parNom) });
const compter = (l, id) => { const c = contenuDe(l, id); const n = c.dossiers.length + c.fichiers.length; return n ? pluriel(n, "élément") : "Vide"; };
/* « DJ set / Vidéos » */
const cheminDe = id => { const d = dossierDe(id); return d ? [cheminDe(d.parent), d.nom].filter(Boolean).join(" / ") : ""; };

export const resumeCoffre = () => { const s = app.etat.depot.staff; return s?.nombre ? `${pluriel(s.nombre, "fichier")}, ${poids(s.octets)}` : "DJ set, matchs, gros fichiers"; };

export function ecranCoffre(id) {
  const d = dossierDe(id);
  if (!id) return { titre: "Fichiers du staff", vue: () => vueCoffre("") };
  const parent = d && dossierDe(d.parent);
  return { titre: d?.nom || "Dossier", retour: parent ? ["#coffre/" + parent.id, parent.nom] : ["#coffre", "Fichiers du staff"], vue: () => vueCoffre(id) };
}

const ligneDossier = (l, d, props) => el(props.href ? "a" : "button", { class: "ligne", type: props.href ? null : "button", ...props },
  el("span", { class: "icone-fichier" }, icone(ICONES_GENRE.dossier)), el("span", { class: "ligne-texte" }, d.nom, el("span", { class: "doux petit" }, compter(l, d.id))), icone("chevron-droite"));
const ligneFichier = (f, onclick) => el("button", { class: "ligne ligne-fichier", type: "button", onclick },
  el("span", { class: "icone-fichier" }, f.apercu ? el("img", { src: f.apercu, alt: "", loading: "lazy" }) : icone(ICONES_GENRE[f.genre])),
  el("span", { class: "ligne-texte" }, f.nom, el("span", { class: "doux petit" }, `${poids(f.octets)}, par ${f.par}`)));

function vueCoffre(id) {
  if (aLaSalle()) return reserveAuSite();
  const l = liste("staff");
  if (!l) return patience();
  if (id && !dossierDe(id)) return el("p", { class: "doux" }, "Ce dossier n'existe plus.");
  const { dossiers, fichiers } = contenuDe(l, id);
  return deposable([
    carteEnvoi(),
    file.some(e => e.espace === "staff" && MAL_LUES.test(e.fichier.name)) && noteFormat(),
    boutonEnvoi("Envoyer des fichiers", "staff", id),
    el("div", { class: "rangee separe" },
      el("button", { class: "btn petit-bouton", type: "button", onclick: () => nommer("Nouveau dossier", "", "Créer", libelle => envoyer("depot/dossier/creer", { libelle, parent: id })) }, "Nouveau dossier"),
      id && el("button", { class: "btn petit-bouton", type: "button", onclick: () => nommer("Renommer le dossier", dossierDe(id).nom, "Renommer", libelle => envoyer("depot/dossier/renommer", { id, libelle })) }, "Renommer"),
      id && !dossiers.length && !fichiers.length && el("button", { class: "btn petit-bouton danger", type: "button", onclick: () => effacerDossier(id) }, "Effacer le dossier")),
    !id && interrompus(l, "staff"),
    dossiers.length || fichiers.length
      ? el("div", { class: "liste-groupee separe" }, dossiers.map(d => ligneDossier(l, d, { href: "#coffre/" + d.id })), fichiers.map(f => ligneFichier(f, () => fiche(f, fichiers))))
      : el("p", { class: "doux separe" }, id ? "Ce dossier est vide." : "Rien pour l'instant. Seul le staff voit ce qui est rangé ici, sauf ce qu'une page publie (le DJ set, un match)."),
  ], "staff", id);
}

const noteFormat = () => el("p", { class: "alerte-ligne" }, icone("info"),
  "Une vidéo .mkv ou .avi ne se lit pas sur iPhone, ni dans tous les navigateurs. Envoie plutôt un .mp4 : dans OBS, menu Fichier, « Convertir les enregistrements ».");

async function relire(ok) {
  if (ok) { await chargerListe("staff"); afficher(); }
  return ok;
}

function nommer(titre, actuel, libelle, action) {
  oublier("depot.nom");
  ouvrirModale(titre, el("label", { class: "champ" }, "Nom", saisie("depot.nom", { type: "text", valeur: actuel, maxlength: 100, required: true })), libelle,
    async () => relire(await action(document.querySelector("#modale-contenu input").value)));
}

async function effacerDossier(id) {
  const d = dossierDe(id);
  if (await relire(await envoyer("depot/dossier/effacer", { id }))) location.hash = d.parent ? "#coffre/" + d.parent : "#coffre";
}

/* Un fichier : le lire, l'enregistrer, le ranger. Le lecteur est dans la fenêtre, que la relecture automatique ne redessine pas. */
function fiche(f, voisins) {
  const visibles = voisins.filter(x => ["image", "video"].includes(x.genre));
  const ligne = (nomIcone, texte, onclick, classe = "") => el("button", { class: "ligne " + classe, type: "button", onclick }, el("span", { class: "icone-fichier" }, icone(nomIcone)), el("span", { class: "ligne-texte" }, texte));
  ouvrirFeuille(f.nom, [
    el("p", { class: "doux petit" }, `${poids(f.octets)}, envoyé par ${f.par}${f.dossier ? `, dans ${cheminDe(f.dossier)}` : ""}`),
    f.genre === "audio" && el("audio", { class: "lecteur-audio", src: f.adresse, controls: true, preload: "metadata" }),
    MAL_LUES.test(f.nom) && noteFormat(),
    el("div", { class: "liste-groupee" },
      visibles.includes(f) && ligne("fa-lecture", "Regarder", () => { fermerModale(); regarder(visibles, visibles.indexOf(f)); }),
      ligne("telecharger", "Enregistrer", () => f.octets > LOURD ? telechargerLourd(f.adresse + "&telecharger=1") : telechargerFichier(f.adresse + "&telecharger=1", f.nom)),
      ligne("crayon", "Renommer", () => nommer("Renommer le fichier", f.nom, "Renommer", libelle => envoyer("depot/renommer", { id: f.id, libelle }))),
      ligne("fa-dossier", "Déplacer", () => deplacer(f)),
      ligne("poubelle", "Effacer", () => effacer(f), "danger")),
  ]);
}

function deplacer(f) {
  const vers = id => async () => { if (await relire(await envoyer("depot/ranger", { ids: [f.id], dossier: id }))) { fermerModale(); notifier("Fichier déplacé.", true); } };
  const choix = [["", "Fichiers du staff"], ...listes.staff.dossiers.map(d => [d.id, cheminDe(d.id)]).sort((a, b) => a[1].localeCompare(b[1]))];
  ouvrirFeuille("Déplacer où ?", el("div", { class: "liste-groupee" }, choix.map(([id, nom]) => el("button", { class: "ligne", type: "button", disabled: id === f.dossier, onclick: vers(id) },
    el("span", { class: "icone-fichier" }, icone("fa-dossier")), el("span", { class: "ligne-texte" }, nom, id === f.dossier && el("span", { class: "doux petit" }, "Il y est déjà"))))));
}

/* --- Pour les autres pages : prendre un fichier du staff ---------------------------------------------------------------
   choisirFichier({ genres: ["video"], choisir: f => ... }) : une feuille avec les dossiers ; elle se ferme, puis `choisir` reçoit
   le fichier ({ id, nom, genre, octets, adresse, apercu... }) et peut ouvrir sa propre fenêtre. */
export async function choisirFichier({ genres = ["video", "audio", "image", "autre"], choisir, titre = "Choisir un fichier" }) {
  ouvrirFeuille(titre, el("p", { class: "doux" }, "Chargement..."));
  await chargerListe("staff");
  const l = listes.staff;
  if (!l || echec) { ouvrirFeuille(titre, el("p", {}, `Impossible de lire les fichiers du staff : ${echec}.`)); return; }
  const montrer = id => {
    const { dossiers, fichiers } = contenuDe(l, id), bons = fichiers.filter(f => genres.includes(f.genre));
    ouvrirFeuille(id ? dossierDe(id).nom : titre, [
      id && el("button", { class: "discret", type: "button", onclick: () => montrer(dossierDe(id).parent) }, "Revenir au dossier d'avant"),
      dossiers.length || bons.length
        ? el("div", { class: "liste-groupee" }, dossiers.map(d => ligneDossier(l, d, { onclick: () => montrer(d.id) })), bons.map(f => ligneFichier(f, () => { fermerModale(); choisir(f); })))
        : el("p", { class: "doux" }, "Rien à choisir ici. Envoie d'abord le fichier dans Fichiers du staff."),
    ]);
  };
  montrer("");
}
