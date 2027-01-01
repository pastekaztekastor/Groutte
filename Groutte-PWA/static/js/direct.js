import { app, el, avatar, compte, charger, estStaff, afficher, pluriel, icone } from "./commun.js";
import { donneesTournoi, ligneMatch, listeEquipes, monCamp, persosNotes, pileAvatars, valeurJeu } from "./competitions.js";
import { lienRevoir } from "./rediffusions.js";

/* #tournois/<id> : un tournoi suivi en direct, en graphiques, pour tout le monde. Une page courte par question : les
   matchs, le classement, les graphiques, les infos. Rien ne se saisit ici : le staff saisit dans #tournoi/<id> (competitions.js), et cette page se relit toute seule.
   Une seule teinte partout (celle du thème) : un nom, un nombre ou une position porte toujours l'information. */

const RELECTURE = 10000;   // ms ; ailleurs, l'appli se relit toutes les 30 s
let minuteur = null;
let suivi = "";            // le joueur mis en avant dans la course aux points ("" : moi, sinon le premier)
const onglets = {};        // id du tournoi -> la page choisie (tout se redessine à chaque relecture)
const lectures = {};       // id du tournoi -> ce qu'on a touché dans son tableau, pour la même raison

/* Relit l'état tant que cette page est affichée. Chaque redessin réarme le minuteur ; en arrière-plan on s'arrête, et
   le retour sur l'appli relit tout (main.js). */
function programmerRelecture() {
  clearTimeout(minuteur);
  minuteur = setTimeout(() => { if (location.hash.startsWith("#tournois/") && !document.hidden) charger(true); }, RELECTURE);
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
    el("span", { class: "rang" }, l.rang), l.membres ? pileAvatars(l.membres) : avatar(l.nom, 32),
    el("span", { class: "ligne-texte" },
      el("span", { class: "barre-titre" }, el("span", {}, l.nom), el("strong", {}, pluriel(l.points, "point"))),
      el("span", { class: "barre-points", "aria-hidden": "true" }, barre(l.points, maxi)),
      el("span", { class: "doux petit" }, detail(l))))));
}

/* Un joueur en tête de ligne ou de colonne. Sur téléphone, sa photo seule : le nom, caché, reste lu par un lecteur
   d'écran. Sans photo, deux joueurs de même initiale se distinguent par une deuxième lettre, la première qui diffère. */
function pion(nom, joueurs) {
  const image = avatar(nom, 24);
  const rivaux = joueurs.filter(n => n !== nom && !compte(n)?.avatar && n[0].toUpperCase() === nom[0].toUpperCase());
  if (!compte(nom)?.avatar && rivaux.length) {
    const rang = [...nom].findIndex((c, i) => i > 0 && /\S/.test(c) && rivaux.every(n => n[i]?.toLowerCase() !== c.toLowerCase()));
    image.textContent = nom[0].toUpperCase() + (nom[rang > 0 ? rang : 1] || "").toLowerCase();
  }
  return el("button", { type: "button", class: "pion", "data-lecture": nom }, image, el("span", { class: "nom-joueur" }, nom));
}

/* Un tableau qui tient en entier dans l'écran : des colonnes égales, et les noms seulement s'il y a la place. Toucher une
   photo ou une case (« data-lecture ») écrit au-dessus de qui il s'agit. */
function tableauCroise(cle, entete, lignes, colonnes) {
  const lecture = el("p", { class: "petit lecture-tableau", "aria-live": "polite" }, lectures[cle] || el("span", { class: "doux" }, "Touche une case ou une photo pour le détail."));
  const table = el("table", { class: colonnes > 8 ? "serre" : "" }, el("thead", {}, entete), el("tbody", {}, lignes));
  table.addEventListener("click", ev => {
    const texte = ev.target.closest("[data-lecture]")?.dataset.lecture;
    if (texte) lecture.textContent = lectures[cle] = texte;
  });
  return el("div", { class: "carte croise" }, lecture, table);
}

/* --- Les graphiques et les matchs -------------------------------------------------------------------------------- */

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
  const moi = monCamp(donneesTournoi(t.id));
  const score = (nom, autre) => {
    const m = matchs.find(x => (x.a === nom && x.b === autre) || (x.a === autre && x.b === nom));
    if (!m?.manches.length) return el("td", { "aria-label": "pas joué", "data-lecture": `${nom} contre ${autre} : pas encore joué` }, "\u00b7");
    const cote = m.a === nom ? "a" : "b";
    const pour = m.manches.filter(c => c === cote).length, contre = m.manches.length - pour;
    const verbe = !m.vainqueur ? "contre" : m.vainqueur === cote ? "bat" : "perd contre";
    return el("td", { class: m.vainqueur === cote ? "gagne" : m.vainqueur ? "perdu" : "", "data-lecture": `${nom} ${verbe} ${autre}, ${pour}-${contre}${m.vainqueur ? "" : ", en cours"}` }, `${pour}-${contre}`);
  };
  return tableauCroise(t.id, el("tr", {}, el("td", {}), joueurs.map(n => el("th", { scope: "col" }, pion(n, joueurs)))),
    joueurs.map(n => el("tr", { class: n === moi ? "moi" : "" }, el("th", { scope: "row" }, pion(n, joueurs)),
      joueurs.map(autre => autre === n ? el("td", { class: "soi" }) : score(n, autre)))), joueurs.length);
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

/* --- Tous contre tous : les matchs, le tableau, le classement, les rondes ------------------------------------------------- */

function pagesRondes(t) {
  const { tirage, matchs, classement, joueurs } = donneesTournoi(t.id);
  const moi = monCamp(donneesTournoi(t.id));
  if (!tirage) return [];
  const joues = matchs.filter(m => m.vainqueur).length;
  const choisi = [suivi, moi].find(n => joueurs.includes(n)) || classement[0].nom;
  const rondes = [...new Set(matchs.map(m => m.ronde))];
  const liste = l => el("div", { class: "liste-groupee" }, l.map(m => ligneMatch(m)));
  // Sans aucun perso noté, rien ne dit que les images existent : on l'explique.
  const sansPerso = !matchs.some(m => persosNotes(m, "a").length || persosNotes(m, "b").length) && el("p", { class: "doux petit note" },
    (t.taille_equipe ? "Le perso" : "L'image du perso") + " de chacun s'affichera à côté de ses manches, dès que le staff l'aura choisi en saisissant le match.");
  return [
    ["matchs", "Matchs", () => {
      const enCours = matchs.filter(m => m.manches.length && !m.vainqueur);
      const prochains = aSuivre(matchs, enCours);
      const miens = matchs.filter(m => !m.vainqueur && [m.a, m.b].includes(moi) && !enCours.includes(m) && !prochains.includes(m));
      const derniers = finis(matchs).reverse().slice(0, 3);
      return [
        avancement(joues, matchs.length, "matchs joués"), sansPerso,
        enCours.length > 0 && [el("h2", {}, "En cours"), liste(enCours)],
        prochains.length > 0 && [el("h2", {}, "À suivre"), liste(prochains)],
        miens.length > 0 && [el("h2", {}, "Mes prochains matchs"), liste(miens.slice(0, 3))],
        derniers.length > 0 && [el("h2", {}, "Derniers résultats"), liste(derniers)],
        lienRevoir(t),
      ];
    }],
    ["tableau", "Tableau", () => [
      el("h2", {}, "Qui a battu qui"), croise(t, classement.map(l => l.nom), matchs),
      el("p", { class: "doux petit note" }, "Les manches de la ligne contre la colonne. En couleur : la ligne a gagné le match. Un point au milieu : pas encore joué."),
    ]],
    ["classement", "Classement", () => {
      const joueur = el("select", { "aria-label": t.taille_equipe ? "Équipe suivie" : "Joueur suivi" }, classement.map(l => el("option", { value: l.nom, selected: l.nom === choisi }, l.nom)));
      joueur.onchange = () => { suivi = joueur.value; afficher(); };
      return [
        barres(classement, l => `${pluriel(l.victoires, "victoire")}, ${pluriel(l.defaites, "défaite")}${l.valeur !== 1 ? ` · vaut ${pluriel(l.valeur, "point")}` : ""}`),
        joues > 0 && [el("h2", {}, "La course aux points"),
          el("div", { class: "liste-groupee" }, el("label", { class: "ligne" }, el("span", { class: "ligne-texte" }, "Suivre"), joueur)),
          course(classement, matchs, choisi)],
      ];
    }],
    ["tous", "Rondes", () => [sansPerso, ...rondes.flatMap(r => [el("h2", {}, `Ronde ${r}`), liste(matchs.filter(m => m.ronde === r))])]],
  ].filter(Boolean);
}

/* --- Scores : le classement, puis jeu par jeu ----------------------------------------------------------------------- */

function pagesScores(t) {
  const { classement, jeux, joueurs } = donneesTournoi(t.id);
  const faits = t.jeux.filter(j => Object.keys(jeux[j.id].resultats).length).length;
  if (!joueurs.length) return [];
  const ajustes = classement.some(l => l.ajustement);
  const detail = l => {
    const n = t.jeux.filter(j => jeux[j.id].resultats[l.nom]).length;
    return `${n} jeu${n > 1 ? "x" : ""} sur ${t.jeux.length}`;
  };
  const cellule = (j, nom) => {
    const r = jeux[j.id].resultats[nom];
    return r ? el("td", { class: r.rang <= 3 ? "rang-" + r.rang : "", "data-lecture": `${nom}, ${j.nom} : ${r.texte}, ${pluriel(r.points, "point")}` }, r.points)
      : el("td", { "aria-label": "pas joué", "data-lecture": `${nom}, ${j.nom} : pas encore joué` }, "\u00b7");
  };
  return [
    faits > 0 && ["classement", "Classement", () => [avancement(faits, t.jeux.length, "jeux commencés"), el("div", { class: "separe" }, barres(classement, detail))]],
    ["jeux", "Tableau", () => [
      tableauCroise(t.id, el("tr", {}, el("td", {}), t.jeux.map(j => el("th", { scope: "col", class: "nom-jeu" }, el("span", {}, j.nom))), ajustes && el("th", { scope: "col", class: "nom-jeu" }, el("span", {}, "Bonus"))),
        classement.map(l => el("tr", { class: l.nom === app.moi ? "moi" : "" }, el("th", { scope: "row" }, pion(l.nom, classement.map(x => x.nom))), t.jeux.map(j => cellule(j, l.nom)),
          ajustes && el("td", {}, l.ajustement ? `${l.ajustement > 0 ? "+" : "\u2212"}${Math.abs(l.ajustement)}` : ""))), t.jeux.length),
      el("p", { class: "doux petit note" }, "En couleur : les trois premiers du jeu. Un point au milieu : pas encore joué."),
      el("div", { class: "liste-groupee" }, t.jeux.map(j => el("a", { class: "ligne", href: "#tournoi-jeu/" + encodeURIComponent(j.id) },
        el("span", { class: "ligne-texte jeu-resume" }, j.nom, el("span", { class: "doux petit" }, valeurJeu(jeux[j.id]))), icone("chevron-droite")))),
    ]],
  ].filter(Boolean);
}

/* --- La page d'un tournoi ------------------------------------------------------------------------------------------- */

const pages = t => t.format === "rondes" ? pagesRondes(t) : t.format === "scores" ? pagesScores(t) : [];

/* `infos` : le bloc complet du tournoi (tournois.js). Seul tant que rien n'est joué, puis le dernier onglet. */
export function vueTournoiDirect(t, blocInfos) {
  const infos = x => [blocInfos(x), x.taille_equipe > 0 && listeEquipes(x)];
  const jouees = pages(t);
  const saisir = estStaff() && t.format && el("a", { class: "btn large separe", href: "#tournoi/" + t.id }, "Saisir les résultats");
  if (!jouees.length) {
    return [infos(t), t.format === "rondes" && el("p", { class: "doux petit note separe" }, `Après le tirage au sort, tu verras ici tous les matchs : les deux ${t.taille_equipe ? "équipes" : "joueurs"}, leurs manches, et ${t.taille_equipe ? "le perso" : "l'image du perso"} de chacun quand le staff l'aura choisi.`), saisir];
  }
  programmerRelecture();
  const choix = [...jouees, ["infos", "Infos", () => infos(t)]];
  const actuel = choix.find(([id]) => id === onglets[t.id]) || (avancementTournoi(t) ? choix[0] : choix.at(-1));   // rien de joué : les infos d'abord
  return [
    el("div", { class: "segments" + (choix.length > 4 ? " segments-serres" : ""), role: "radiogroup", "aria-label": "Page du tournoi" }, choix.map(([id, libelle]) => el("button", {
      type: "button", class: id === actuel[0] ? "choisi" : "", role: "radio", "aria-checked": String(id === actuel[0]), onclick: () => { onglets[t.id] = id; afficher(); } }, libelle))),
    actuel[2](),
    actuel[0] !== "infos" && el("p", { class: "doux petit note" }, `Mis à jour à ${new Date().toLocaleTimeString("fr-FR")}, puis toutes les 10 secondes.`),
    saisir,
  ];
}

/* Où en est un tournoi, en quelques mots ; vide tant que rien n'est tiré ni joué. */
export function avancementTournoi(t) {
  const d = t.format && donneesTournoi(t.id);
  if (!d) return "";
  if (t.format === "rondes") {
    if (!d.tirage) return "";
    const joues = d.matchs.filter(m => m.vainqueur).length, enCours = d.matchs.filter(m => m.manches.length && !m.vainqueur).length;
    return enCours ? `${pluriel(enCours, "match")} en cours` : `${pluriel(joues, "match")} sur ${d.matchs.length}${joues ? `, ${d.classement[0].nom} en tête` : ""}`;
  }
  const faits = t.jeux.some(j => Object.keys(d.jeux[j.id].resultats).length);
  return faits && d.classement.length ? `${d.classement[0].nom} en tête` : "";
}
