import { app, el, icone, saisie, oublier, envoyer, notifier, estStaff, dateLongue, pluriel, telechargerLourd, tronquer } from "./commun.js";
import { choisirFichier, poids } from "./depot.js";
import { ouvrirVisionneuse } from "./visionneuse.js";

/* #djset : la soirée, une section par partie avec son enregistrement ; #djset/<id> : une partie, ses vidéos et ses morceaux ;
   #djset/modifier et #djset/modifier-<id> : saisir la soirée, puis une partie (staff). Les vidéos et les sons se prennent
   dans la drop box du staff (depot.js). */

/* « 4:05 », « 1:02:30 » : la même écriture à l'écran et dans le champ à modifier. */
function temps(s) {
  const deux = n => String(n).padStart(2, "0");
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  return h ? `${h}:${deux(m)}:${deux(s % 60)}` : `${m}:${deux(s % 60)}`;
}

const nomDe = p => [p.artiste, p.titre].filter(Boolean).join(" - ");
const enTexte = pistes => pistes.map(p => [p.debut !== null && temps(p.debut), nomDe(p), p.lien].filter(Boolean).join(" ")).join("\n");
const sansExtension = f => f.nom.replace(/\.[a-z0-9]{1,5}$/i, "");
const vide = d => !d.parties.length && !d.titre && !d.dj && !d.texte;
const partieDe = id => app.etat.djset.parties.find(p => p.id === id);

/* --- Les lecteurs des enregistrements ---------------------------------------------------------------------------------
   Un par partie, gardé d'un dessin à l'autre : la page se redessine toutes les 30 s, et un lecteur neuf repartirait du
   début. Le remettre en place dans le même dessin ne coupe pas le son ; quitter le DJ set le met en pause. */

const lecteurs = new Map();
function lecteurDe(p) {
  if (!lecteurs.has(p.id)) {
    const neuf = el("audio", { controls: true, preload: "metadata", class: "lecteur-ambiance" });
    neuf.ontimeupdate = neuf.onseeked = suivreMorceau;
    neuf.onplay = () => { for (const autre of lecteurs.values()) if (autre !== neuf) autre.pause(); };   // un seul à la fois
    lecteurs.set(p.id, neuf);
  }
  const lecteur = lecteurs.get(p.id);
  lecteur.setAttribute("aria-label", "Enregistrement : " + p.nom);
  if (lecteur.getAttribute("src") !== p.ambiance.adresse) lecteur.src = p.ambiance.adresse;
  return lecteur;
}

function ecouter(p, debut) {
  const lecteur = lecteurDe(p);
  lecteur.currentTime = debut;
  lecteur.play().catch(() => notifier("Lecture impossible : vérifie ton réseau."));
}

/* Le morceau en cours de la partie ouverte : le dernier commencé. */
function suivreMorceau() {
  const lignes = [...document.querySelectorAll(".ligne-piste[data-debut]")];
  const instant = document.querySelector(".lecteur-colle audio")?.currentTime || 0;
  const ici = instant > 0 && lignes.filter(l => Number(l.dataset.debut) <= instant)
    .reduce((a, b) => a && Number(a.dataset.debut) > Number(b.dataset.debut) ? a : b, null);
  for (const l of lignes) l === ici ? l.setAttribute("aria-current", "true") : l.removeAttribute("aria-current");
}

/* --- La soirée --------------------------------------------------------------------------------------------------------- */

const contenuDe = p => [p.pistes.length && pluriel(p.pistes.length, "titre"), p.videos.length && pluriel(p.videos.length, "vidéo")].filter(Boolean).join(" · ");

function sectionPartie(p) {
  return el("section", { class: "carte" },
    el("h3", {}, p.nom),
    p.ambiance && lecteurDe(p),
    contenuDe(p) || p.ambiance ? el("a", { class: "btn large separe", href: "#djset/" + p.id }, contenuDe(p) || "Ouvrir", icone("chevron-droite"))
      : el("p", { class: "doux petit" }, "Bientôt."));
}

function vueDjset() {
  const d = app.etat.djset;
  if (vide(d)) return [
    el("p", { class: "doux note" }, "Le DJ set arrive bientôt."),
    estStaff() && el("div", { class: "actions" }, el("a", { class: "btn principal large", href: "#djset/modifier" }, "Remplir le DJ set")),
  ];
  return [
    (d.titre || d.dj || d.date || d.texte) && el("section", { class: "carte" },
      el("h3", {}, d.titre || "DJ set"),
      (d.dj || d.date) && el("p", { class: "doux" }, [d.dj && `par ${d.dj}`, d.date && dateLongue(d.date)].filter(Boolean).join(" · ")),
      d.texte && el("p", { class: "texte-libre" }, d.texte)),
    d.parties.map(sectionPartie),
  ];
}

/* --- Une partie -------------------------------------------------------------------------------------------------------- */

function lignePiste(partie, p, i) {
  const aEcouter = p.debut !== null && partie.ambiance;
  return el("div", { class: "ligne ligne-piste", "data-debut": aEcouter ? String(p.debut) : null },
    el("span", { class: "rang-piste" }, i + 1),
    el("span", { class: "ligne-texte" }, p.lien ? el("a", { href: p.lien, target: "_blank", rel: "noopener" }, p.titre) : p.titre,
      p.artiste && el("span", { class: "doux petit" }, p.artiste)),
    aEcouter ? el("button", { class: "btn petit-bouton", type: "button", "aria-label": `Écouter ${nomDe(p)} à ${temps(p.debut)}`, onclick: () => ecouter(partie, p.debut) }, temps(p.debut))
      : p.debut !== null && el("span", { class: "ligne-valeur" }, temps(p.debut)));
}

/* En plein écran dans la visionneuse, hors de la page : un redessin n'y touche pas. Elle enregistre aussi le fichier. */
function listeVideos(videos) {
  const aVoir = videos.map(f => ({ ...f, video: true }));
  return el("div", { class: "liste-groupee" }, videos.map((f, i) => el("button", { class: "ligne ligne-fichier", type: "button", onclick: () => ouvrirVisionneuse(aVoir, i) },
    el("span", { class: "icone-fichier" }, f.apercu ? el("img", { src: f.apercu, alt: "", loading: "lazy" }) : icone("fa-photos")),
    el("span", { class: "ligne-texte" }, sansExtension(f), el("span", { class: "doux petit" }, poids(f.octets))), icone("chevron-droite"))));
}

function vuePartie(p) {
  requestAnimationFrame(suivreMorceau);
  return [
    p.videos.length > 0 && [el("h2", {}, "Vidéos"), listeVideos(p.videos)],
    p.pistes.length > 0 && [el("h2", {}, "Tracklist"),
      p.ambiance && p.pistes.some(x => x.debut !== null) && el("p", { class: "doux petit note" }, "Touche une heure pour écouter ce moment de la soirée."),
      el("div", { class: "liste-groupee" }, p.pistes.map((x, i) => lignePiste(p, x, i)))],
    !contenuDe(p) && el("p", { class: "doux note" }, "Pas encore de tracklist ni de vidéo."),
    p.ambiance && el("p", { class: "centre" }, el("button", { class: "discret", type: "button",
      onclick: () => telechargerLourd(p.ambiance.adresse + "&telecharger=1") }, `Télécharger l'enregistrement (${poids(p.ambiance.octets)})`)),
    p.ambiance && el("div", { class: "lecteur-colle" }, lecteurDe(p)),
  ].flat(Infinity);
}

/* --- Saisir (staff) ---------------------------------------------------------------------------------------------------- */

/* Un formulaire : { nom envoyé: champ }. Une fois enregistré, ses brouillons s'oublient et on revient à `retour`. */
function formulaire(cle, route, corps, champs, contenu, retour) {
  const bouton = el("button", { class: "btn principal large", type: "submit" }, "Enregistrer");
  return el("form", {
    onsubmit: async ev => {
      ev.preventDefault();
      bouton.disabled = true;
      if (await envoyer(route, { ...corps, ...Object.fromEntries(Object.entries(champs).map(([nom, c]) => [nom, c.value])) })) {
        oublier(cle);
        notifier("Enregistré.", true);
        location.replace(retour);
      }
      bouton.disabled = false;
    },
  }, contenu, el("div", { class: "actions" }, bouton));
}

async function ajouterPartie() {
  if (await envoyer("djset/partie/ajouter")) location.hash = "#djset/modifier-" + app.etat.djset.parties.at(-1).id;
}

function vueModifier() {
  const d = app.etat.djset;
  const champ = (cle, props, multiligne) => saisie("djset.soiree." + cle, { valeur: d[cle], ...props }, multiligne);
  const champs = {
    titre: champ("titre", { maxlength: 80, placeholder: "Le DJ set du réveillon" }),
    dj: champ("dj", { maxlength: 80 }),
    date: champ("date", { type: "date" }),
    texte: champ("texte", { maxlength: 2000, rows: 3 }, true),
  };
  return [
    el("h2", {}, "Parties"),
    d.parties.length > 0 && el("div", { class: "liste-groupee" }, d.parties.map(p => el("a", { class: "ligne", href: "#djset/modifier-" + p.id },
      el("span", { class: "ligne-texte" }, p.nom, el("span", { class: "doux petit" }, [p.ambiance ? "son" : "pas de son", contenuDe(p)].filter(Boolean).join(" · "))), icone("chevron-droite")))),
    el("div", { class: "actions" }, el("button", { class: "btn large", type: "button", onclick: ajouterPartie }, icone("fa-ajouter"), "Ajouter une partie")),
    el("h2", {}, "La soirée"),
    formulaire("djset.soiree.", "djset/enregistrer", {}, champs, el("div", { class: "carte" },
      el("label", { class: "champ" }, "Titre", champs.titre),
      el("label", { class: "champ" }, "Qui mixait", champs.dj),
      el("label", { class: "champ" }, "Date", champs.date),
      el("label", { class: "champ" }, "Un mot sur la soirée", champs.texte)), "#djset"),
  ];
}

/* Les fichiers s'enregistrent dès qu'on les choisit, sans attendre le bouton : ils ne sont pas dans le formulaire. */
function fichiers(titre, liste, genre, ajouter, retirer, libelle) {
  return [el("h2", {}, titre),
    liste.length > 0 && el("div", { class: "liste-groupee" }, liste.map(f => el("div", { class: "ligne" },
      el("span", { class: "ligne-texte" }, f.nom, el("span", { class: "doux petit" }, poids(f.octets))),
      el("button", { class: "btn petit-bouton", type: "button", onclick: () => retirer(f) }, "Retirer")))),
    el("div", { class: "actions" }, el("button", { class: "btn large", type: "button",
      onclick: () => choisirFichier({ genres: [genre], choisir: ajouter }) }, icone("fa-ajouter"), libelle))];
}

function vueModifierPartie(p) {
  const cle = `djset.${p.id}.`;
  const champs = {
    titre: saisie(cle + "nom", { valeur: p.nom, maxlength: 80, required: true }),
    tracklist: saisie(cle + "tracklist", { valeur: enTexte(p.pistes), rows: 12, spellcheck: "false", placeholder: "0:00 Artiste - Titre\n4:05 Artiste - Titre https://..." }, true),
  };
  const agir = (route, corps) => envoyer("djset/" + route, { partie: p.id, ...corps });
  return [
    el("p", { class: "doux note" }, "Envoie d'abord le son et les vidéos dans ", el("a", { href: "#coffre" }, "Fichiers du staff"), ". Ceux que tu choisis ici deviennent visibles par tous les ploucs."),
    fichiers("Enregistrement d'ambiance", [p.ambiance].filter(Boolean), "audio",
      f => agir("ambiance", { fichier: f.id }), () => agir("ambiance", { fichier: "" }), p.ambiance ? "Changer le son" : "Choisir le son"),
    fichiers("Vidéos", p.videos, "video", f => agir("video", { fichier: f.id }), f => agir("video", { fichier: f.id, retirer: true }), "Ajouter une vidéo"),
    el("h2", {}, "Nom et tracklist"),
    formulaire(cle, "djset/partie/modifier", { partie: p.id }, champs, el("div", { class: "carte" },
      el("label", { class: "champ" }, "Nom de la partie", champs.titre),
      el("label", { class: "champ" }, "Morceaux", champs.tracklist),
      el("p", { class: "doux petit" }, "Un morceau par ligne : l'heure depuis le début du son de cette partie, l'artiste, un tiret, le titre, et un lien pour l'écouter. Seul le titre est obligatoire. Une liste déjà numérotée se colle telle quelle.")), "#djset/modifier"),
    el("div", { class: "actions" }, el("button", { class: "btn danger large", type: "button", onclick: async () => {
      if (confirm(`Supprimer « ${p.nom} » et sa tracklist ? Le son et les vidéos restent dans Fichiers du staff.`) && await agir("partie/supprimer")) location.replace("#djset/modifier");
    } }, "Supprimer cette partie")),
  ].flat(Infinity);
}

/* --- Les écrans, et le reste de l'appli -------------------------------------------------------------------------------- */

export function ecranDjset(argument) {
  if (estStaff() && argument === "modifier") return { titre: "Modifier le DJ set", retour: ["#djset", "DJ set"], vue: vueModifier };
  const aModifier = estStaff() && argument.startsWith("modifier-") && partieDe(argument.slice(9));
  if (aModifier) return { titre: aModifier.nom, retour: ["#djset/modifier", "Modifier le DJ set"], vue: () => vueModifierPartie(aModifier) };
  const partie = partieDe(argument);
  if (partie) return { titre: partie.nom, retour: ["#djset", "DJ set"], vue: () => vuePartie(partie) };
  return { titre: "DJ set", outil: estStaff() ? ["fa-ecrire", "Modifier le DJ set", () => { location.hash = "#djset/modifier"; }] : null, vue: vueDjset };
}

/* Dans le menu : pour tout le monde dès qu'il y a quelque chose à voir, avant pour le staff seulement. */
export const montrerDjset = () => estStaff() || !vide(app.etat.djset);

export function resumeDjset() {
  const d = app.etat.djset;
  if (vide(d)) return "À remplir";
  return [d.dj && tronquer(d.dj, 24), d.parties.length && pluriel(d.parties.length, "partie")].filter(Boolean).join(" · ") || "La soirée en musique";
}
