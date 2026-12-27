<!-- nav -->
[Précédent : Messages](../communaute/messages.md) · [Menu](../README.md#les-pages)
<!-- /nav -->

# Tournois > En direct

Demandée par Mathurin le 24/12/2026 : une page avec des graphiques pour suivre les tournois en direct, à côté des pages de saisie du staff. Le choix des graphiques n'était pas précisé : il est à confirmer.

> **En direct et Inscription sont réunis dans Tournois** (`#tournois`, 24/12/2026).

## But
<!-- À quoi sert la page, en une ou deux phrases. -->
- Suivre les tournois pendant qu'ils se jouent, sur son téléphone ou sur un grand écran dans la salle.

## Qui voit, qui agit
<!-- Plouc, staff, ou seulement la personne concernée. -->
- **Tout le monde** voit la même page. Rien ne s'y saisit.
- **Le staff** a en plus un bouton vers la saisie de chaque tournoi.

## Écran
<!-- Ce qu'on voit, de haut en bas. Un croquis ASCII est bienvenu. -->
**Guilty Gear**
1. L'avancement : les matchs joués sur le total.
2. Les matchs en cours, puis les deux prochains.
3. Le classement en barres.
4. **La course aux points** : le total de chaque joueur après chaque match. Un joueur est en couleur, les autres en gris.
5. **Qui a battu qui** : le score de chaque joueur contre chaque autre.
6. Toutes les rencontres, ronde par ronde, repliées.

**Multijeux**
1. L'avancement : les jeux commencés sur le total.
2. Le classement en barres.
3. **Les points jeu par jeu** : un tableau joueurs × jeux, les trois premiers de chaque jeu en couleur.
4. Les jeux, avec un lien vers leurs résultats.

## Actions
<!-- Chaque bouton ou saisie, et ce qui se passe ensuite. -->
- **Toucher un joueur** du classement Guilty Gear : sa course passe en couleur. Au départ, c'est la mienne si je joue, sinon celle du premier.
- **Glisser sur la course aux points** : relire les points et le match à ce moment-là.

## Données
<!-- Ce qui est enregistré, et d'où viennent les données lues ailleurs. -->
- Rien n'est enregistré ici. Tout vient des pages [Guilty Gear](guilty-gear.md) et [Multijeux](multijeux.md).

## Règles et calculs
<!-- Formules, répartitions, valeurs par défaut. -->
- La page se relit toute seule **toutes les 10 secondes** tant qu'elle est affichée (30 secondes ailleurs dans l'appli).
- La course suit l'ordre où les matchs se sont terminés. Corriger un match ne change pas sa place.
- Si la valeur d'un joueur change en cours de tournoi, toute la course est recalculée avec la nouvelle.
- Les deux prochains matchs suivent l'ordre des rondes, sans joueur déjà en train de jouer.

## Notifications
<!-- Qui reçoit quoi, et quand. -->
- Aucune. Celle du tirage au sort ouvre cette page.

## Cas limites
<!-- Ce qui doit être refusé, et les cas bizarres. -->
- Avant le tirage au sort, ou sans aucun résultat : une phrase remplace les graphiques.
- Sans réseau : la page garde les derniers résultats reçus, avec l'heure de leur mise à jour.

## Questions ouvertes
<!-- Ce qui n'est pas encore tranché. -->
- Aucune.

## Historique

Les changements de cette fiche après sa première version, datés (documentation vivante).

- 2026-12-24 : `#tournois` montre un tournoi par carte : où il en est, qui est inscrit, « Je m'inscris ». La page d'un tournoi (`#tournois/<id>`) range l'écran ci-dessous en onglets : Matchs, Classement, Graphiques, Rondes, Infos. Avant le tirage, elle montre les infos.
- 2026-12-24 : demandé par Mathurin : le tableau du tournoi (qui a battu qui, ou les points par jeu) a son onglet « Tableau », ouvert à tout le monde, inscrit ou non : dès le tirage pour Guilty Gear, dès le premier inscrit pour le Multijeux (grille vide). La course aux points passe sous le classement ; l'onglet Graphiques disparaît.
- 2026-12-24 : Mathurin ne trouvait pas les images des persos : elles n'existent qu'une fois un perso choisi par le staff dans un match. La page le dit tant qu'il n'y en a aucun, avant et après le tirage, et l'onglet Matchs montre aussi les trois derniers résultats.
- 2026-12-24 : demandé par Mathurin : le tableau tient en entier sur un téléphone, avec les photos sans les noms ; toucher une photo ou une case dit de qui il s'agit. Sur ordinateur, il prend toute la largeur, avec les noms. Même mise en forme pour le Multijeux.
- 2026-12-24 : un match commencé mais pas terminé porte la mention « en cours ».

<!-- nav -->
[Menu](../README.md#les-pages) · [Suivant : Guilty Gear](../tournois/guilty-gear.md)
<!-- /nav -->
