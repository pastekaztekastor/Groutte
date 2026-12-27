<!-- nav -->
[Précédent : En direct](../tournois/en-direct.md) · [Menu](../README.md#les-pages)
<!-- /nav -->

# Tournois > Guilty Gear

D'après les demandes de Pestolax (Discord, 10 et 11/12/2026). Ce qui est marqué **(choix)** n'y figure pas : c'est une décision à confirmer.

## But
<!-- À quoi sert la page, en une ou deux phrases. -->
- La page du staff pour tenir le tournoi Guilty Gear : le tirage, les matchs et le classement. Les ploucs le suivent dans [En direct](en-direct.md).

## Qui voit, qui agit
<!-- Plouc, staff, ou seulement la personne concernée. -->
- **Le staff seul** ouvre cette page, dans le groupe Staff du menu : il fait le tirage au sort, règle la valeur des joueurs et saisit les matchs.
- **Un plouc** qui en suit le lien arrive sur [En direct](en-direct.md).

## Écran
<!-- Ce qu'on voit, de haut en bas. Un croquis ASCII est bienvenu. -->
1. **Le classement** : le rang, le joueur, ses victoires (W), ses défaites (L) et ses points. La valeur d'un joueur s'affiche sous son nom quand elle n'est pas de 1.
2. **Les rondes** : une ligne par ronde, avec le nombre de matchs joués. Toucher une ronde ouvre sa page.
3. **Pour le staff** : « Perso préféré des joueurs », « Régler la valeur des joueurs » et « Refaire le tirage au sort ».
4. **La page d'une ronde** : ses rencontres, avec les deux noms, l'image du perso joué par chacun, et ses manches gagnées (W) et perdues (L), dans l'ordre. À un nombre impair de joueurs, celui qui ne joue pas la ronde est indiqué.

```
┌───────────────────────────────────────────┐
│ Rang  Joueur                  W   L   Pts │
│ 1     Elvis                   1   0    2  │
│ 2     Josh (vaut 2 points)    0   1    0  │
├───────────────────────────────────────────┤
│ Ronde 1                       terminée  > │
│ Ronde 2                 1 sur 4 matchs  > │
└───────────────────────────────────────────┘

Ronde 1 :
┌───────────────────────────────────────────┐
│            Josh   vs   Elvis              │
│     W L L L [img]      [img] L W W W      │
└───────────────────────────────────────────┘
```

## Actions
<!-- Chaque bouton ou saisie, et ce qui se passe ensuite. -->
- **Tirer les rencontres au sort** (staff) : mélange les inscrits et crée toutes les rencontres. Le refaire efface les résultats, après une confirmation.
- **Régler la valeur des joueurs** (staff) : ce que gagne celui qui bat ce joueur, de 0 à 99.
- **Toucher un match** (staff) : noter le score final d'un coup (3-0, 3-1, 3-2), ou qui gagne chaque manche, l'une après l'autre, et choisir le perso de chacun. Un match en cours s'enregistre aussi : la fenêtre et le bouton le disent, avec les manches qui manquent. À un match pas encore saisi, le perso préféré du joueur est présélectionné ; sans perso préféré, c'est le dernier qu'il a joué **(choix)**.
- **Perso préféré des joueurs** (staff) : un perso par joueur, ou aucun. On peut le changer à tout moment : les matchs déjà saisis ne changent pas.

## Données
<!-- Ce qui est enregistré, et d'où viennent les données lues ailleurs. -->
- `data/tournois.json` : l'ordre du tirage, la valeur et le perso préféré des joueurs, et pour chaque match la ronde, les joueurs, les manches dans l'ordre, les persos et l'heure de fin.
- `reglages/tournois.json` : `format` (`rondes`) et `manches_gagnantes` (3).
- `reglages/persos.json` : les persos. Leurs images sont dans `static/icones/persos/` ; sans image, la page montre le début du nom.
- Les joueurs sont les inscrits de la page Inscription.

## Règles et calculs
<!-- Formules, répartitions, valeurs par défaut. -->
- **Tous contre tous** (*round robin*) : chaque joueur affronte une fois chacun des autres. À n joueurs, cela fait n × (n − 1) / 2 matchs : 21 à 7 joueurs, 28 à 8.
- **Premier à 3 manches** (*FT3*) : le match s'arrête dès qu'un joueur a gagné 3 manches.
- **Points** : battre un joueur rapporte sa valeur, 1 par défaut.
- **Classement** : par points, puis par victoires **(choix)**. La demande dit « en ordre de la quantité de win » ; tant que tout le monde vaut 1, c'est le même ordre. À égalité sur les deux, même rang **(choix)**.
- Un match pas terminé ne compte pas.

## Notifications
<!-- Qui reçoit quoi, et quand. -->
- Au tirage au sort, tous les joueurs (catégorie Tournois).

## Cas limites
<!-- Ce qui doit être refusé, et les cas bizarres. -->
- Moins de deux inscrits : pas de tirage.
- Une inscription après le tirage : le staff voit qui n'a pas de match, et peut refaire le tirage.
- Une désinscription après le tirage : ses matchs restent.

## Questions ouvertes
<!-- Ce qui n'est pas encore tranché. -->
- **8 joueurs, 24 ou 28 matchs ?** Pestolax annonce 24 matchs, mais tous contre tous en fait 28. L'appli en crée 28.
- **Le classement** suit-il les points ou le nombre de victoires, quand quelqu'un vaut plus de 1 ?
- **En cas d'égalité pour la première place**, faut-il un match de départage ?

## Historique
- 2026-12-24 : Mathurin avait noté une seule manche par match, en croyant noter le résultat : les boutons disaient « Josh gagne ». Ils disent « Manche pour Josh », le score final se note d'un coup (sans ordre des manches, donc affiché en chiffres), et un match en cours est signalé partout.
- 2026-12-24 : demandé par Mathurin : un perso préféré par joueur, présélectionné à la saisie. Il se règle et s'affiche dans la page du staff ; la page de tous ne montre que les persos notés dans un match.

<!-- nav -->
[Menu](../README.md#les-pages) · [Suivant : Dragon Ball](../tournois/dragon-ball.md)
<!-- /nav -->
