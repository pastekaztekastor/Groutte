<!-- nav -->
[Précédent : Planning](../tournois/planning.md) · [Menu](../README.md#les-pages)
<!-- /nav -->

# Tournois > Règlements

## But
<!-- À quoi sert la page, en une ou deux phrases. -->
- Expliquer aux joueurs comment se joue chaque tournoi, en une page courte.

## Qui voit, qui agit
<!-- Plouc, staff, ou seulement la personne concernée. -->
- **Tout le monde**, inscrit ou non. Rien ne s'y saisit.

## Écran
<!-- Ce qu'on voit, de haut en bas. Un croquis ASCII est bienvenu. -->
- **« Comment ça se joue »** (`#tournoi-regles/<id>`), ouverte depuis la carte du tournoi et depuis ses infos : quelques titres, une ou deux phrases chacun.
- **Guilty Gear** : tous contre tous, les rencontres, un match, les points, le classement.
- **Multijeux** : quand jouer, les points, les jeux à score, en un contre un et par équipe, l'égalité, le classement.
- **Dragon Ball** : les équipes, puis la même chose que Guilty Gear, entre équipes.

## Actions
<!-- Chaque bouton ou saisie, et ce qui se passe ensuite. -->
- Aucune.

## Données
<!-- Ce qui est enregistré, et d'où viennent les données lues ailleurs. -->
- Les réglages du tournoi (`reglages/tournois.json`) et l'état du tournoi : le nombre de joueurs et de matchs, la valeur des joueurs, ce qui gagne à chaque jeu. Le texte suit donc ce que le staff règle.

## Règles et calculs
<!-- Formules, répartitions, valeurs par défaut. -->
- Le texte décrit ce que l'appli calcule : voir [Guilty Gear](guilty-gear.md), [Dragon Ball](dragon-ball.md) et [Multijeux](multijeux.md). Si un calcul change, changer aussi `static/js/regles-tournois.js`.

## Notifications
<!-- Qui reçoit quoi, et quand. -->
- Aucune.

## Cas limites
<!-- Ce qui doit être refusé, et les cas bizarres. -->
- Avant le tirage, le nombre de matchs est calculé d'après les inscrits.
- Pendant le guide de bienvenue, la page n'est pas proposée.

## Questions ouvertes
<!-- Ce qui n'est pas encore tranché. -->
- Les questions ouvertes de Guilty Gear, de Dragon Ball et de Multijeux : la page dit ce que l'appli fait aujourd'hui.

## Historique
- 2026-12-27 : Dragon Ball remplace King of Fighters, et a sa page.
- 2026-12-24 : créée à la demande de Mathurin, d'après les messages de Pestolax.

<!-- nav -->
[Menu](../README.md#les-pages) · [Suivant : Leaderboard](../tournois/leaderboard.md)
<!-- /nav -->
