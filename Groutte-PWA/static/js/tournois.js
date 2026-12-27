import { app, el, icone, avatar, envoyer, pluriel } from "./commun.js";
import { avancementTournoi, vueTournoiDirect } from "./direct.js";
import { vueRegles } from "./regles-tournois.js";

/* #tournois : la vue générale, un bloc par tournoi (tournois.json, sur le serveur) : m'inscrire, et où ça en est.
   #tournois/<id> : un tournoi. Avant le tirage, ses infos ; pendant, ses matchs et ses classements (direct.js).
   S'inscrire donne le rôle du tournoi, affiché dans le carnet. Les blocs complets servent aussi au guide (bienvenue.js). */

const inscrit = t => t.inscrits.includes(app.moi);

function interrupteur(t) {
  const coche = el("input", { type: "checkbox", role: "switch", checked: inscrit(t), "aria-label": `M'inscrire : ${t.nom}` });
  coche.onchange = async () => {   // refusée (pendant le partage, ou sans réseau) : l'interrupteur revient à ce qui est enregistré
    if (!await envoyer("tournois/inscription", { tournoi: t.id, inscrit: coche.checked })) coche.checked = inscrit(t);
  };
  return coche;
}

const inscrits = t => el("div", { class: "inscrits-tournoi" },
  el("span", { class: "doux petit" }, t.inscrits.length ? pluriel(t.inscrits.length, "inscrit") : "Personne pour l'instant"),
  el("span", { class: "pile-avatars" }, t.inscrits.slice(0, 8).map(n => avatar(n, 24)),
    t.inscrits.length > 8 && el("span", { class: "pile-plus" }, `+${t.inscrits.length - 8}`)));

const inscription = t => el("label", { class: "ligne inscription-tournoi" }, el("span", { class: "ligne-texte" }, "Je m'inscris"), interrupteur(t));

const lienRegles = (t, classe) => t.format ? el("a", { class: classe, href: "#tournoi-regles/" + t.id }, "Comment ça se joue")
  : el("p", { class: "doux petit note" }, "Le déroulement de ce tournoi reste à venir.");

/* Les infos complètes d'un tournoi. */
function bloc(t) {
  return el("section", { class: "carte tournoi" + (inscrit(t) ? " inscrit" : "") },
    el("h3", {}, icone("fa-tournois"), t.nom),
    t.description && el("p", {}, t.description),
    t.prerequis.length > 0 && [el("h4", {}, "Prérequis"), el("ul", { class: "prerequis-tournoi" }, t.prerequis.map(p => el("li", {}, p)))],
    t.jeux.length > 0 && [el("h4", {}, t.jeux.length > 1 ? "Jeux" : "Jeu"), el("ul", { class: "jeux-tournoi" }, t.jeux.map(j => el("li", {},
      icone("fa-jeux"), j.steam ? el("a", { href: j.steam, target: "_blank", rel: "noopener" }, j.nom, el("span", { class: "doux petit" }, " · Steam")) : j.nom)))],
    inscription(t),
    inscrits(t));
}

/* Un tournoi dans la vue générale : l'essentiel, et l'inscription en une touche. */
function resume(t) {
  return el("section", { class: "carte tournoi" + (inscrit(t) ? " inscrit" : "") },
    el("h3", {}, icone("fa-tournois"), t.nom),
    el("p", { class: "doux" }, avancementTournoi(t) || t.jeux.map(j => j.nom).slice(0, 3).join(", ") + (t.jeux.length > 3 ? ` et ${t.jeux.length - 3} autres jeux` : "")),
    inscrits(t),
    inscription(t),
    el("a", { class: "btn large", href: "#tournois/" + t.id }, avancementTournoi(t) ? t.format === "rondes" ? "Matchs, tableau et classement" : "Tableau et classement" : "Voir le tournoi"),
    lienRegles(t, "lien-discret"));
}

export function blocsTournois() {
  return app.etat.tournois.length ? app.etat.tournois.map(t => bloc(t)) : el("p", { class: "doux" }, "Pas encore de tournoi annoncé.");
}

function vueTournois() {
  return app.etat.tournois.length ? app.etat.tournois.map(resume) : el("p", { class: "doux" }, "Pas encore de tournoi annoncé.");
}

export function ecranTournois(argument) {
  const t = app.etat.tournois.find(x => x.id === argument);
  return t ? { titre: t.nom, retour: ["#tournois", "Tournois"], vue: () => vueTournoiDirect(t, x => [bloc(x), lienRegles(x, "btn large")]) } : { titre: "Tournois", vue: vueTournois };
}

/* #tournoi-regles/<id> : comment ce tournoi se joue (regles-tournois.js). */
export function ecranRegles(argument) {
  const t = app.etat.tournois.find(x => x.id === argument);
  return t ? { titre: "Comment ça se joue", retour: ["#tournois/" + t.id, t.nom], vue: () => vueRegles(t) } : ecranTournois("");
}

export function resumeTournois() {
  const enCours = app.etat.tournois.map(avancementTournoi).filter(Boolean);
  const miens = app.etat.tournois.filter(inscrit).length;
  return enCours[0] || (miens ? `Inscrit à ${miens} sur ${app.etat.tournois.length}` : pluriel(app.etat.tournois.length, "tournoi"));
}

/* Le widget de l'accueil : mes inscriptions. */
export function widgetTournois(widget) {
  const tournois = app.etat.tournois;
  if (!tournois.length) return null;
  return widget("#tournois", "fa-tournois", "Tournois", [
    tournois.map(avancementTournoi).filter(Boolean).slice(0, 1).map(texte => el("span", { class: "widget-valeur" }, texte)),
    el("span", { class: "widget-chiffre" }, tournois.filter(inscrit).length, el("small", {}, `sur ${tournois.length}`)),
    el("ul", { class: "widget-tournois" }, tournois.map(t => el("li", { class: inscrit(t) ? "oui" : "" },
      el("span", { class: "case", "aria-hidden": "true" }), t.nom))),
  ], { large: true });
}
