<!-- nav -->
[Précédent : Guilty Gear](../tournois/guilty-gear.md) · [Menu](../README.md#les-pages)
<!-- /nav -->

# Tournois > Dragon Ball

Demandé par Mathurin le 27/12/2026 : il remplace King of Fighters et reprend le fonctionnement de [Guilty Gear](guilty-gear.md), par équipes fixes de trois, avec un score par équipe. Ce qui est marqué **(choix)** est à confirmer.

## But
<!-- À quoi sert la page, en une ou deux phrases. -->
- La page du staff pour tenir le tournoi Dragon Ball : les équipes, le tirage, les matchs et le classement. Les ploucs le suivent dans [En direct](en-direct.md).

## Qui voit, qui agit
<!-- Plouc, staff, ou seulement la personne concernée. -->
- **Le staff seul** compose les équipes, tire les rencontres et saisit les matchs.
- **Tout le monde** voit les équipes, dans les infos du tournoi.

## Écran
<!-- Ce qu'on voit, de haut en bas. Un croquis ASCII est bienvenu. -->
- Avant le tirage : les équipes, les inscrits sans équipe, puis « Tirer les rencontres au sort ».
- Ensuite, comme Guilty Gear, avec des équipes à la place des joueurs, et la liste des équipes sous les rondes. Un match montre un perso par joueur.

## Actions
<!-- Chaque bouton ou saisie, et ce qui se passe ensuite. -->
- **Ajouter une équipe**, ou en toucher une (staff) : ses trois joueurs, pris parmi les inscrits, et un nom facultatif. Sans nom, on lit ses joueurs.
- **Supprimer une équipe** (staff) : tant qu'elle n'a pas joué. Ses rencontres partent avec elle, les autres restent.
- Le reste (tirage, valeur, matchs, perso préféré) est celui de Guilty Gear. La valeur est celle d'une équipe, le perso préféré celui d'un joueur.

## Données
<!-- Ce qui est enregistré, et d'où viennent les données lues ailleurs. -->
- `data/tournois.json` : comme Guilty Gear, avec des id d'équipes à la place des noms, et les persos de chaque match par joueur.
- `reglages/tournois.json` : `taille_equipe` (3). L'`id` reste `kingoffighters`, et le rôle `tournoi-kof` : les inscriptions à King of Fighters sont donc devenues des inscriptions à Dragon Ball.
- `reglages/persos.json` : les 44 persos de Dragon Ball FighterZ, sans image.

## Règles et calculs
<!-- Formules, répartitions, valeurs par défaut. -->
- **Équipe de trois** : trois joueurs **(choix)**. Une équipe incomplète est signalée, et le tirage reste possible après confirmation.
- **Équipe fixe** : dès qu'une équipe a joué une manche, ses joueurs ne changent plus. Son nom, si.
- **Toutes les équipes se rencontrent** une fois, premier à 3 manches. À n équipes : n × (n − 1) / 2 matchs.
- **Score par équipe** : une victoire rapporte la valeur de l'équipe battue, 1 par défaut. Classement par points, puis par victoires.

## Notifications
<!-- Qui reçoit quoi, et quand. -->
- Au tirage au sort, les joueurs de toutes les équipes (catégorie Tournois).

## Cas limites
<!-- Ce qui doit être refusé, et les cas bizarres. -->
- Moins de deux équipes : pas de tirage. Quatre joueurs dans une équipe : refusé. Personne n'est dans deux équipes.
- Une équipe ajoutée après le tirage n'a pas de match : la page le dit, il faut refaire le tirage.
- Un joueur désinscrit reste dans son équipe.

## Questions ouvertes
<!-- Ce qui n'est pas encore tranché. -->
- **Le jeu** est-il bien Dragon Ball FighterZ ?

## Historique
- 2026-12-27 : créée, en remplacement de King of Fighters.

<!-- nav -->
[Menu](../README.md#les-pages) · [Suivant : Multijeux](../tournois/multijeux.md)
<!-- /nav -->
