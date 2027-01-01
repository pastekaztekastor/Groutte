import { app, el, icone, saisie, oublier, envoyer, notifier, estStaff, dateLongue, pluriel, telechargerLourd, tronquer } from "./commun.js";
import { widget, chiffre, sous, widgets } from "./tableau.js";
import { choisirFichier, poids } from "./depot.js";
import { ouvrirVisionneuse } from "./visionneuse.js";

/* #djset : la soirée, l'enregistrement d'ambiance et les blocs ; #djset/tracklist : les morceaux ; #djset/videos ;
   #djset/modifier : tout saisir (staff). Les vidéos et les sons se prennent dans la drop box du staff (depot.js). */

/* « 4:05 », « 1:02:30 » : la même écriture à l'écran et dans le champ à modifier. */
function temps(s) {
  const deux = n => String(n).padStart(2, "0");
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  return h ? `${h}:${deux(m)}:${deux(s % 60)}` : `${m}:${deux(s % 60)}`;
}

const nomDe = p => [p.artiste, p.titre].filter(Boolean).join(" - ");
const enTexte = pistes => pistes.map(p => [p.debut !== null && temps(p.debut), nomDe(p), p.lien].filter(Boolean).join(" ")).join("\n");
const sansExtension = f => f.nom.replace(/\.[a-z0-9]{1,5}$/i, "");
const vide = d => !d.pistes.length && !d.ambiance && !d.videos.length && !d.titre && !d.dj && !d.texte;

/* --- Le lecteur de l'enregistrement -----------------------------------------------------------------------------------
   Un seul, gardé d'un dessin à l'autre : la page se redessine toutes les 30 s, et un lecteur neuf repartirait du début.
   Le remettre en place dans le même dessin ne coupe pas le son ; quitter le DJ set le met en pause. */

const lecteur = el("audio", { controls: true, preload: "metadata", class: "lecteur-ambiance", "aria-label": "Enregistrement de la soirée" });
lecteur.addEventListener("timeupdate", suivreMorceau);
lecteur.addEventListener("seeked", suivreMorceau);

function lecteurAmbiance(f) {
  if (lecteur.getAttribute("src") !== f.adresse) lecteur.src = f.adresse;
  return lecteur;
}

function ecouter(debut) {
  lecteur.currentTime = debut;
  lecteur.play().catch(() => notifier("Lecture impossible : vérifie ton réseau."));
}

/* Le morceau en cours : le dernier commencé. */
function suivreMorceau() {
  const lignes = [...document.querySelectorAll(".ligne-piste[data-debut]")];
  const ici = lecteur.currentTime > 0 && lignes.filter(l => Number(l.dataset.debut) <= lecteur.currentTime)
    .reduce((a, b) => a && Number(a.dataset.debut) > Number(b.dataset.debut) ? a : b, null);
  for (const l of lignes) l === ici ? l.setAttribute("aria-current", "true") : l.removeAttribute("aria-current");
}

/* --- La soirée --------------------------------------------------------------------------------------------------------- */

function vueDjset() {
  const d = app.etat.djset;
  if (vide(d)) return [
    el("p", { class: "doux note" }, "Le DJ set arrive bientôt."),
    estStaff() && el("div", { class: "actions" }, el("a", { class: "btn principal large", href: "#djset/modifier" }, "Remplir le DJ set")),
  ];
  return [
    el("section", { class: "carte" },
      el("h3", {}, d.titre || "DJ set"),
      (d.dj || d.date) && el("p", { class: "doux" }, [d.dj && `par ${d.dj}`, d.date && dateLongue(d.date)].filter(Boolean).join(" · ")),
      d.texte && el("p", { class: "texte-libre" }, d.texte)),
    d.ambiance && el("section", { class: "carte" }, el("h3", {}, "La soirée comme si tu y étais"), lecteurAmbiance(d.ambiance), lienTelecharger(d.ambiance)),
    widgets(
      d.pistes.length > 0 && widget("#djset/tracklist", "fa-musique", "Tracklist", [
        chiffre(d.pistes.length, d.pistes.length > 1 ? "morceaux" : "morceau"),
        sous(d.pistes.slice(0, 2).map(nomDe).join(", ") + (d.pistes.length > 2 ? "..." : ""))]),
      d.videos.length > 0 && widget("#djset/videos", "fa-photos", "Vidéos", [
        chiffre(d.videos.length, d.videos.length > 1 ? "vidéos" : "vidéo"), sous("De la soirée")])),
  ];
}

const lienTelecharger = f => el("button", { class: "discret", type: "button", onclick: () => telechargerLourd(f.adresse + "&telecharger=1") }, `Télécharger (${poids(f.octets)})`);

/* --- La tracklist ------------------------------------------------------------------------------------------------------ */

function lignePiste(p, i) {
  const aEcouter = p.debut !== null && app.etat.djset.ambiance;
  return el("div", { class: "ligne ligne-piste", "data-debut": aEcouter ? String(p.debut) : null },
    el("span", { class: "rang-piste" }, i + 1),
    el("span", { class: "ligne-texte" }, p.lien ? el("a", { href: p.lien, target: "_blank", rel: "noopener" }, p.titre) : p.titre,
      p.artiste && el("span", { class: "doux petit" }, p.artiste)),
    aEcouter ? el("button", { class: "btn petit-bouton", type: "button", "aria-label": `Écouter ${nomDe(p)} à ${temps(p.debut)}`, onclick: () => ecouter(p.debut) }, temps(p.debut))
      : p.debut !== null && el("span", { class: "ligne-valeur" }, temps(p.debut)));
}

function vueTracklist() {
  const { pistes, ambiance } = app.etat.djset;
  if (!pistes.length) return el("p", { class: "doux note" }, "Pas encore de tracklist.");
  requestAnimationFrame(suivreMorceau);
  return [
    ambiance && pistes.some(p => p.debut !== null) && el("p", { class: "doux petit note" }, "Touche une heure pour écouter ce moment de la soirée."),
    el("div", { class: "liste-groupee" }, pistes.map(lignePiste)),
    ambiance && el("div", { class: "lecteur-colle" }, lecteurAmbiance(ambiance)),
  ];
}

/* --- Les vidéos -------------------------------------------------------------------------------------------------------- */

/* En plein écran dans la visionneuse, hors de la page : un redessin n'y touche pas. Elle enregistre aussi le fichier. */
function vueVideos() {
  const videos = app.etat.djset.videos;
  const aVoir = videos.map(f => ({ ...f, video: true }));
  return videos.length ? el("div", { class: "liste-groupee" }, videos.map((f, i) => el("button", { class: "ligne ligne-fichier", type: "button", onclick: () => ouvrirVisionneuse(aVoir, i) },
    el("span", { class: "icone-fichier" }, f.apercu ? el("img", { src: f.apercu, alt: "", loading: "lazy" }) : icone("fa-photos")),
    el("span", { class: "ligne-texte" }, sansExtension(f), el("span", { class: "doux petit" }, poids(f.octets))), icone("chevron-droite"))))
    : el("p", { class: "doux note" }, "Pas encore de vidéo.");
}

/* --- Tout saisir (staff) ----------------------------------------------------------------------------------------------- */

/* Les fichiers s'enregistrent dès qu'on les choisit, sans attendre le bouton : ils ne sont pas dans le formulaire. */
function fichiers(titre, liste, genre, ajouter, retirer, libelle) {
  return [el("h2", {}, titre),
    liste.length > 0 && el("div", { class: "liste-groupee" }, liste.map(f => el("div", { class: "ligne" },
      el("span", { class: "ligne-texte" }, f.nom, el("span", { class: "doux petit" }, poids(f.octets))),
      el("button", { class: "btn petit-bouton", type: "button", onclick: () => retirer(f) }, "Retirer")))),
    el("div", { class: "actions" }, el("button", { class: "btn large", type: "button",
      onclick: () => choisirFichier({ genres: [genre], choisir: ajouter }) }, icone("fa-ajouter"), libelle))];
}

const vueModifier = () => [
  el("p", { class: "doux note" }, "Envoie d'abord le son et les vidéos dans ", el("a", { href: "#coffre" }, "Fichiers du staff"), ". Ceux que tu choisis ici deviennent visibles par tous les ploucs."),
  fichiers("Enregistrement d'ambiance", [app.etat.djset.ambiance].filter(Boolean), "audio",
    f => envoyer("djset/ambiance", { fichier: f.id }), () => envoyer("djset/ambiance", { fichier: "" }), app.etat.djset.ambiance ? "Changer le son" : "Choisir le son"),
  fichiers("Vidéos", app.etat.djset.videos, "video",
    f => envoyer("djset/video", { fichier: f.id }), f => envoyer("djset/video", { fichier: f.id, retirer: true }), "Ajouter une vidéo"),
  formulaire(),
];

function formulaire() {
  const d = app.etat.djset;
  const champ = (cle, props, multiligne) => saisie("djset." + cle, { valeur: d[cle], ...props }, multiligne);
  const champs = {
    titre: champ("titre", { maxlength: 80, placeholder: "Le DJ set du réveillon" }),
    dj: champ("dj", { maxlength: 80 }),
    date: champ("date", { type: "date" }),
    texte: champ("texte", { maxlength: 2000, rows: 3 }, true),
    tracklist: champ("tracklist", { valeur: enTexte(d.pistes), rows: 12, spellcheck: "false", placeholder: "0:00 Artiste - Titre\n4:05 Artiste - Titre https://..." }, true),
  };
  const bouton = el("button", { class: "btn principal large", type: "submit" }, "Enregistrer");
  return el("form", {
    onsubmit: async ev => {
      ev.preventDefault();
      bouton.disabled = true;
      if (await envoyer("djset/enregistrer", Object.fromEntries(Object.entries(champs).map(([cle, c]) => [cle, c.value])))) {
        oublier("djset.");
        notifier("DJ set enregistré.", true);
        location.replace("#djset");
      }
      bouton.disabled = false;
    },
  },
  el("h2", {}, "La soirée"),
  el("div", { class: "carte" },
    el("label", { class: "champ" }, "Titre", champs.titre),
    el("label", { class: "champ" }, "Qui mixait", champs.dj),
    el("label", { class: "champ" }, "Date", champs.date),
    el("label", { class: "champ" }, "Un mot sur la soirée", champs.texte)),
  el("h2", {}, "Tracklist"),
  el("div", { class: "carte" },
    el("p", { class: "doux petit" }, "Un morceau par ligne : l'heure dans l'enregistrement, l'artiste, un tiret, le titre, et un lien pour l'écouter. Seul le titre est obligatoire. Une liste déjà numérotée se colle telle quelle."),
    el("label", { class: "champ" }, "Morceaux", champs.tracklist)),
  el("div", { class: "actions" }, bouton));
}

/* --- Les écrans, et le reste de l'appli -------------------------------------------------------------------------------- */

export function ecranDjset(argument) {
  const retour = ["#djset", "DJ set"];
  if (argument === "tracklist") return { titre: "Tracklist", retour, vue: vueTracklist };
  if (argument === "videos") return { titre: "Vidéos du DJ set", retour, vue: vueVideos };
  if (argument === "modifier" && estStaff()) return { titre: "Modifier le DJ set", retour: ["#djset", "Annuler"], vue: vueModifier };
  return { titre: "DJ set", outil: estStaff() ? ["fa-ecrire", "Modifier le DJ set", () => { location.hash = "#djset/modifier"; }] : null, vue: vueDjset };
}

/* Dans le menu : pour tout le monde dès qu'il y a quelque chose à voir, avant pour le staff seulement. */
export const montrerDjset = () => estStaff() || !vide(app.etat.djset);

export function resumeDjset() {
  const d = app.etat.djset;
  if (vide(d)) return "À remplir";
  return [d.dj && tronquer(d.dj, 24), d.pistes.length && pluriel(d.pistes.length, "titre"), d.videos.length && pluriel(d.videos.length, "vidéo")].filter(Boolean).join(" · ") || "La soirée en musique";
}
