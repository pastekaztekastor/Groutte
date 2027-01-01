import { $, app, avatar, boutonIcone, brouillons, charger, compte, el, envoyer, estStaff, afficher, notifier, pluriel } from "./commun.js";
import { monCamp, donneesTournoi } from "./competitions.js";
import { texteMentions } from "./mentions.js";
import { barreReactions } from "./reactions.js";
import { ecrireMoment, erreurVideo, filmes, introuvable, tournoi, videoDe } from "./rediffusions.js";
import { zoneMessage } from "./zone-message.js";

/* #tournoi-revoir/<tournoi>[/<match>[/<secondes>]] : tous les combats filmés d'un tournoi, à la suite. De haut en bas : la
   vidéo, la frise des combats, puis les réactions et les commentaires du combat qu'on regarde. La page suit la vidéo.

   La page se redessine en entier à chaque changement, et un lecteur qu'on déplace s'arrête : celui-ci est donc posé à côté
   d'elle (avant #vue), une fois, et retiré quand on s'en va. */

let lecteur = null;   // { id du tournoi, boite, video, courant: id du combat, affiche: celui qui est dessiné, voulu: secondes à atteindre, lien }
let defilement = 0;   // celui de la frise, gardé d'un dessin à l'autre
let montre = "";      // le combat sur lequel la frise s'est centrée
let pose = null;      // { match, moment } : là où en était la vidéo quand on a commencé à écrire

/* Les combats dans l'ordre où ils s'enchaînent : vidéo par vidéo, la première jouée d'abord, puis par moment de départ. */
function enchaines(id) {
  const matchs = filmes(id), rang = {};
  const cle = m => (m.fini || "9") + String(donneesTournoi(id).matchs.indexOf(m)).padStart(4, "0");
  for (const m of matchs) {
    const f = videoDe(m).fichier;
    if (!rang[f] || cle(m) < rang[f]) rang[f] = cle(m);
  }
  return matchs.sort((x, y) => rang[videoDe(x).fichier].localeCompare(rang[videoDe(y).fichier]) || videoDe(x).debut - videoDe(y).debut);
}

/* Le combat en cours à cet instant ; avant le premier de la vidéo, c'est déjà lui. */
function combatA(liste, fichier, t) {
  const siens = liste.filter(m => videoDe(m).fichier === fichier);
  return siens.filter(m => videoDe(m).debut <= t + .5).at(-1) || siens[0];
}

/* --- Le lecteur --- */

function aller(m, secondes = videoDe(m).debut, lancer = true) {
  const r = videoDe(m), { video } = lecteur;
  lecteur.courant = m.id;
  if (lecteur.fichier === r.fichier && video.readyState > 0) video.currentTime = secondes;
  else {
    lecteur.fichier = r.fichier;
    lecteur.voulu = secondes;
    lecteur.erreur.hidden = true;
    video.src = r.adresse + (secondes ? `#t=${secondes}` : "");
  }
  if (lancer) video.play().catch(() => {});   // le téléphone peut exiger un toucher sur le lecteur
}

/* Saute à un endroit, à la demande, et montre son combat. */
function sauter(m, secondes) {
  aller(m, secondes);
  afficher();
}

function suivre() {
  const { video, id } = lecteur;
  if (!$("connexion").hidden) return video.pause();   // déconnecté
  if (video.seeking || lecteur.voulu !== null) return;
  const m = combatA(enchaines(id), lecteur.fichier, video.currentTime);
  if (m) lecteur.courant = m.id;
  // Pas pendant qu'on écrit : le clavier se fermerait. La page se remet à jour juste après.
  if (lecteur.courant !== lecteur.affiche && !document.activeElement?.matches("input, textarea, select")) afficher();
}

function installer(id) {
  retirer();
  const erreur = erreurVideo();
  const video = el("video", { controls: true, playsinline: true, preload: "metadata", "aria-label": "Vidéo des combats" });
  lecteur = { id, video, erreur, boite: el("section", { class: "lecteur-tournoi", "aria-label": "Vidéo" }, video, erreur), courant: "", affiche: "", fichier: "", voulu: null, lien: "" };
  video.onerror = () => { erreur.hidden = false; };
  video.onloadedmetadata = () => {   // « #t= » n'est pas suivi partout
    if (lecteur.voulu !== null && Math.abs(video.currentTime - lecteur.voulu) > 1) video.currentTime = lecteur.voulu;
    lecteur.voulu = null;
  };
  video.ontimeupdate = suivre;
  video.onended = () => {   // la vidéo suivante, s'il y en a une
    const liste = enchaines(id), suivant = liste[liste.findLastIndex(m => videoDe(m).fichier === lecteur.fichier) + 1];
    if (suivant) sauter(suivant);
  };
  $("vue").before(lecteur.boite);
}

function retirer() {
  if (!lecteur) return;
  const { video, boite } = lecteur;
  video.onerror = video.ontimeupdate = video.onended = null;
  video.pause();
  video.removeAttribute("src");
  video.load();   // arrête aussi le téléchargement
  boite.remove();
  lecteur = pose = null;
  defilement = 0;
  montre = "";
}

const morceaux = () => location.hash.slice(1).split("/").map(x => { try { return decodeURIComponent(x); } catch (e) { return ""; } });
window.addEventListener("hashchange", () => {
  const [rubrique, id] = morceaux();
  if (lecteur && (rubrique !== "tournoi-revoir" || id !== lecteur.id)) retirer();
});

/* --- La page --- */

function frise(liste, courant) {
  const moi = monCamp(donneesTournoi(lecteur.id)), rang = liste.indexOf(courant);
  const bande = el("div", { class: "frise", role: "group", "aria-label": "Les combats" }, liste.map((m, i) => {
    const r = videoDe(m), n = r.commentaires.length;
    const nom = c => el("span", { class: "frise-nom" }, m[c] === moi ? "Moi" : m[c]);
    return el("button", { type: "button", class: "frise-combat" + (i < rang ? " vu" : "") + (m === courant ? " choisi" : ""), "aria-current": m === courant && "true",
      "aria-label": `${m.a} contre ${m.b}, à ${ecrireMoment(r.debut)}${n ? `, ${pluriel(n, "commentaire")}` : ""}`, onclick: () => sauter(m) },
    el("span", { class: "doux" }, ecrireMoment(r.debut), n > 0 && ` · ${n} avis`), nom("a"), nom("b"));
  }));
  bande.onscroll = () => { defilement = bande.scrollLeft; };
  requestAnimationFrame(() => {   // une fois dans la page : au même endroit, ou sur le combat qui vient de commencer
    bande.scrollLeft = defilement;
    if (montre === courant.id) return;
    montre = courant.id;
    const c = bande.children[rang];
    bande.scrollTo({ left: c.offsetLeft - bande.offsetLeft - (bande.clientWidth - c.clientWidth) / 2, behavior: defilement && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "auto" });
  });
  return bande;
}

function commentaire(m, c) {
  const supprimer = async () => { if (confirm("Supprimer ce commentaire ?")) await envoyer("rediffusions/supprimer", { match: m.id, commentaire: c.id }); };
  return el("article", { class: "avis" }, avatar(c.auteur, 32),
    el("div", {},
      el("div", { class: "avis-entete petit" }, el("strong", {}, c.auteur),
        el("button", { type: "button", class: "avis-moment", "aria-label": `Revoir à ${ecrireMoment(c.moment)}`, onclick: () => sauter(m, c.moment) }, ecrireMoment(c.moment))),
      el("p", { class: "texte-libre" }, texteMentions(c.texte))),
    (c.auteur === app.moi || estStaff()) && boutonIcone("poubelle", "Supprimer", supprimer));
}

/* La zone d'envoi du bas. Le commentaire vaut pour l'instant où l'on commence à écrire, même si la vidéo continue. */
function ecrire(id) {
  const cle = "revoir." + id;
  if (!brouillons[cle]) pose = null;
  const invite = () => pose ? `Commenter à ${ecrireMoment(pose.moment)}...` : "Commenter ce moment...";
  const zone = zoneMessage({
    cle, placeholder: invite(), maxImages: 0,
    verrou: compte(app.moi)?.muet && "Tu ne peux plus écrire pour le moment.",
    envoi: async texte => {
      const ou = pose || { match: lecteur.courant, moment: Math.floor(lecteur.video.currentTime) };
      if (!await envoyer("rediffusions/commenter", { ...ou, texte })) return false;
      notifier(`Commentaire posé à ${ecrireMoment(ou.moment)}.`, true);   // la vidéo est peut-être déjà au combat suivant
      pose = null;
      return true;
    },
  });
  const champ = zone.querySelector("textarea");
  if (champ) {
    champ.maxLength = 500;
    champ.addEventListener("focus", () => {
      pose ??= { match: lecteur.courant, moment: Math.floor(lecteur.voulu ?? lecteur.video.currentTime) };
      champ.placeholder = invite();
    });
  }
  return zone;
}

export function vueRevoir(id) {
  const liste = tournoi(id) ? enchaines(id) : null;
  if (!liste?.length) {
    retirer();
    return liste ? el("p", { class: "doux" }, "Aucun combat filmé pour l'instant.") : introuvable();
  }
  if (lecteur?.id !== id) installer(id);
  // Un lien vers un combat, ou vers un moment : suivi une fois, pas à chaque dessin.
  if (lecteur.lien !== location.hash) {
    const [, , match, secondes] = morceaux();
    const vise = liste.find(m => m.id === match);
    if (vise) aller(vise, /^\d+$/.test(secondes || "") ? Number(secondes) : undefined);
    else if (!lecteur.courant) aller(liste[0], undefined, false);
    lecteur.lien = location.hash;
  }
  let m = liste.find(x => x.id === lecteur.courant);
  if (!m) aller(m = liste[0], undefined, false);   // sa vidéo vient d'être retirée
  lecteur.affiche = m.id;
  const r = videoDe(m);
  return [
    frise(liste, m),
    el("h2", {}, `Ronde ${m.ronde} · ${m.a} vs ${m.b}`),
    barreReactions("revoir." + m.id, r, reaction => envoyer("rediffusions/reagir", { match: m.id, reaction }), () => charger(true)),
    el("div", { class: "liste-avis" }, r.commentaires.length ? [...r.commentaires].sort((x, y) => x.moment - y.moment).map(c => commentaire(m, c))
      : el("p", { class: "doux petit note" }, "Pas encore de commentaire sur ce combat. Écris-en un : il se pose à l'instant de la vidéo.")),
    ecrire(id),
  ];
}
