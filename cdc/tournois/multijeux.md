<!-- nav -->
[Précédent : Dragon Ball](../tournois/dragon-ball.md) · [Menu](../README.md#les-pages)
<!-- /nav -->

# Tournois > Multijeux

D'après les demandes de Pestolax (Discord, 10/12/2026). Ce qui est marqué **(choix)** n'y figure pas : c'est une décision à confirmer.

## But
<!-- À quoi sert la page, en une ou deux phrases. -->
- Ajouter des jeux, saisir ce qui s'y passe, et tenir le classement général tout seul. C'est la page du staff ; les ploucs suivent le tournoi dans [En direct](en-direct.md).

## Qui voit, qui agit
<!-- Plouc, staff, ou seulement la personne concernée. -->
- **Chaque plouc** voit les résultats de chaque jeu, depuis [En direct](en-direct.md).
- **Le staff** ajoute, modifie et retire des jeux, saisit les résultats, les matchs et les équipes, et ajoute ou retire des points. La page est dans le groupe Staff du menu.

## Écran
<!-- Ce qu'on voit, de haut en bas. Un croquis ASCII est bienvenu. -->
1. **Les jeux** : combien y ont joué et ce que gagne le 1er. Toucher un jeu ouvre sa page. Dessous, « Ajouter un jeu », puis les jeux retirés.
2. **Le classement**, du plus au moins de points. Le staff a un bouton + et un bouton − devant chaque joueur ; les points ajoutés ou retirés à la main sont indiqués sous le total.
3. **La page d'un jeu à score** : ce qui gagne (le plus bas ou le plus haut), puis chaque joueur avec son résultat, son rang et ses points. Le staff a une case à remplir par joueur.
4. **La page d'un jeu en matchs** : « Noter un match » (staff), le classement (victoires, défaites, Elo, points), les équipes s'il y en a, et les matchs, le dernier en premier.

```
┌───────────────────────────────────────────┐
│ JEUX                                      │
│ Delta                                   > │
│ BASED                                   > │
├───────────────────────────────────────────┤
│          Rang  Joueur                Pts  │
│ [+] [−]  1     Josh                   7   │
│ [+] [−]  2     Elvis                  5   │
└───────────────────────────────────────────┘
```

## Actions
<!-- Chaque bouton ou saisie, et ce qui se passe ensuite. -->
- **Remplir une case** (staff) : enregistrée en quittant la case. La vider retire le résultat.
- **Le plus bas / Le plus haut** (staff) : les points du jeu sont recalculés aussitôt.
- **Ajouter un jeu** (staff) : son nom, comment on y joue (score le plus haut, score ou temps le plus bas, un contre un, par équipe), un lien Steam facultatif.
- **Retirer le jeu** (staff) : ses points ne comptent plus, ses résultats sont gardés. « Remettre » le fait revenir. Un jeu ajouté et jamais joué disparaît pour de bon.
- **Noter un match** (staff) : qui a gagné, qui a perdu. Toucher un match le corrige ou le supprime.
- **Ajouter une équipe** (staff) : ses membres, et un nom facultatif. Chaque jeu a ses propres équipes.
- **+ et −** (staff) : un point de plus ou de moins au classement général.

## Données
<!-- Ce qui est enregistré, et d'où viennent les données lues ailleurs. -->
- `data/tournois.json` : les jeux ajoutés, modifiés ou retirés, les équipes et les matchs dans l'ordre joué ; pour chaque jeu, ce qui gagne et les résultats ; les points ajoutés à la main. Les points des jeux ne sont pas enregistrés, ils se recalculent.
- `reglages/tournois.json` : `format` (`scores`) et les jeux de départ. L'`id` d'un jeu ne doit plus changer une fois des résultats saisis.
- Les joueurs sont les inscrits de la page Inscription.

## Règles et calculs
<!-- Formules, répartitions, valeurs par défaut. -->
- **Points par jeu** : le 1er prend autant de points que le jeu a de joueurs (8 joueurs, 8 points ; 14 joueurs, 14 points). Ensuite, un point de moins par place, jusqu'à 1 pour le dernier **(choix)**. Un joueur compte dans un jeu dès qu'il y a un résultat ou un match.
- **Un contre un** : chaque joueur a une note Elo propre au jeu, qui part de 1000 et bouge de 32 points au plus par match **(choix)**. Le perdant perd ce que le gagnant prend, et battre plus fort que soi rapporte plus. Les matchs comptent dans l'ordre où ils sont notés. Le classement du jeu suit cette note.
- **Par équipe** : la note est celle de l'équipe. Chaque membre prend les points de son équipe **(choix)**, et on compte les personnes, pas les équipes **(choix)**.
- **Ce qui gagne** : la valeur la plus basse par défaut, ou la plus haute au choix du staff, jeu par jeu.
- **Un résultat** est un temps (« 1:23,45 », « 1:02:03 ») ou un nombre (« 12500 »). Un nombre seul se compare à un temps comme des secondes.
- **Ex æquo** : même rang et mêmes points, et le rang suivant est sauté **(choix)**. Deux premiers à 8 joueurs prennent 8 points chacun, le suivant est 3e et en prend 6.
- Les points sont provisoires tant que tout le monde n'a pas joué.

## Notifications
<!-- Qui reçoit quoi, et quand. -->
- Aucune.

## Cas limites
<!-- Ce qui doit être refusé, et les cas bizarres. -->
- Un résultat illisible (« vite », « 1:75 ») est refusé.
- Un jeu déjà joué ne change plus de façon de jouer. Deux jeux ne portent pas le même nom.
- Une équipe qui a joué ne se supprime pas avant ses matchs. Personne n'est dans deux équipes du même jeu.
- Un joueur désinscrit garde ses résultats et reste au classement.

## Questions ouvertes
<!-- Ce qui n'est pas encore tranché. -->
- **Quels jeux se gagnent au score le plus haut ?** Ils sont tous réglés sur « le plus bas » au départ, comme demandé.
- **Le barème après le 1er**, et les autres points marqués **(choix)** : à confirmer par Mathurin.
- **Combien d'essais** par joueur et par jeu, et quand s'arrête le tournoi ? L'appli garde un seul résultat par joueur et par jeu.

## Historique
- 2026-12-27 : demandé par Mathurin : ajouter des jeux depuis l'appli, trois façons de jouer (score, un contre un, par équipe), et des points qui dépendent du nombre de joueurs du jeu. Avant, un jeu rapportait 3, 2 et 1 points. Les résultats déjà saisis sont gardés, leurs points sont recalculés.

<!-- nav -->
[Menu](../README.md#les-pages) · [Suivant : Revoir les matchs](../tournois/revoir-matchs.md)
<!-- /nav -->
