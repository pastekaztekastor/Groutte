import { $, app, el, envoyer, estStaff, afficher, fermerModale, notifier, ouvrirFeuille, ouvrirModale } from "./commun.js";
import { donneesTournoi, ligneMatch } from "./competitions.js";
import { choisirFichier } from "./depot.js";

/* Les matchs castés, à revoir (serveur/rediffusions.py). Les vidéos sont dans la dropbox du staff (depot.js).
   - #tournoi-revoir/<id> : pour tous, les matchs filmés d'un tournoi ; en toucher un ouvre la vidéo au bon moment.
   - #tournoi-videos/<id> : Staff > la vidéo de chaque match, et le moment où il y commence.
   Le lecteur est toujours dans la fenêtre, jamais dans la page : elle se redessine toutes les 30 secondes, et le lecteur
   s'arrêterait. */

const tournoi = id => app.etat.tournois.find(t => t.id === id && t.format === "rondes");
const introuvable = () => el("p", { class: "doux" }, "Ce tournoi n'a pas de matchs à revoir.");
const parRonde = (matchs, ligne) => [...new Set(matchs.map(m => m.ronde))].map(r => [el("h2", {}, `Ronde ${r}`), el("div", { class: "liste-groupee" }, matchs.filter(m => m.ronde === r).map(ligne))]);

export const videoDe = m => app.etat.rediffusions[m.id];
const filmes = id => donneesTournoi(id).matchs.filter(videoDe);

/* --- Le moment de départ : « 1:02:03 » --- */

function ecrireMoment(secondes) {
  const deux = n => String(n).padStart(2, "0");
  const h = Math.floor(secondes / 3600), m = Math.floor(secondes / 60) % 60, s = secondes % 60;
  return h ? `${h}:${deux(m)}:${deux(s)}` : `${m}:${deux(s)}`;
}

/* En secondes ; null si c'est illisible. Vide : le début. */
function lireMoment(texte) {
  if (!texte.trim()) return 0;
  const m = texte.trim().match(/^(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)$/);
  return !m || (m[1] && Number(m[2]) > 59) ? null : Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

/* --- Le lecteur --- */

function lecteur(adresse, debut) {
  const erreur = el("p", { class: "doux petit", hidden: true, role: "alert" }, "Cette vidéo ne se lit pas ici : vérifie le réseau. Sinon, son format n'est pas lu par cet appareil (un .mkv, souvent).");
  const video = el("video", { class: "lecteur-match", controls: true, playsinline: true, preload: "metadata", src: adresse + (debut ? `#t=${debut}` : ""), onerror: () => { erreur.hidden = false; } });
  // Fermer la fenêtre la cache sans la vider : sans ça, le son continuerait.
  const veille = new MutationObserver(() => {
    if (video.isConnected && !$("modale").hidden) return;
    video.pause();
    video.removeAttribute("src");
    video.load();   // arrête aussi le téléchargement
    veille.disconnect();
  });
  veille.observe($("modale"), { attributes: true, attributeFilter: ["hidden"], childList: true, subtree: true });
  return [video, erreur];
}

export function revoir(m) {
  const r = videoDe(m);
  ouvrirFeuille(`${m.a} vs ${m.b}`, lecteur(r.adresse, r.debut));
}

/* --- Pour tous --- */

/* Le bouton vers les matchs filmés, dans la page du tournoi ; rien s'il n'y en a pas. */
export function lienRevoir(t) {
  const n = filmes(t.id).length;
  return n > 0 && el("a", { class: "btn large separe", href: "#tournoi-revoir/" + t.id }, `Revoir les matchs (${n})`);
}

let joueur = "";   // gardé quand la page se redessine

function vueRevoir(id) {
  const tous = tournoi(id) ? filmes(id) : null;
  if (!tous) return introuvable();
  if (!tous.length) return el("p", { class: "doux" }, "Aucun match filmé pour l'instant.");
  const noms = [...new Set(tous.flatMap(m => [m.a, m.b]))].sort((x, y) => x.localeCompare(y));
  const choisi = noms.includes(joueur) ? joueur : "";
  const choix = el("select", {}, el("option", { value: "" }, "Tous"), noms.map(n => el("option", { value: n, selected: n === choisi }, n)));
  choix.onchange = () => { joueur = choix.value; afficher(); };
  return [
    el("p", { class: "doux petit note" }, "Touche un match : la vidéo s'ouvre au moment où il commence."),
    el("div", { class: "liste-groupee" }, el("label", { class: "ligne" }, el("span", { class: "ligne-texte" }, "Les matchs de"), choix)),
    parRonde(tous.filter(m => !choisi || [m.a, m.b].includes(choisi)), m => ligneMatch(m)),
  ];
}

/* --- Staff --- */

let derniere = null;   // la vidéo du dernier match réglé : les suivants sont souvent dans la même

/* Une autre vidéo repart du début : le moment noté valait pour l'ancienne. */
const choisirPour = m => choisirFichier({ genres: ["video"], titre: "Choisir la vidéo",
  choisir: f => ouvrirMoment(m, { fichier: f.id, nom: f.nom, adresse: f.adresse, debut: 0 }) });

function ouvrirMoment(m, r) {
  const [video, erreur] = lecteur(r.adresse, r.debut);
  const moment = el("input", { value: r.debut ? ecrireMoment(r.debut) : "", maxlength: 10, placeholder: "1:02:03", autocomplete: "off" });
  moment.onchange = () => { const s = lireMoment(moment.value); if (s !== null) video.currentTime = s; };
  ouvrirModale(`${m.a} vs ${m.b}`, [
    el("p", { class: "doux petit nom-video" }, r.nom), video, erreur,
    el("button", { class: "btn large", type: "button", onclick: () => { moment.value = ecrireMoment(Math.floor(video.currentTime)); } }, "Le match commence ici"),
    el("label", { class: "champ" }, "Début du match (vide : le début de la vidéo)", moment),
    el("button", { class: "discret", type: "button", onclick: () => choisirPour(m) }, "Prendre une autre vidéo"),
    videoDe(m) && el("button", { class: "discret danger", type: "button", onclick: async () => {
      if (confirm("Enlever la vidéo de ce match ? Le fichier reste dans ceux du staff.") && await envoyer("rediffusions/match", { match: m.id, fichier: "" })) fermerModale();
    } }, "Enlever la vidéo de ce match"),
  ], "Enregistrer", async () => {
    const debut = lireMoment(moment.value);
    if (debut === null) { notifier("Moment illisible : tape 12:34, ou 1:02:03 après la première heure."); return false; }
    if (!await envoyer("rediffusions/match", { match: m.id, fichier: r.fichier, debut })) return false;
    derniere = { ...r, debut };   // le match suivant commence après celui-ci
    return true;
  });
}

function vueVideos(id) {
  if (!tournoi(id)) return introuvable();
  return [
    el("p", { class: "doux petit note" }, "Envoie d'abord les vidéos dans les fichiers du staff. Puis touche un match pour choisir sa vidéo et le moment où il commence : une même vidéo peut servir à plusieurs matchs. Une vidéo choisie ici devient visible par tout le monde."),
    el("a", { class: "btn large", href: "#coffre" }, "Fichiers du staff"),
    parRonde(donneesTournoi(id).matchs, m => {
      const r = videoDe(m);
      return el("button", { type: "button", class: "ligne", onclick: () => r || derniere ? ouvrirMoment(m, r || derniere) : choisirPour(m) },
        el("span", { class: "ligne-texte jeu-resume" }, `${m.a} vs ${m.b}`, r && el("span", { class: "doux petit" }, r.nom)),
        el("span", { class: "ligne-valeur" }, r ? ecrireMoment(r.debut) : "Pas de vidéo"));
    }),
  ];
}

/* L'écran d'une adresse ; un plouc qui suit le lien du staff arrive sur les matchs à revoir. */
export function ecranRediffusions(rubrique, id) {
  const nom = tournoi(id)?.nom || "Tournoi";
  return rubrique === "tournoi-videos" && estStaff()
    ? { titre: "Vidéos des matchs", retour: ["#tournoi/" + id, nom], liste: "#tournoi/" + id, vue: () => vueVideos(id) }
    : { titre: "Revoir les matchs", retour: ["#tournois/" + id, nom], vue: () => vueRevoir(id) };
}
