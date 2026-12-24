import { app, el, icone, avatar, envoyer, estStaff, notifier, ouvrirModale, pluriel } from "./commun.js";

/* #tournoi/<id> : Staff > la saisie d'un tournoi joué dans l'appli (format dans reglages/tournois.json, calculs dans
   serveur/competitions.py). Tout le monde suit le tournoi dans #tournois/<id> (direct.js).
   - « rondes » (Guilty Gear) : le classement, puis les rondes. #tournoi-ronde/<id>-<n> : les matchs d'une ronde ; toucher
     un match : ses manches, ses persos.
   - « scores » (Multijeux) : les jeux, puis le classement avec + et -. #tournoi-jeu/<jeu> : les résultats d'un jeu, que tout
     le monde peut lire.
   W et L (gagné, perdu) : la notation des joueurs, lue en toutes lettres par un lecteur d'écran. */

const tournoi = id => app.etat.tournois.find(t => t.id === id && t.format);
export const donneesTournoi = id => app.etat.competitions[id];
const tournoiDuJeu = jeu => app.etat.tournois.find(t => t.format === "scores" && t.jeux.some(j => j.id === jeu));

export const tournoisJoues = () => app.etat.tournois.filter(t => t.format);
export const titreTournoi = id => tournoi(id)?.nom || "Tournoi";
export const titreJeu = jeu => tournoiDuJeu(jeu)?.jeux.find(j => j.id === jeu).nom || "Jeu";
export const retourJeu = jeu => estStaff() ? ["#tournoi/" + (tournoiDuJeu(jeu)?.id || ""), "Tournoi"] : ["#tournois/" + (tournoiDuJeu(jeu)?.id || ""), "Tournoi"];

const introuvable = () => [el("p", { class: "doux" }, "Ce tournoi n'existe pas."), el("a", { class: "btn large", href: "#tournois" }, "Voir les tournois")];

/* --- Le classement (commun aux deux formats) ------------------------------------------------------------------ */

function tableau(lignes, colonnes, avant = null) {
  return el("div", { class: "carte classement" }, el("table", {},
    el("thead", {}, el("tr", {}, avant && el("th", {}, el("span", { class: "hors-ecran" }, "Ajuster")), el("th", { scope: "col" }, "Rang"), el("th", { scope: "col", class: "joueur" }, "Joueur"),
      colonnes.map(([titre, , long]) => el("th", { scope: "col", "aria-label": long }, titre)))),
    el("tbody", {}, lignes.map(l => el("tr", { class: l.nom === app.moi ? "moi" : "" },
      avant && el("td", { class: "ajuster" }, avant(l)), el("td", { class: "rang" }, l.rang),
      el("th", { scope: "row", class: "joueur" }, el("span", { class: "joueur-nom" }, avatar(l.nom, 24), el("span", {}, l.nom,
        l.valeur !== undefined && l.valeur !== 1 && el("span", { class: "doux petit" }, `vaut ${pluriel(l.valeur, "point")}`)))),
      colonnes.map(([, valeur]) => el("td", {}, valeur(l))))))));
}

/* --- Tous contre tous --------------------------------------------------------------------------------------- */

const perso = id => app.etat.persos.find(p => p.id === id);

function imagePerso(id) {
  const p = perso(id);
  if (!p) return null;
  return el("span", { class: "perso", role: "img", "aria-label": p.nom, title: p.nom }, p.image ? el("img", { src: p.image, alt: "", loading: "lazy" }) : p.nom.slice(0, 3));
}

/* « W L L L » vu par un joueur, dans l'ordre où les manches ont été jouées. */
const suite = (manches, cote) => el("span", { class: "manches", role: "img", "aria-label": manches.map(x => x === cote ? "gagnée" : "perdue").join(", ") || "pas joué" },
  manches.map(x => el("span", { class: x === cote ? "gagnee" : "" }, x === cote ? "W" : "L")));

function coteMatch(m, cote) {
  return el("span", { class: "cote" + (m.vainqueur === cote ? " vainqueur" : "") },
    el("span", { class: "cote-nom" }, m[cote]),
    (m.manches.length > 0 || m["perso_" + cote]) && el("span", { class: "cote-detail" }, imagePerso(m["perso_" + cote]),
      m.sans_ordre ? el("span", { class: "manches" }, el("span", { class: m.vainqueur === cote ? "gagnee" : "" }, m.manches.filter(x => x === cote).length)) : suite(m.manches, cote)));
}

/* `ouvrir` : ce que fait un toucher (la saisie du staff) ; sans lui, la ligne se lit seulement. */
export function ligneMatch(m, ouvrir = null) {
  const contenu = [coteMatch(m, "a"), el("span", { class: "doux petit versus" }, "vs", m.manches.length > 0 && !m.vainqueur && el("span", { class: "en-cours" }, "en cours")), coteMatch(m, "b")];
  return ouvrir
    ? el("button", { type: "button", class: "ligne match", onclick: ouvrir }, contenu)
    : el("div", { class: "ligne match" }, contenu);
}

/* Le perso proposé d'office à un match pas encore saisi : le préféré réglé par le staff, sinon le dernier joué. */
const dernierPerso = (matchs, nom) => matchs.flatMap(m => ["a", "b"].filter(c => m[c] === nom).map(c => m["perso_" + c])).filter(Boolean).at(-1) || "";

const optionsPersos = (vide, choisi) => [el("option", { value: "" }, vide), ...app.etat.persos.map(p => el("option", { value: p.id, selected: p.id === choisi }, p.nom))];

/* Où en est un match, en une phrase : un match pas terminé ne compte pas, et on dit ce qu'il manque. */
function etatMatch(m, manches, aGagner) {
  const n = { a: manches.filter(x => x === "a").length, b: manches.filter(x => x === "b").length };
  const v = ["a", "b"].find(c => n[c] >= aGagner);
  if (v) return el("p", { class: "etat-match fini" }, `Terminé : ${m[v]} gagne ${n[v]}-${n[v === "a" ? "b" : "a"]}.`);
  if (!manches.length) return el("p", { class: "etat-match" }, `Pas commencé. Il faut ${pluriel(aGagner, "manche")} pour gagner le match.`);
  return el("p", { class: "etat-match en-cours" }, el("strong", {}, `Pas terminé : ${n.a}-${n.b}.`),
    ` Pour gagner, il manque ${pluriel(aGagner - n.a, "manche")} à ${m.a}, ou ${aGagner - n.b} à ${m.b}. En attendant, ce match ne compte pas au classement.`);
}

/* La saisie d'un match : le score final d'un coup, ou les manches une par une (elles gardent leur ordre). */
function ouvrirMatch(t, m) {
  const { matchs, preferes } = donneesTournoi(t.id);
  const aGagner = t.manches_gagnantes;
  // Un match déjà saisi garde son choix, même « Pas choisi » : le corriger ne doit pas y glisser un perso.
  const propose = cote => m["perso_" + cote] || (m.manches.length ? "" : preferes[m[cote]] || dernierPerso(matchs, m[cote]));
  const f = { manches: [...m.manches], sansOrdre: m.sans_ordre, a: propose("a"), b: propose("b") };
  const zone = el("div", { class: "saisie-manches" });
  const compte = cote => f.manches.filter(x => x === cote).length;
  const fini = () => ["a", "b"].find(c => compte(c) >= aGagner);
  const autre = cote => cote === "a" ? "b" : "a";
  // Le score d'un coup : les manches du perdant d'abord, puisque la dernière est toujours au gagnant.
  const poser = (cote, perdues) => { f.manches = [...Array(perdues).fill(autre(cote)), ...Array(aGagner).fill(cote)]; f.sansOrdre = perdues > 0; dessiner(); };   // à 3-0, l'ordre est connu
  const score = (cote, perdues) => {
    const choisi = fini() === cote && compte(autre(cote)) === perdues;
    return el("button", { type: "button", class: "btn petit-bouton" + (choisi ? " principal" : ""), "aria-pressed": String(choisi), "aria-label": `${m[cote]} gagne ${aGagner}-${perdues}`,
      onclick: () => poser(cote, perdues) }, `${aGagner}-${perdues}`);
  };
  const manche = cote => el("button", { type: "button", class: "btn", disabled: Boolean(fini()), onclick: () => { f.manches.push(cote); dessiner(); } }, `Manche pour ${m[cote]}`);
  const dessiner = () => {
    zone.replaceChildren(
      el("div", { "aria-live": "polite" }, etatMatch(m, f.manches, aGagner)),
      el("h3", {}, "Le score final"),
      ...["a", "b"].map(c => el("div", { class: "score-final" }, el("span", {}, el("strong", {}, m[c]), " gagne"), el("span", { class: "scores" }, Array.from({ length: aGagner }, (_, i) => score(c, i))))),
      el("h3", {}, "Ou manche par manche"),
      ...["a", "b"].map(c => el("div", { class: "rangee" }, el("strong", {}, m[c]), !f.manches.length ? el("span", { class: "doux" }, "Aucune manche") : f.sansOrdre ? el("span", { class: "manches" }, compte(c)) : suite(f.manches, c))),
      el("div", { class: "deux-boutons" }, manche("a"), manche("b")),
      el("button", { type: "button", class: "discret", disabled: !f.manches.length, onclick: () => {
        if (f.sansOrdre) f.manches = []; else f.manches.pop();   // sans ordre connu, il n'y a pas de « dernière » manche
        f.sansOrdre = false;
        dessiner();
      } }, f.sansOrdre ? "Effacer le score" : "Annuler la dernière manche"));
    const valider = document.querySelector("#modale button[type=submit]");
    if (valider) valider.textContent = fini() ? "Enregistrer le résultat" : f.manches.length ? "Enregistrer, match en cours" : "Enregistrer";
  };
  const choix = cote => {
    const s = el("select", {}, optionsPersos("Pas choisi", f[cote]));
    s.onchange = () => { f[cote] = s.value; };
    return el("label", { class: "champ" }, `Perso de ${m[cote]}`, s);
  };
  ouvrirModale(`${m.a} vs ${m.b}`, [zone, choix("a"), choix("b")], "Enregistrer",
    () => envoyer("tournois/match", { tournoi: t.id, match: m.id, manches: f.manches, sans_ordre: Boolean(f.sansOrdre), perso_a: f.a, perso_b: f.b }));
  dessiner();   // après l'ouverture : le bouton du bas dit si le match est terminé
}

async function tirer(t, joues) {
  const question = joues ? `Refaire le tirage au sort ? Les résultats de ${pluriel(joues, "match")} seront perdus.` : null;
  if (question && !confirm(question)) return;
  if (await envoyer("tournois/tirage", { tournoi: t.id, effacer: joues > 0 })) notifier("Tirage fait : les joueurs sont prévenus.", true);
}

/* Combien rapporte chacun à celui qui le bat. */
function ouvrirValeurs(t, classement) {
  const champs = [...classement].sort((x, y) => x.nom.localeCompare(y.nom)).map(l => [l, el("input", { type: "number", inputmode: "numeric", min: 0, max: 99, step: 1, required: true, value: l.valeur, class: "champ-montant court" })]);
  ouvrirModale("Valeur des joueurs", [
    el("p", { class: "doux petit" }, "Les points que gagne celui qui bat ce joueur."),
    champs.map(([l, champ]) => el("label", { class: "ligne" }, el("span", { class: "ligne-texte" }, l.nom), champ)),
  ], "Enregistrer les valeurs", async () => {
    for (const [l, champ] of champs) {
      const valeur = Number(champ.value);
      if (valeur !== l.valeur && !await envoyer("tournois/valeur", { tournoi: t.id, qui: l.nom, valeur })) return false;
    }
    return true;
  });
}

/* Le perso préféré de chacun : présélectionné à la saisie de ses matchs, et modifiable à chaque match. */
function ouvrirPersos(t) {
  const { joueurs, preferes } = donneesTournoi(t.id);
  const champs = [...joueurs].sort((x, y) => x.localeCompare(y)).map(nom => [nom, el("select", {}, optionsPersos("Aucun", preferes[nom]))]);
  ouvrirModale("Perso préféré des joueurs", [
    el("p", { class: "doux petit" }, "Il sera présélectionné quand tu saisis un match, et tu peux le changer à chaque match. Les matchs déjà saisis ne changent pas."),
    champs.map(([nom, champ]) => {
      const image = el("span", { class: "perso-choisi" });
      const montrer = () => image.replaceChildren(...[imagePerso(champ.value)].filter(Boolean));
      champ.onchange = montrer;
      montrer();
      return el("label", { class: "ligne choix-perso" }, image, el("span", { class: "ligne-texte" }, nom), champ);
    }),
  ], "Enregistrer les persos", async () => {
    for (const [nom, champ] of champs) {
      if (champ.value !== (preferes[nom] || "") && !await envoyer("tournois/perso-prefere", { tournoi: t.id, qui: nom, perso: champ.value })) return false;
    }
    return true;
  });
}

function vueRondes(t) {
  const { tirage, matchs, classement, absents } = donneesTournoi(t.id);
  const commences = matchs.filter(m => m.manches.length).length;
  if (!tirage) {
    return [el("p", { class: "doux note" }, `${pluriel(t.inscrits.length, "inscrit")}. Les rencontres apparaîtront ici après le tirage au sort.`),
      el("button", { class: "btn principal large", type: "button", disabled: t.inscrits.length < 2, onclick: () => tirer(t, 0) }, "Tirer les rencontres au sort"),
      t.inscrits.length < 2 && el("p", { class: "doux petit note" }, "Il faut au moins deux inscrits."),
      el("a", { class: "btn large separe", href: "#tournois" }, "Voir les inscriptions")];
  }
  const rondes = [...new Set(matchs.map(m => m.ronde))];
  return [
    el("p", { class: "doux petit note" }, `Tout le monde affronte tout le monde. Le premier à ${pluriel(t.manches_gagnantes, "manche")} remporte le match.`),
    absents.length > 0 && el("p", { class: "alerte-ligne" }, icone("info"), `Inscrits après le tirage, donc sans match : ${absents.join(", ")}. Refais le tirage pour les ajouter.`),
    tableau(classement, [["W", l => l.victoires, "Victoires"], ["L", l => l.defaites, "Défaites"], ["Pts", l => el("strong", {}, l.points), "Points"]]),
    matchs.some(m => m.manches.length && !m.vainqueur) && el("p", { class: "doux petit note" }, `Un match compte quand un joueur a gagné ${pluriel(t.manches_gagnantes, "manche")}. Les matchs en cours ne donnent pas encore de points.`),
    el("h2", {}, "Rondes"),
    el("div", { class: "liste-groupee" }, rondes.map(r => {
      const siens = matchs.filter(m => m.ronde === r);
      const finis = siens.filter(m => m.vainqueur).length;
      const enCours = siens.filter(m => m.manches.length && !m.vainqueur).length;
      return el("a", { class: "ligne", href: `#tournoi-ronde/${t.id}-${r}` }, el("span", { class: "ligne-texte" }, `Ronde ${r}`),
        el("span", { class: "ligne-valeur" }, finis === siens.length ? "terminée" : `${finis} sur ${pluriel(siens.length, "match")}${enCours ? `, ${enCours} en cours` : ""}`), icone("chevron-droite"));
    })),
    el("div", { class: "actions separe" },
      el("button", { class: "btn large", type: "button", onclick: () => ouvrirPersos(t) }, "Perso préféré des joueurs"),
      el("button", { class: "btn large", type: "button", onclick: () => ouvrirValeurs(t, classement) }, "Régler la valeur des joueurs"),
      el("button", { class: "btn large" + (commences ? " danger" : ""), type: "button", onclick: () => tirer(t, commences) }, "Refaire le tirage au sort")),
  ];
}

/* « <tournoi>-<n> » : le numéro de ronde est après le dernier tiret (un id de tournoi peut en contenir). */
function ronde(argument) {
  const coupe = argument.lastIndexOf("-");
  return [tournoi(argument.slice(0, coupe)), Number(argument.slice(coupe + 1))];
}

export const titreRonde = argument => `Ronde ${ronde(argument)[1] || ""}`;
export const retourRonde = argument => ["#tournoi/" + (ronde(argument)[0]?.id || ""), "Tournoi"];

export function vueRonde(argument) {
  const [t, r] = ronde(argument);
  if (t?.format !== "rondes") return introuvable();
  const { matchs, joueurs } = donneesTournoi(t.id);
  const siens = matchs.filter(m => m.ronde === r);
  if (!siens.length) return el("p", { class: "doux" }, "Cette ronde n'existe pas : le tirage au sort a changé.");
  const exempt = joueurs.find(n => !siens.some(m => m.a === n || m.b === n));
  return [
    el("h1", { class: "grand-titre titre-detail" }, `Ronde ${r}`),
    el("div", { class: "liste-groupee" }, siens.map(m => ligneMatch(m, () => ouvrirMatch(t, m))),
      exempt && el("div", { class: "ligne doux petit" }, `${exempt} ne joue pas cette ronde`)),
    matchs.some(m => m.ronde === r + 1) && el("a", { class: "btn large separe", href: `#tournoi-ronde/${t.id}-${r + 1}` }, `Ronde ${r + 1}`),
  ];
}

/* Ordinateur : à droite du classement, la première ronde pas finie, prête à saisir ; sinon, une phrase. */
export function detailTournoi(id) {
  const t = tournoi(id);
  if (t?.format === "scores") return "Choisis un jeu pour saisir ses résultats.";
  const enCours = t && donneesTournoi(id).matchs.find(m => !m.vainqueur);
  return enCours ? () => vueRonde(`${id}-${enCours.ronde}`) : "Choisis une ronde pour voir ses matchs.";
}

/* --- Scores --------------------------------------------------------------------------------------------------- */

function vueScores(t) {
  const { classement, jeux } = donneesTournoi(t.id);
  const ajuster = l => [["+", 1, "Ajouter un point à"], ["-", -1, "Retirer un point à"]].map(([signe, delta, texte]) =>
    el("button", { type: "button", class: "bouton-point", "aria-label": `${texte} ${l.nom}`, onclick: () => envoyer("tournois/ajuster", { tournoi: t.id, qui: l.nom, delta }) }, signe === "-" ? "\u2212" : signe));
  return [
    el("p", { class: "doux petit note" }, "À chaque jeu, le 1er gagne 3 points, le 2e 2 points et le 3e 1 point."),
    el("h2", {}, "Jeux"),
    el("div", { class: "liste-groupee" }, t.jeux.map(j => {
      const resultats = jeux[j.id].resultats;
      const premiers = Object.keys(resultats).filter(n => resultats[n].rang === 1);
      return el("a", { class: "ligne", href: "#tournoi-jeu/" + encodeURIComponent(j.id) },
        el("span", { class: "ligne-texte jeu-resume" }, j.nom, el("span", { class: "doux petit" }, premiers.length ? `En tête : ${premiers.join(", ")}` : "Pas encore de résultat")),
        icone("chevron-droite"));
    })),
    el("h2", {}, "Classement"),
    classement.length
      ? tableau(classement, [["Pts", l => [el("strong", {}, l.points), l.ajustement !== 0 && el("span", { class: "doux petit ajustement" }, `dont ${l.ajustement > 0 ? "+" : "\u2212"}${Math.abs(l.ajustement)}`)], "Points"]], ajuster)
      : el("p", { class: "doux note" }, "Personne n'est encore inscrit."),
  ];
}

const SENS = [["bas", "Le plus bas"], ["haut", "Le plus haut"]];

export function vueJeu(jeu) {
  const t = tournoiDuJeu(jeu);
  if (!t) return introuvable();
  const { joueurs, jeux } = donneesTournoi(t.id);
  const { sens, resultats } = jeux[jeu];
  const staff = estStaff();
  const steam = t.jeux.find(j => j.id === jeu).steam;
  const ordre = [...joueurs].sort((x, y) => (resultats[x]?.rang ?? Infinity) - (resultats[y]?.rang ?? Infinity) || x.localeCompare(y));
  /* Le staff garde l'ordre alphabétique : les lignes ne bougent pas pendant qu'il remplit. */
  const lignes = staff ? joueurs : ordre;
  const champ = nom => {
    const actuel = resultats[nom]?.texte || "";
    const e = el("input", { value: actuel, maxlength: 30, class: "champ-montant", "aria-label": `Résultat de ${nom}`, placeholder: "1:23,45", autocomplete: "off" });
    e.onchange = () => envoyer("tournois/resultat", { tournoi: t.id, jeu, qui: nom, valeur: e.value }, { siLibre: true });
    return e;
  };
  return [
    el("h1", { class: "grand-titre titre-detail" }, titreJeu(jeu)),
    el("h2", {}, "Ce qui gagne"),
    staff
      ? el("div", { class: "segments large", role: "radiogroup", "aria-label": "Ce qui gagne" }, SENS.map(([v, libelle]) => el("button", { type: "button", role: "radio",
        class: v === sens ? "choisi" : "", "aria-checked": String(v === sens), onclick: () => envoyer("tournois/sens", { tournoi: t.id, jeu, sens: v }) }, libelle)))
      : el("p", { class: "note" }, sens === "haut" ? "Le résultat le plus haut." : "Le résultat le plus bas."),
    el("h2", {}, "Résultats"),
    joueurs.length ? el("div", { class: "liste-groupee" }, lignes.map(n => {
      const r = resultats[n];
      return el("div", { class: "ligne resultat-jeu" }, avatar(n, 32),
        el("span", { class: "ligne-texte" }, n, el("span", { class: "doux petit" }, r ? `${r.rang === 1 ? "1er" : r.rang + "e"} · ${pluriel(r.points, "point")}` : "Pas de résultat")),
        staff ? champ(n) : el("span", { class: "ligne-valeur" }, r?.texte || ""));
    })) : el("p", { class: "doux note" }, "Personne n'est encore inscrit."),
    staff && el("p", { class: "doux petit note" }, "Un temps (1:23,45) ou un score (12500). Vide la case pour retirer un résultat."),
    steam && el("a", { class: "btn large separe", href: steam, target: "_blank", rel: "noopener" }, "Voir le jeu sur Steam"),
  ];
}

/* --- Entrées ----------------------------------------------------------------------------------------------------- */

export function vueTournoi(id) {
  const t = tournoi(id);
  if (!t) return introuvable();
  return t.format === "rondes" ? vueRondes(t) : vueScores(t);
}

export function resumeTournoi(t) {
  const c = donneesTournoi(t.id);
  if (t.format === "scores") {
    const faits = Object.values(c.jeux).filter(j => Object.keys(j.resultats).length).length;
    return faits ? `${faits} jeu${faits > 1 ? "x" : ""} sur ${t.jeux.length} avec des résultats` : "Classement et résultats par jeu";
  }
  if (!c.tirage) return "Tirage au sort à venir";
  return `${c.matchs.filter(m => m.vainqueur).length} matchs joués sur ${c.matchs.length}`;
}
