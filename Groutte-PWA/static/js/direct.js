import { app, el, avatar, charger, estStaff, afficher, pluriel, icone } from "./commun.js";
import { tournoisJoues, donneesTournoi, ligneMatch } from "./competitions.js";

/* #direct : Tournois > En direct. Les tournois joués dans l'appli, en graphiques, pour tout le monde. Rien ne se saisit ici :
   le staff saisit dans #tournoi/<id> (competitions.js), et cette page se relit toute seule.
   Une seule teinte partout (celle du thème) : un nom, un nombre ou une position porte toujours l'information. */

const RELECTURE = 10000;   // ms ; ailleurs, l'appli se relit toutes les 30 s
let minuteur = null;
let suivi = "";            // le joueur mis en avant dans la course aux points ("" : moi, sinon le premier)
const ouverts = {};        // id du tournoi -> toutes les rencontres dépliées (la page se redessine à chaque relecture)
const defilements = {};    // clé d'un tableau -> sa position de côté, pour la même raison

/* Relit l'état tant que cette page est affichée. Chaque redessin réarme le minuteur ; en arrière-plan on s'arrête, et
   le retour sur l'appli relit tout (main.js). */
function programmerRelecture() {
  clearTimeout(minuteur);
  minuteur = setTimeout(() => { if (location.hash.startsWith("#direct") && !document.hidden) charger(true); }, RELECTURE);
}

/* --- Morceaux communs ------------------------------------------------------------------------------------------- */

function avancement(fait, total, texte) {
  return el("div", { class: "carte avancement" },
    el("p", {}, el("strong", { class: "chiffre-direct" }, fait), el("span", { class: "doux" }, ` sur ${total} ${texte}`)),
    el("div", { class: "barre-progres", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": total, "aria-valuenow": fait, "aria-label": `${fait} sur ${total} ${texte}` }, barre(fait, total)));
}

function barre(valeur, maxi) {
  const b = el("span", {});
  b.style.width = `${maxi > 0 ? Math.max(0, valeur) / maxi * 100 : 0}%`;
  return b;
}

/* Le classement en barres. `choisir` : toucher un joueur le met en avant ailleurs dans la page. */
function barres(lignes, detail, choisi = null, choisir = null) {
  const maxi = Math.max(1, ...lignes.map(l => l.points));
  return el("div", { class: "liste-groupee" }, lignes.map(l => el(choisir ? "button" : "div", {
    type: choisir && "button", class: "ligne barre-joueur" + (l.nom === choisi ? " choisi" : ""), "aria-pressed": choisir && String(l.nom === choisi), onclick: choisir && (() => choisir(l.nom)) },
    el("span", { class: "rang" }, l.rang), avatar(l.nom, 32),
    el("span", { class: "ligne-texte" },
      el("span", { class: "barre-titre" }, el("span", {}, l.nom), el("strong", {}, pluriel(l.points, "point"))),
      el("span", { class: "barre-points", "aria-hidden": "true" }, barre(l.points, maxi)),
      el("span", { class: "doux petit" }, detail(l))))));
}

function tableauCroise(cle, entete, lignes) {
  const zone = el("div", { class: "carte croise" }, el("table", {}, el("thead", {}, entete), el("tbody", {}, lignes)));
  zone.addEventListener("scroll", () => { defilements[cle] = zone.scrollLeft; }, { passive: true });
  if (defilements[cle]) requestAnimationFrame(() => { zone.scrollLeft = defilements[cle]; });
  return zone;
}

/* --- Tous contre tous --------------------------------------------------------------------------------------------- */

const finis = matchs => matchs.filter(m => m.vainqueur).sort((x, y) => x.fini.localeCompare(y.fini) || x.ronde - y.ronde);

const SVG = "http://www.w3.org/2000/svg";
function forme(tag, attributs) {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attributs)) e.setAttribute(k, v);
  return e;
}

/* La course aux points : le total de chacun après chaque match terminé. Un seul joueur en couleur, les autres en gris :
   huit couleurs qui se croisent ne se liraient pas. Glisser sur le graphique relit la course match par match. */
function course(classement, matchs, choisi) {
  const joues = finis(matchs);
  const valeurs = Object.fromEntries(classement.map(l => [l.nom, l.valeur]));
  const totaux = Object.fromEntries(classement.map(l => [l.nom, [0]]));
  for (const m of joues) {
    const gagnant = m[m.vainqueur];
    const perdant = m[m.vainqueur === "a" ? "b" : "a"];
    for (const nom of Object.keys(totaux)) totaux[nom].push(totaux[nom].at(-1) + (nom === gagnant ? valeurs[perdant] : 0));
  }
  const n = joues.length;
  const maxi = Math.max(1, ...classement.map(l => l.points));
  const x = i => i / n * 100;
  const y = v => 100 - v / maxi * 100;
  const svg = forme("svg", { viewBox: "0 0 100 100", preserveAspectRatio: "none", "aria-hidden": "true" });
  const graduations = [...new Set([0, Math.round(maxi / 2), maxi])];
  for (const g of graduations) svg.append(forme("line", { class: "grille", x1: 0, x2: 100, y1: y(g), y2: y(g) }));
  const ordre = Object.keys(totaux).sort((a, b) => (a === choisi) - (b === choisi));   // le joueur suivi par-dessus
  for (const nom of ordre) {
    const trace = totaux[nom].map((v, i) => i ? `H${x(i)}V${y(v)}` : `M0 ${y(v)}`).join("");
    svg.append(forme("path", { class: "trace" + (nom === choisi ? " choisi" : ""), d: trace }));
  }
  const curseur = forme("line", { class: "curseur", y1: 0, y2: 100, x1: 100, x2: 100 });
  curseur.style.visibility = "hidden";
  svg.append(curseur);
  const lecture = el("p", { class: "petit lecture" });
  const lire = i => {
    const m = joues[i - 1];
    lecture.replaceChildren(el("strong", {}, `${choisi} : ${pluriel(totaux[choisi][i], "point")}`),
      el("span", { class: "doux" }, m ? ` après ${pluriel(i, "match")} (${m[m.vainqueur]} bat ${m[m.vainqueur === "a" ? "b" : "a"]})` : " au départ"));
  };
  lire(n);
  const zone = el("div", { class: "trace-zone", role: "img", "aria-label": `Points de chaque joueur après chaque match. ${classement.map(l => `${l.nom} ${l.points}`).join(", ")}.` }, svg);
  const viser = ev => {
    const r = zone.getBoundingClientRect();
    const i = Math.max(0, Math.min(n, Math.round((ev.clientX - r.left) / r.width * n)));
    curseur.setAttribute("x1", x(i));
    curseur.setAttribute("x2", x(i));
    curseur.style.visibility = "visible";
    lire(i);
  };
  zone.addEventListener("pointermove", viser);
  zone.addEventListener("pointerdown", viser);
  zone.addEventListener("pointerleave", () => { curseur.style.visibility = "hidden"; lire(n); });
  return el("div", { class: "carte course" }, lecture,
    el("div", { class: "course-corps" },
      el("div", { class: "axe-y", "aria-hidden": "true" }, graduations.map(g => { const e = el("span", {}, g); e.style.top = y(g) + "%"; return e; })), zone),
    el("div", { class: "axe-x doux petit", "aria-hidden": "true" }, el("span", {}, "Début"), el("span", {}, pluriel(n, "match") + (n > 1 ? " joués" : " joué"))));
}

/* Qui a battu qui : le score de la ligne contre la colonne. */
function croise(t, joueurs, matchs) {
  const score = (moi, autre) => {
    const m = matchs.find(x => (x.a === moi && x.b === autre) || (x.a === autre && x.b === moi));
    if (!m?.manches.length) return el("td", { "aria-label": "pas joué" }, "\u00b7");
    const cote = m.a === moi ? "a" : "b";
    const pour = m.manches.filter(c => c === cote).length;
    return el("td", { class: m.vainqueur === cote ? "gagne" : "" }, `${pour}-${m.manches.length - pour}`);
  };
  return tableauCroise(t.id, el("tr", {}, el("td", {}), joueurs.map(n => el("th", { scope: "col", "aria-label": n }, avatar(n, 24)))),
    joueurs.map(n => el("tr", {}, el("th", { scope: "row" }, avatar(n, 24), el("span", {}, n)),
      joueurs.map(autre => autre === n ? el("td", { class: "soi" }) : score(n, autre)))));
}

/* Les deux prochains matchs dans l'ordre des rondes, entre des joueurs libres : ni en train de jouer, ni déjà annoncés. */
function aSuivre(matchs, enCours) {
  const pris = new Set(enCours.flatMap(m => [m.a, m.b]));
  const prochains = [];
  for (const m of matchs) {
    if (m.manches.length || pris.has(m.a) || pris.has(m.b)) continue;
    prochains.push(m);
    pris.add(m.a).add(m.b);
  }
  return prochains.slice(0, 2);
}

function directRondes(t) {
  const { tirage, matchs, classement, joueurs } = donneesTournoi(t.id);
  if (!tirage) return el("p", { class: "doux note" }, `${pluriel(t.inscrits.length, "inscrit")}. Les matchs apparaîtront ici après le tirage au sort.`);
  const joues = matchs.filter(m => m.vainqueur).length;
  const enCours = matchs.filter(m => m.manches.length && !m.vainqueur);
  const prochains = aSuivre(matchs, enCours);
  const choisi = [suivi, app.moi].find(n => joueurs.includes(n)) || classement[0].nom;
  const rondes = [...new Set(matchs.map(m => m.ronde))];
  const details = el("details", { class: "groupe-filtres separe", open: Boolean(ouverts[t.id]) }, el("summary", {}, "Toutes les rencontres"),
    rondes.map(r => [el("h3", { class: "titre-ronde" }, `Ronde ${r}`), matchs.filter(m => m.ronde === r).map(m => ligneMatch(m))]));
  details.addEventListener("toggle", () => { ouverts[t.id] = details.open; });
  return [
    avancement(joues, matchs.length, "matchs joués"),
    enCours.length > 0 && [el("h3", { class: "titre-direct" }, "En cours"), el("div", { class: "liste-groupee" }, enCours.map(m => ligneMatch(m)))],
    prochains.length > 0 && [el("h3", { class: "titre-direct" }, "À suivre"), el("div", { class: "liste-groupee" }, prochains.map(m => ligneMatch(m)))],
    el("h3", { class: "titre-direct" }, "Classement"),
    barres(classement, l => `${pluriel(l.victoires, "victoire")}, ${pluriel(l.defaites, "défaite")}${l.valeur !== 1 ? ` · vaut ${pluriel(l.valeur, "point")}` : ""}`,
      joues ? choisi : null, joues ? nom => { suivi = nom; afficher(); } : null),
    joues > 0 && [
      el("h3", { class: "titre-direct" }, "La course aux points"), course(classement, matchs, choisi),
      el("p", { class: "doux petit note" }, "Touche un joueur du classement pour suivre sa course. Glisse sur le graphique pour revenir en arrière."),
      el("h3", { class: "titre-direct" }, "Qui a battu qui"), croise(t, classement.map(l => l.nom), matchs),
      el("p", { class: "doux petit note" }, "Les manches de la ligne contre la colonne. En couleur : la ligne a gagné le match.")],
    details,
  ];
}

/* --- Scores ------------------------------------------------------------------------------------------------------- */

function directScores(t) {
  const { classement, jeux, joueurs } = donneesTournoi(t.id);
  if (!joueurs.length) return el("p", { class: "doux note" }, "Personne n'est encore inscrit.");
  const faits = t.jeux.reduce((n, j) => n + Object.keys(jeux[j.id].resultats).length, 0);
  const ajustes = classement.some(l => l.ajustement);
  const detail = l => {
    const n = t.jeux.filter(j => jeux[j.id].resultats[l.nom]).length;
    return `${n} jeu${n > 1 ? "x" : ""} sur ${t.jeux.length}`;
  };
  const cellule = (j, nom) => {
    const r = jeux[j.id].resultats[nom];
    return r ? el("td", { class: "points-" + r.points, title: r.texte }, r.points) : el("td", { "aria-label": "pas joué" }, "\u00b7");
  };
  return [
    avancement(faits, joueurs.length * t.jeux.length, "résultats saisis"),
    el("h3", { class: "titre-direct" }, "Classement"), barres(classement, detail),
    faits > 0 && [
      el("h3", { class: "titre-direct" }, "Les points jeu par jeu"),
      tableauCroise(t.id, el("tr", {}, el("td", {}), t.jeux.map(j => el("th", { scope: "col", class: "nom-jeu" }, j.nom)), ajustes && el("th", { scope: "col", class: "nom-jeu" }, "Bonus")),
        classement.map(l => el("tr", {}, el("th", { scope: "row" }, avatar(l.nom, 24), el("span", {}, l.nom)), t.jeux.map(j => cellule(j, l.nom)),
          ajustes && el("td", {}, l.ajustement ? `${l.ajustement > 0 ? "+" : "\u2212"}${Math.abs(l.ajustement)}` : "")))),
      el("p", { class: "doux petit note" }, "Un point au milieu : pas encore joué.")],
    el("h3", { class: "titre-direct" }, "Les résultats de chaque jeu"),
    el("div", { class: "liste-groupee" }, t.jeux.map(j => el("a", { class: "ligne", href: "#tournoi-jeu/" + encodeURIComponent(j.id) },
      el("span", { class: "ligne-texte jeu-resume" }, j.nom), icone("chevron-droite")))),
  ];
}

/* --- La page ------------------------------------------------------------------------------------------------------ */

export function vueDirect() {
  programmerRelecture();
  const tournois = tournoisJoues();
  if (!tournois.length) return el("p", { class: "doux" }, "Aucun tournoi à suivre pour l'instant.");
  return [
    el("p", { class: "doux petit note" }, `Mis à jour à ${new Date().toLocaleTimeString("fr-FR")}, puis toutes les 10 secondes.`),
    tournois.map(t => el("section", { class: "tournoi-direct" }, el("h2", {}, t.nom),
      t.format === "rondes" ? directRondes(t) : directScores(t),
      estStaff() && el("a", { class: "btn large separe", href: "#tournoi/" + t.id }, "Saisir les résultats"))),
  ];
}

export function resumeDirect() {
  const n = tournoisJoues().filter(t => t.format === "rondes").flatMap(t => donneesTournoi(t.id).matchs).filter(m => m.manches.length && !m.vainqueur).length;
  return n ? `${pluriel(n, "match")} en cours` : "Classements et graphiques";
}
