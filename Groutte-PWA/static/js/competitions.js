import { app, el, icone, avatar, envoyer, estStaff, fermerModale, notifier, ouvrirModale, pluriel } from "./commun.js";
import { adresseRevoir, videoDe } from "./rediffusions.js";

/* #tournoi/<id> : Staff > la saisie d'un tournoi joué dans l'appli (format dans reglages/tournois.json, calculs dans
   serveur/competitions.py). Tout le monde suit le tournoi dans #tournois/<id> (direct.js).
   - « rondes » (Guilty Gear) : le classement, puis les rondes. #tournoi-ronde/<id>-<n> : les matchs d'une ronde ; toucher
     un match : ses manches, ses persos.
     Avec « taille_equipe » (Dragon Ball), les mêmes pages entre équipes : le serveur donne les noms des équipes à la
     place de ceux des joueurs, et la liste « equipes ».
   - « scores » (Multijeux) : les jeux, que le staff ajoute et retire, puis le classement avec + et -. #tournoi-jeu/<jeu> :
     un jeu, que tout le monde peut lire : des résultats à remplir, ou des matchs un contre un ou par équipe.
   W et L (gagné, perdu) : la notation des joueurs, lue en toutes lettres par un lecteur d'écran. */

const tournoi = id => app.etat.tournois.find(t => t.id === id && t.format);
export const donneesTournoi = id => app.etat.competitions[id];
const tournoiDuJeu = jeu => app.etat.tournois.find(t => t.format === "scores" && t.jeux.some(j => j.id === jeu));

export const tournoisJoues = () => app.etat.tournois.filter(t => t.format);
export const titreTournoi = id => tournoi(id)?.nom || "Tournoi";
export const titreJeu = jeu => tournoiDuJeu(jeu)?.jeux.find(j => j.id === jeu).nom || "Jeu";
export const retourJeu = jeu => estStaff() ? ["#tournoi/" + (tournoiDuJeu(jeu)?.id || ""), "Tournoi"] : ["#tournois/" + (tournoiDuJeu(jeu)?.id || ""), "Tournoi"];

/* Moi dans ce tournoi : mon nom, ou celui de mon équipe. */
export const monCamp = d => d.equipes ? d.equipes.find(e => e.membres.includes(app.moi))?.titre : app.moi;
const estMoi = l => (l.membres || [l.nom]).includes(app.moi);
export const pileAvatars = noms => el("span", { class: "pile-avatars" }, noms.slice(0, 5).map(n => avatar(n, 24)));

const introuvable = () => [el("p", { class: "doux" }, "Ce tournoi n'existe pas."), el("a", { class: "btn large", href: "#tournois" }, "Voir les tournois")];

/* --- Le classement (commun aux deux formats) ------------------------------------------------------------------ */

function tableau(lignes, colonnes, avant = null) {
  return el("div", { class: "carte classement" }, el("table", {},
    el("thead", {}, el("tr", {}, avant && el("th", {}, el("span", { class: "hors-ecran" }, "Ajuster")), el("th", { scope: "col" }, "Rang"), el("th", { scope: "col", class: "joueur" }, lignes[0]?.id !== undefined && lignes[0].id !== lignes[0].nom ? "Équipe" : "Joueur"),
      colonnes.map(([titre, , long]) => el("th", { scope: "col", "aria-label": long }, titre)))),
    el("tbody", {}, lignes.map(l => el("tr", { class: estMoi(l) ? "moi" : "" },
      avant && el("td", { class: "ajuster" }, avant(l)), el("td", { class: "rang" }, l.rang),
      el("th", { scope: "row", class: "joueur" }, el("span", { class: "joueur-nom" }, (l.id ?? l.nom) === l.nom && avatar(l.nom, 24), el("span", {}, l.nom,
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

/* Les persos d'un côté du match : un seul, ou un par joueur de l'équipe. */
export const persosNotes = (m, cote) => m["persos_" + cote] ? Object.values(m["persos_" + cote]) : [m["perso_" + cote]].filter(Boolean);

/* « W L L L » vu par un joueur, dans l'ordre où les manches ont été jouées. */
const suite = (manches, cote) => el("span", { class: "manches", role: "img", "aria-label": manches.map(x => x === cote ? "gagnée" : "perdue").join(", ") || "pas joué" },
  manches.map(x => el("span", { class: x === cote ? "gagnee" : "" }, x === cote ? "W" : "L")));

function coteMatch(m, cote) {
  return el("span", { class: "cote" + (m.vainqueur === cote ? " vainqueur" : "") },
    el("span", { class: "cote-nom" }, m[cote]),
    (m.manches.length > 0 || persosNotes(m, cote).length > 0) && el("span", { class: "cote-detail" }, m["persos_" + cote] ? el("span", { class: "persos-equipe" }, persosNotes(m, cote).map(imagePerso)) : imagePerso(m["perso_" + cote]),
      m.sans_ordre ? el("span", { class: "manches" }, el("span", { class: m.vainqueur === cote ? "gagnee" : "" }, m.manches.filter(x => x === cote).length)) : suite(m.manches, cote)));
}

/* `ouvrir` : ce que fait un toucher (la saisie du staff) ; sans lui, un match filmé ouvre sa vidéo (rediffusions.js), et
   les autres se lisent seulement. */
export function ligneMatch(m, ouvrir = null) {
  const filme = !ouvrir && videoDe(m);
  const contenu = [coteMatch(m, "a"), el("span", { class: "doux petit versus" }, "vs", m.manches.length > 0 && !m.vainqueur && el("span", { class: "en-cours" }, "en cours"),
    filme && el("span", { class: "revoir" }, "Revoir")), coteMatch(m, "b")];
  if (filme) return el("a", { class: "ligne match", href: adresseRevoir(m) }, contenu);
  return ouvrir
    ? el("button", { type: "button", class: "ligne match", onclick: ouvrir }, contenu)
    : el("div", { class: "ligne match" }, contenu);
}

/* Le perso proposé d'office à un match pas encore saisi : le préféré réglé par le staff, sinon le dernier joué. */
const dernierPerso = (matchs, nom) => matchs.flatMap(m => ["a", "b"].map(c => m["persos_" + c]?.[nom] || (m[c] === nom && m["perso_" + c]))).filter(Boolean).at(-1) || "";

const optionsPersos = (t, vide, choisi) => [el("option", { value: "" }, vide), ...app.etat.persos.filter(p => p.tournoi === t.id).map(p => el("option", { value: p.id, selected: p.id === choisi }, p.nom))];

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
  const { matchs, preferes, equipes } = donneesTournoi(t.id);
  const aGagner = t.manches_gagnantes;
  // Un match déjà saisi garde son choix, même « Pas choisi » : le corriger ne doit pas y glisser un perso.
  const joueurs = cote => equipes ? equipes.find(e => e.titre === m[cote]).membres : [m[cote]];
  const note = (cote, nom) => equipes ? m["persos_" + cote]?.[nom] : m["perso_" + cote];
  const proposes = cote => Object.fromEntries(joueurs(cote).map(n => [n, note(cote, n) || (m.manches.length ? "" : preferes[n] || dernierPerso(matchs, n))]));
  const f = { manches: [...m.manches], sansOrdre: m.sans_ordre, a: proposes("a"), b: proposes("b") };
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
  const choix = cote => joueurs(cote).map(nom => {
    const s = el("select", {}, optionsPersos(t, "Pas choisi", f[cote][nom]));
    s.onchange = () => { f[cote][nom] = s.value; };
    return el("label", { class: "champ" }, `Perso de ${nom}`, s);
  });
  const persos = () => equipes ? { persos_a: f.a, persos_b: f.b } : { perso_a: f.a[m.a], perso_b: f.b[m.b] };
  ouvrirModale(`${m.a} vs ${m.b}`, [zone, choix("a"), choix("b")], "Enregistrer",
    () => envoyer("tournois/match", { tournoi: t.id, match: m.id, manches: f.manches, sans_ordre: Boolean(f.sansOrdre), ...persos() }));
  dessiner();   // après l'ouverture : le bouton du bas dit si le match est terminé
}

async function tirer(t, joues) {
  const incompletes = (donneesTournoi(t.id).equipes || []).filter(e => e.membres.length < t.taille_equipe).map(e => e.titre);
  if (incompletes.length && !confirm(`Il manque des joueurs dans : ${incompletes.join(" ; ")}. Tirer les rencontres quand même ?`)) return;
  const question = joues ? `Refaire le tirage au sort ? Les résultats de ${pluriel(joues, "match")} seront perdus.` : null;
  if (question && !confirm(question)) return;
  if (await envoyer("tournois/tirage", { tournoi: t.id, effacer: joues > 0 })) notifier("Tirage fait : les joueurs sont prévenus.", true);
}

/* Combien rapporte chacun à celui qui le bat. */
function ouvrirValeurs(t, classement) {
  const champs = [...classement].sort((x, y) => x.nom.localeCompare(y.nom)).map(l => [l, el("input", { type: "number", inputmode: "numeric", min: 0, max: 99, step: 1, required: true, value: l.valeur, class: "champ-montant court" })]);
  ouvrirModale(t.taille_equipe ? "Valeur des équipes" : "Valeur des joueurs", [
    el("p", { class: "doux petit" }, t.taille_equipe ? "Les points que gagne l'équipe qui bat celle-ci." : "Les points que gagne celui qui bat ce joueur."),
    champs.map(([l, champ]) => el("label", { class: "ligne" }, el("span", { class: "ligne-texte" }, l.nom), champ)),
  ], "Enregistrer les valeurs", async () => {
    for (const [l, champ] of champs) {
      const valeur = Number(champ.value);
      if (valeur !== l.valeur && !await envoyer("tournois/valeur", { tournoi: t.id, qui: l.id ?? l.nom, valeur })) return false;
    }
    return true;
  });
}

/* Le perso préféré de chacun : présélectionné à la saisie de ses matchs, et modifiable à chaque match. */
function ouvrirPersos(t) {
  const { equipes, preferes } = donneesTournoi(t.id);
  const joueurs = equipes ? equipes.flatMap(e => e.membres) : donneesTournoi(t.id).joueurs;
  const champs = [...joueurs].sort((x, y) => x.localeCompare(y)).map(nom => [nom, el("select", {}, optionsPersos(t, "Aucun", preferes[nom]))]);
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

/* Les équipes d'un tournoi par équipe : le staff les compose, les autres les lisent (dans les infos du tournoi). */
export function listeEquipes(t, modifiable = false) {
  const { equipes, sans_equipe: libres } = donneesTournoi(t.id);
  return [
    el("h2", {}, "Équipes"),
    equipes.length ? el("div", { class: "liste-groupee" }, equipes.map(e => {
      const manque = t.taille_equipe - e.membres.length;
      const detail = [e.nom && e.membres.join(", "), manque > 0 && `il manque ${pluriel(manque, "joueur")}`].filter(Boolean).join(" · ");
      const contenu = [el("span", { class: "ligne-texte jeu-resume" }, e.titre, detail && el("span", { class: "doux petit" }, detail)), pileAvatars(e.membres)];
      return modifiable ? el("button", { type: "button", class: "ligne", onclick: () => ouvrirEquipe(t, null, equipes, t.inscrits, e) }, contenu) : el("div", { class: "ligne" }, contenu);
    })) : el("p", { class: "doux note" }, "Pas encore d'équipe."),
    libres.length > 0 && el("p", { class: "doux petit note" }, `Sans équipe : ${libres.join(", ")}.`),
    modifiable && el("button", { class: "btn large separe", type: "button", disabled: !libres.length, onclick: () => ouvrirEquipe(t, null, equipes, t.inscrits) }, "Ajouter une équipe"),
  ];
}

function vueRondes(t) {
  const { tirage, matchs, classement, absents, equipes } = donneesTournoi(t.id);
  const commences = matchs.filter(m => m.manches.length).length;
  if (!tirage && equipes) {
    return [el("p", { class: "doux note" }, `${pluriel(t.inscrits.length, "inscrit")}. Compose les équipes de ${t.taille_equipe}, puis tire les rencontres au sort. Les joueurs d'une équipe ne changent plus dès son premier match.`),
      listeEquipes(t, true),
      el("button", { class: "btn principal large separe", type: "button", disabled: equipes.length < 2, onclick: () => tirer(t, 0) }, "Tirer les rencontres au sort"),
      equipes.length < 2 && el("p", { class: "doux petit note" }, "Il faut au moins deux équipes."),
      el("a", { class: "btn large separe", href: "#tournois" }, "Voir les inscriptions")];
  }
  if (!tirage) {
    return [el("p", { class: "doux note" }, `${pluriel(t.inscrits.length, "inscrit")}. Les rencontres apparaîtront ici après le tirage au sort.`),
      el("button", { class: "btn principal large", type: "button", disabled: t.inscrits.length < 2, onclick: () => tirer(t, 0) }, "Tirer les rencontres au sort"),
      t.inscrits.length < 2 && el("p", { class: "doux petit note" }, "Il faut au moins deux inscrits."),
      el("a", { class: "btn large separe", href: "#tournois" }, "Voir les inscriptions")];
  }
  const rondes = [...new Set(matchs.map(m => m.ronde))];
  return [
    el("p", { class: "doux petit note" }, `${equipes ? "Chaque équipe affronte toutes les autres. La première" : "Tout le monde affronte tout le monde. Le premier"} à ${pluriel(t.manches_gagnantes, "manche")} remporte le match.`),
    absents.length > 0 && el("p", { class: "alerte-ligne" }, icone("info"), `${equipes ? "Équipes ajoutées" : "Inscrits"} après le tirage, donc sans match : ${absents.join(", ")}. Refais le tirage pour les ajouter.`),
    tableau(classement, [["W", l => l.victoires, "Victoires"], ["L", l => l.defaites, "Défaites"], ["Pts", l => el("strong", {}, l.points), "Points"]]),
    matchs.some(m => m.manches.length && !m.vainqueur) && el("p", { class: "doux petit note" }, `Un match compte quand ${equipes ? "une équipe" : "un joueur"} a gagné ${pluriel(t.manches_gagnantes, "manche")}. Les matchs en cours ne donnent pas encore de points.`),
    el("h2", {}, "Rondes"),
    el("div", { class: "liste-groupee" }, rondes.map(r => {
      const siens = matchs.filter(m => m.ronde === r);
      const finis = siens.filter(m => m.vainqueur).length;
      const enCours = siens.filter(m => m.manches.length && !m.vainqueur).length;
      return el("a", { class: "ligne", href: `#tournoi-ronde/${t.id}-${r}` }, el("span", { class: "ligne-texte" }, `Ronde ${r}`),
        el("span", { class: "ligne-valeur" }, finis === siens.length ? "terminée" : `${finis} sur ${pluriel(siens.length, "match")}${enCours ? `, ${enCours} en cours` : ""}`), icone("chevron-droite"));
    })),
    equipes && listeEquipes(t, true),
    el("div", { class: "actions separe" },
      el("a", { class: "btn large", href: "#tournoi-videos/" + t.id }, "Vidéos des matchs"),
      el("button", { class: "btn large", type: "button", onclick: () => ouvrirPersos(t) }, "Perso préféré des joueurs"),
      el("button", { class: "btn large", type: "button", onclick: () => ouvrirValeurs(t, classement) }, equipes ? "Régler la valeur des équipes" : "Régler la valeur des joueurs"),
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
  if (t?.format === "scores") return "Choisis un jeu pour noter ses résultats.";
  const enCours = t && donneesTournoi(id).matchs.find(m => !m.vainqueur);
  return enCours ? () => vueRonde(`${id}-${enCours.ronde}`) : "Choisis une ronde pour voir ses matchs.";
}

/* --- Scores --------------------------------------------------------------------------------------------------- */

const lignePoints = l => [el("strong", {}, l.points), l.ajustement !== 0 && el("span", { class: "doux petit ajustement" }, `dont ${l.ajustement > 0 ? "+" : "\u2212"}${Math.abs(l.ajustement)}`)];
const rangEcrit = rang => rang === 1 ? "1er" : `${rang}e`;

/* Ce qu'un jeu rapporte en ce moment : plus il a de joueurs, plus il vaut (points_place, sur le serveur). */
export function valeurJeu(d) {
  const n = Object.keys(d.resultats).length;
  return n ? `${pluriel(n, "joueur")}, ${pluriel(n, "point")} au 1er` : "Pas encore joué";
}

function vueScores(t) {
  const { classement, jeux } = donneesTournoi(t.id);
  const ajuster = l => [["+", 1, "Ajouter un point à"], ["-", -1, "Retirer un point à"]].map(([signe, delta, texte]) =>
    el("button", { type: "button", class: "bouton-point", "aria-label": `${texte} ${l.nom}`, onclick: () => envoyer("tournois/ajuster", { tournoi: t.id, qui: l.nom, delta }) }, signe === "-" ? "\u2212" : signe));
  return [
    el("p", { class: "doux petit note" }, "À chaque jeu, le 1er gagne autant de points que le jeu a de joueurs, puis c'est un point de moins par place."),
    el("h2", {}, "Jeux"),
    t.jeux.length ? el("div", { class: "liste-groupee" }, t.jeux.map(j => el("a", { class: "ligne", href: "#tournoi-jeu/" + encodeURIComponent(j.id) },
      el("span", { class: "ligne-texte jeu-resume" }, j.nom, el("span", { class: "doux petit" }, valeurJeu(jeux[j.id]))), icone("chevron-droite"))))
      : el("p", { class: "doux note" }, "Aucun jeu pour l'instant."),
    el("button", { class: "btn large separe", type: "button", onclick: () => ouvrirReglageJeu(t) }, "Ajouter un jeu"),
    t.retires.length > 0 && [el("h2", {}, "Jeux retirés"), el("div", { class: "liste-groupee" }, t.retires.map(j => el("div", { class: "ligne" }, el("span", { class: "ligne-texte" }, j.nom),
      el("button", { class: "btn petit-bouton", type: "button", "aria-label": `Remettre ${j.nom}`, onclick: () => envoyer("tournois/jeu-retirer", { tournoi: t.id, jeu: j.id, remettre: true }) }, "Remettre"))))],
    el("h2", {}, "Classement"),
    classement.length ? tableau(classement, [["Pts", lignePoints, "Points"]], ajuster) : el("p", { class: "doux note" }, "Personne n'est encore inscrit."),
  ];
}

/* --- Un jeu : ses réglages (staff) --- */

const SENS = [["bas", "Le plus bas"], ["haut", "Le plus haut"]];
/* Comment un jeu se joue : [mode, sens], en un seul choix. */
const FACONS = [["score haut", "Score : le plus haut gagne"], ["score bas", "Temps ou score : le plus bas gagne"], ["duel", "Matchs un contre un"], ["equipe", "Matchs par équipe"]];

/* `jeu` : celui qu'on modifie ; sans lui, on en ajoute un. */
function ouvrirReglageJeu(t, jeu = null) {
  const d = jeu && donneesTournoi(t.id).jeux[jeu.id];
  const facon = !jeu ? "score haut" : jeu.mode === "score" ? `score ${d.sens}` : jeu.mode;
  const titre = el("input", { value: jeu?.nom || "", maxlength: 40, required: true, placeholder: "Mario Kart", autocomplete: "off" });
  const choix = el("select", {}, FACONS.map(([v, libelle]) => el("option", { value: v, selected: v === facon }, libelle)));
  const steam = el("input", { value: jeu?.steam || "", type: "url", maxlength: 300, placeholder: "https://store.steampowered.com/app/...", autocomplete: "off" });
  ouvrirModale(jeu ? "Modifier le jeu" : "Ajouter un jeu", [
    el("label", { class: "champ" }, "Nom du jeu", titre),
    el("label", { class: "champ" }, "Comment on y joue", choix),
    el("label", { class: "champ" }, "Lien Steam (facultatif)", steam),
  ], jeu ? "Enregistrer le jeu" : "Ajouter le jeu", () => {
    const [mode, sens = "bas"] = choix.value.split(" ");
    return envoyer("tournois/jeu", { tournoi: t.id, jeu: jeu?.id, titre: titre.value, mode, sens, steam: steam.value });
  });
}

async function retirerJeu(t, jeu) {
  if (!confirm(`Retirer « ${jeu.nom} » du tournoi ? Ses points ne compteront plus. Ses résultats sont gardés si tu le remets.`)) return;
  if (await envoyer("tournois/jeu-retirer", { tournoi: t.id, jeu: jeu.id })) location.hash = "#tournoi/" + t.id;
}

/* --- Un jeu à score --- */

function jeuScore(t, jeu, d, joueurs) {
  const { sens, resultats } = d;
  const staff = estStaff();
  const ordre = [...joueurs].sort((x, y) => (resultats[x]?.rang ?? Infinity) - (resultats[y]?.rang ?? Infinity) || x.localeCompare(y));
  /* Le staff garde l'ordre alphabétique : les lignes ne bougent pas pendant qu'il remplit. */
  const lignes = staff ? joueurs : ordre;
  const champ = nom => {
    const actuel = resultats[nom]?.texte || "";
    const e = el("input", { value: actuel, maxlength: 30, class: "champ-montant", "aria-label": `Résultat de ${nom}`, placeholder: sens === "haut" ? "12500" : "1:23,45", autocomplete: "off" });
    e.onchange = () => envoyer("tournois/resultat", { tournoi: t.id, jeu: jeu.id, qui: nom, valeur: e.value }, { siLibre: true });
    return e;
  };
  return [
    el("h2", {}, "Ce qui gagne"),
    staff
      ? el("div", { class: "segments large", role: "radiogroup", "aria-label": "Ce qui gagne" }, SENS.map(([v, libelle]) => el("button", { type: "button", role: "radio",
        class: v === sens ? "choisi" : "", "aria-checked": String(v === sens), onclick: () => envoyer("tournois/sens", { tournoi: t.id, jeu: jeu.id, sens: v }) }, libelle)))
      : el("p", { class: "note" }, sens === "haut" ? "Le résultat le plus haut." : "Le résultat le plus bas."),
    el("h2", {}, "Résultats"),
    joueurs.length ? el("div", { class: "liste-groupee" }, lignes.map(n => {
      const r = resultats[n];
      return el("div", { class: "ligne resultat-jeu" }, avatar(n, 32),
        el("span", { class: "ligne-texte" }, n, el("span", { class: "doux petit" }, r ? `${rangEcrit(r.rang)} · ${pluriel(r.points, "point")}` : "Pas de résultat")),
        staff ? champ(n) : el("span", { class: "ligne-valeur" }, r?.texte || ""));
    })) : el("p", { class: "doux note" }, "Personne n'est encore inscrit."),
    staff && el("p", { class: "doux petit note" }, "Un temps (1:23,45) ou un score (12500). Vide la case pour retirer un résultat."),
  ];
}

/* --- Un jeu en matchs, un contre un ou par équipe : `camps`, [[id, nom écrit]], ceux qui peuvent s'affronter --- */

function ouvrirDuel(t, jeu, camps, duel = null) {
  const choix = camp => el("select", { required: true }, el("option", { value: "" }, "Choisir"), camps.map(([id, titre]) => el("option", { value: id, selected: id === duel?.[camp] }, titre)));
  const gagnant = choix("gagnant"), perdant = choix("perdant");
  const corps = { tournoi: t.id, jeu: jeu.id, duel: duel?.id };
  ouvrirModale(duel ? "Corriger le match" : "Noter un match", [
    el("label", { class: "champ" }, "Qui a gagné", gagnant),
    el("label", { class: "champ" }, "Qui a perdu", perdant),
    duel && el("button", { class: "discret danger", type: "button", onclick: async () => {
      if (confirm("Supprimer ce match ? Le classement du jeu sera recalculé.") && await envoyer("tournois/duel-retirer", corps)) fermerModale();
    } }, "Supprimer ce match"),
  ], duel ? "Enregistrer la correction" : "Enregistrer le match", () => envoyer("tournois/duel", { ...corps, gagnant: gagnant.value, perdant: perdant.value }));
}

/* `jeu` : celui du Multijeux ; null quand les équipes sont celles de tout le tournoi. */
function ouvrirEquipe(t, jeu, equipes, joueurs, equipe = null) {
  const ailleurs = new Set(equipes.filter(e => e.id !== equipe?.id).flatMap(e => e.membres));
  const libres = [...new Set([...joueurs, ...(equipe?.membres || [])])].filter(n => !ailleurs.has(n));
  const titre = el("input", { value: equipe?.nom || "", maxlength: 30, placeholder: "Les invincibles", autocomplete: "off" });
  const cases = libres.map(n => [n, el("input", { type: "checkbox", checked: Boolean(equipe?.membres.includes(n)) })]);
  const corps = { tournoi: t.id, jeu: jeu?.id, equipe: equipe?.id };
  ouvrirModale(equipe ? "Modifier l'équipe" : "Ajouter une équipe", [
    el("label", { class: "champ" }, "Nom de l'équipe (facultatif)", titre),
    libres.length ? el("fieldset", { class: "membres-equipe" }, el("legend", { class: "doux petit" }, t.taille_equipe ? `Qui en fait partie (${t.taille_equipe} joueurs)` : "Qui en fait partie"),
      cases.map(([n, c]) => el("label", { class: "coche-ligne" }, c, avatar(n, 24), el("span", {}, n))))
      : el("p", { class: "doux" }, "Tous les inscrits ont déjà une équipe."),
    equipe && el("button", { class: "discret danger", type: "button", onclick: async () => {
      if (confirm(`Supprimer l'équipe « ${equipe.titre} » ?`) && await envoyer("tournois/equipe-retirer", corps)) fermerModale();
    } }, "Supprimer cette équipe"),
  ], equipe ? "Enregistrer l'équipe" : "Ajouter l'équipe", () => envoyer("tournois/equipe", { ...corps, titre: titre.value, membres: cases.filter(([, c]) => c.checked).map(([n]) => n) }));
}

function jeuDuels(t, jeu, d, joueurs) {
  const staff = estStaff();
  const equipes = jeu.mode === "equipe";
  const camps = equipes ? d.equipes.map(e => [e.id, e.titre])
    : [...new Set([...joueurs, ...d.duels.flatMap(m => [m.gagnant, m.perdant])])].map(n => [n, n]);
  const nomCamp = Object.fromEntries(camps);
  const cote = (m, camp, lettre, mot) => el("span", { class: "cote" + (camp === "gagnant" ? " vainqueur" : "") }, el("span", { class: "cote-nom" }, nomCamp[m[camp]]),
    el("span", { class: "manches", role: "img", "aria-label": mot }, el("span", { class: camp === "gagnant" ? "gagnee" : "" }, lettre)));
  const ligne = m => {
    const contenu = [cote(m, "gagnant", "W", "gagne"), el("span", { class: "doux petit versus" }, "vs"), cote(m, "perdant", "L", "perd")];
    return staff ? el("button", { type: "button", class: "ligne match", onclick: () => ouvrirDuel(t, jeu, camps, m) }, contenu) : el("div", { class: "ligne match" }, contenu);
  };
  return [
    staff && el("button", { class: "btn principal large", type: "button", disabled: camps.length < 2, onclick: () => ouvrirDuel(t, jeu, camps) }, "Noter un match"),
    staff && camps.length < 2 && el("p", { class: "doux petit note" }, equipes ? "Il faut au moins deux équipes." : "Il faut au moins deux inscrits au tournoi."),
    el("h2", {}, "Classement"),
    d.classement.length
      ? [tableau(d.classement, [["W", l => l.victoires, "Victoires"], ["L", l => l.defaites, "Défaites"], ["Elo", l => l.elo, "Note Elo"], ["Pts", l => el("strong", {}, l.points), "Points"]]),
        el("p", { class: "doux petit note" }, "Elo : une note qui part de 1000. Battre plus fort que soi rapporte plus." + (equipes ? " Chaque membre gagne les points de son équipe." : ""))]
      : el("p", { class: "doux note" }, "Pas encore de match."),
    equipes && [el("h2", {}, "Équipes"),
      d.equipes.length ? el("div", { class: "liste-groupee" }, d.equipes.map(e => {
        const contenu = [el("span", { class: "ligne-texte jeu-resume" }, e.titre, e.nom && el("span", { class: "doux petit" }, e.membres.join(", "))), pileAvatars(e.membres)];
        return staff ? el("button", { type: "button", class: "ligne", onclick: () => ouvrirEquipe(t, jeu, d.equipes, joueurs, e) }, contenu) : el("div", { class: "ligne" }, contenu);
      })) : el("p", { class: "doux note" }, "Pas encore d'équipe."),
      staff && el("button", { class: "btn large separe", type: "button", onclick: () => ouvrirEquipe(t, jeu, d.equipes, joueurs) }, "Ajouter une équipe")],
    d.duels.length > 0 && [el("h2", {}, "Matchs, le dernier en premier"), el("div", { class: "liste-groupee" }, [...d.duels].reverse().map(ligne)),
      staff && el("p", { class: "doux petit note" }, "Touche un match pour le corriger.")],
  ];
}

export function vueJeu(ident) {
  const t = tournoiDuJeu(ident);
  if (!t) return introuvable();
  const jeu = t.jeux.find(j => j.id === ident);
  const { joueurs, jeux } = donneesTournoi(t.id);
  const d = jeux[ident];
  return [
    el("h1", { class: "grand-titre titre-detail" }, jeu.nom),
    el("p", { class: "doux petit note" }, valeurJeu(d) + (Object.keys(d.resultats).length ? ", puis un de moins par place." : ".")),
    (jeu.mode === "score" ? jeuScore : jeuDuels)(t, jeu, d, joueurs),
    jeu.steam && el("a", { class: "btn large separe", href: jeu.steam, target: "_blank", rel: "noopener" }, "Voir le jeu sur Steam"),
    estStaff() && el("div", { class: "actions separe" },
      el("button", { class: "btn large", type: "button", onclick: () => ouvrirReglageJeu(t, jeu) }, "Modifier le jeu"),
      el("button", { class: "btn large danger", type: "button", onclick: () => retirerJeu(t, jeu) }, "Retirer le jeu du tournoi")),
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
