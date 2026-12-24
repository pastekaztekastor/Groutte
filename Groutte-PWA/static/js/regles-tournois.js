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

/* Un résultat par jeu : [[titre, texte]]. */
function reglesScores(t, d) {
  const hauts = t.jeux.filter(j => d.jeux[j.id].sens === "haut").map(j => j.nom);
  const bas = t.jeux.filter(j => d.jeux[j.id].sens !== "haut").map(j => j.nom);
  return [
    ["Quand tu veux", `Il y a ${t.jeux.length} jeu${t.jeux.length > 1 ? "x" : ""}, à faire dans l'ordre que tu veux. Tu as un résultat par jeu : un temps ou un score.`],
    ["Les points", "À chaque jeu, le 1er prend 3 points, le 2e en prend 2 et le 3e en prend 1. Les suivants n'en ont pas. Ces points peuvent changer tant que tout le monde n'a pas joué."],
    ["Qui gagne un jeu", [bas.length && `Le résultat le plus bas : ${enumerer(bas)}.`, hauts.length && `Le résultat le plus haut : ${enumerer(hauts)}.`].filter(Boolean).join(" ")],
    ["À égalité", "Vous avez le même rang et les mêmes points, et le rang suivant est sauté : après deux premiers, on est 3e."],
    ["Le classement", "Le total de tes points sur tous les jeux. Le staff peut en ajouter ou en retirer à la main."],
  ];
}

export function vueRegles(t) {
  const d = t.format && donneesTournoi(t.id);
  if (!d) return el("p", { class: "doux" }, "Le déroulement de ce tournoi reste à venir.");
  return [
    el("div", { class: "carte tournoi" }, (t.format === "rondes" ? reglesRondes : reglesScores)(t, d).map(([titre, texte]) => [el("h4", {}, titre), el("p", {}, texte)])),
    el("p", { class: "doux petit note" }, "Le staff saisit les résultats, tu les suis en direct dans l'appli."),
  ];
}
