import { el, pluriel } from "./commun.js";
import { enumerer } from "./argent.js";
import { donneesTournoi } from "./competitions.js";

/* #tournoi-regles/<id> : comment se joue un tournoi, pour les joueurs. Écrit d'après son format et ses réglages, avec les
   mêmes chiffres que competitions.py : si le calcul des points change là-bas, changer aussi ces textes. */

/* Tous contre tous : [[titre, texte]]. */
function reglesRondes(t, d) {
  const n = d.tirage ? d.joueurs.length : t.inscrits.length;
  const matchs = d.tirage ? d.matchs.length : n * (n - 1) / 2;
  const chers = d.classement.filter(l => l.valeur !== 1).map(l => `${l.nom} (${pluriel(l.valeur, "point")})`);
  return [
    ["Tous contre tous", `Chaque joueur affronte une fois chacun des autres.${n > 1 ? ` À ${n} joueurs, ça fait ${pluriel(matchs, "match")}.` : ""} Personne n'est éliminé en route.`],
    ["Les rencontres", "Elles sont tirées au sort, puis rangées en rondes. Dans une ronde, tu joues un match au plus. Si le nombre de joueurs est impair, un joueur se repose à chaque ronde."],
    ["Un match", `Le premier à ${t.manches_gagnantes} manche${t.manches_gagnantes > 1 ? "s gagnées" : " gagnée"} remporte le match. Sous ton nom, W est une manche gagnée et L une manche perdue, dans l'ordre.`],
    ["Les points", `Battre un joueur rapporte ce qu'il vaut : 1\u00a0point${chers.length ? `, sauf ${enumerer(chers)}` : ", sauf si le staff en décide autrement pour lui"}. Une défaite ne retire rien.`],
    ["Le classement", "Par points, puis par victoires. À égalité sur les deux, vous avez le même rang."],
  ];
}

/* Pareil, entre équipes fixes : [[titre, texte]]. */
function reglesEquipes(t, d) {
  const n = d.tirage ? d.joueurs.length : d.equipes.length;
  const cheres = d.classement.filter(l => l.valeur !== 1).map(l => `${l.nom} (${pluriel(l.valeur, "point")})`);
  return [
    ["Les équipes", `Des équipes de ${t.taille_equipe}, composées par le staff parmi les inscrits : dis-lui avec qui tu veux jouer. L'équipe est fixe : elle ne change plus dès son premier match.`],
    ["Tous contre tous", `Chaque équipe affronte une fois chacune des autres.${n > 1 ? ` À ${n} équipes, ça fait ${pluriel(d.tirage ? d.matchs.length : n * (n - 1) / 2, "match")}.` : ""} Personne n'est éliminé en route.`],
    ["Les rencontres", "Elles sont tirées au sort, puis rangées en rondes. Dans une ronde, ton équipe joue un match au plus. Si le nombre d'équipes est impair, une équipe se repose à chaque ronde."],
    ["Un match", `La première équipe à ${t.manches_gagnantes} manche${t.manches_gagnantes > 1 ? "s gagnées" : " gagnée"} remporte le match. Sous son nom, W est une manche gagnée et L une manche perdue, dans l'ordre.`],
    ["Les points", `Ils vont à l'équipe. Battre une équipe rapporte ce qu'elle vaut : 1\u00a0point${cheres.length ? `, sauf ${enumerer(cheres)}` : ", sauf si le staff en décide autrement pour elle"}. Une défaite ne retire rien.`],
    ["Le classement", "Par points, puis par victoires. À égalité sur les deux, deux équipes ont le même rang."],
  ];
}

/* Plusieurs jeux, chacun à sa façon : [[titre, texte]]. */
function reglesScores(t, d) {
  const noms = garder => t.jeux.filter(garder).map(j => j.nom);
  const hauts = noms(j => j.mode === "score" && d.jeux[j.id].sens === "haut"), bas = noms(j => j.mode === "score" && d.jeux[j.id].sens !== "haut");
  const duels = noms(j => j.mode === "duel"), equipes = noms(j => j.mode === "equipe");
  return [
    ["Quand tu veux", `Il y a ${t.jeux.length} jeu${t.jeux.length > 1 ? "x" : ""}. Tu joues à ceux que tu veux, dans l'ordre que tu veux.`],
    ["Les points", "Le 1er d'un jeu prend autant de points que le jeu a de joueurs, puis c'est un point de moins par place. À 8 joueurs : 8, 7, 6, jusqu'à 1. Plus il y a de monde sur un jeu, plus il rapporte, et ça bouge tant que tout le monde n'a pas joué."],
    (hauts.length || bas.length) && ["Les jeux à score", [`Tu as un résultat par jeu : un temps ou un score.`, hauts.length && `Le plus haut gagne : ${enumerer(hauts)}.`, bas.length && `Le plus bas gagne : ${enumerer(bas)}.`].filter(Boolean).join(" ")],
    duels.length && ["Les jeux en un contre un", `${enumerer(duels)}. Chaque match a un gagnant et un perdant. Le classement du jeu suit une note, l'Elo : tout le monde part de 1000, et battre plus fort que soi rapporte plus.`],
    equipes.length && ["Les jeux par équipe", `${enumerer(equipes)}. Pareil, mais la note est celle de l'équipe. Chaque membre prend les points de son équipe, et on compte les joueurs, pas les équipes.`],
    ["À égalité", "Vous avez le même rang et les mêmes points, et le rang suivant est sauté : après deux premiers, on est 3e."],
    ["Le classement", "Le total de tes points sur tous les jeux. Le staff peut en ajouter ou en retirer à la main."],
  ].filter(Boolean);
}

export function vueRegles(t) {
  const d = t.format && donneesTournoi(t.id);
  if (!d) return el("p", { class: "doux" }, "Le déroulement de ce tournoi reste à venir.");
  return [
    el("div", { class: "carte tournoi" }, (t.format === "scores" ? reglesScores : t.taille_equipe ? reglesEquipes : reglesRondes)(t, d).map(([titre, texte]) => [el("h4", {}, titre), el("p", {}, texte)])),
    el("p", { class: "doux petit note" }, "Le staff saisit les résultats, tu les suis en direct dans l'appli."),
  ];
}
