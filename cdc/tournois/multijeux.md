<!-- nav -->
[Précédent : Guilty Gear](../tournois/guilty-gear.md) · [Menu](../README.md#les-pages)
<!-- /nav -->

# Tournois > Multijeux

D'après les demandes de Pestolax (Discord, 10/12/2026). Ce qui est marqué **(choix)** n'y figure pas : c'est une décision à confirmer.

## But
<!-- À quoi sert la page, en une ou deux phrases. -->
- Saisir le résultat de chaque joueur à chaque jeu, et tenir le classement général tout seul. C'est la page du staff ; les ploucs suivent le tournoi dans [En direct](en-direct.md).

## Qui voit, qui agit
<!-- Plouc, staff, ou seulement la personne concernée. -->
- **Chaque plouc** voit les résultats de chaque jeu, depuis [En direct](en-direct.md).
- **Le staff** saisit les résultats, choisit ce qui gagne à chaque jeu, et ajoute ou retire des points. La page est dans le groupe Staff du menu.

## Écran
<!-- Ce qu'on voit, de haut en bas. Un croquis ASCII est bienvenu. -->
1. **Le classement**, du plus au moins de points. Le staff a un bouton + et un bouton − devant chaque joueur ; les points ajoutés ou retirés à la main sont indiqués sous le total.
2. **Les jeux** : toucher un jeu ouvre ses résultats.
3. **La page d'un jeu** : ce qui gagne (le plus bas ou le plus haut), puis chaque joueur avec son résultat, son rang et ses points. Le staff a une case à remplir par joueur.

```
┌───────────────────────────────────────────┐
│          Rang  Joueur                Pts  │
│ [+] [−]  1     Josh                   7   │
│ [+] [−]  2     Elvis                  5   │
├───────────────────────────────────────────┤
│ JEUX                                      │
│ Delta                                   > │
│ BASED                                   > │
└───────────────────────────────────────────┘
```

## Actions
<!-- Chaque bouton ou saisie, et ce qui se passe ensuite. -->
- **Remplir une case** (staff) : enregistrée en quittant la case. La vider retire le résultat.
- **Le plus bas / Le plus haut** (staff) : les points du jeu sont recalculés aussitôt.
- **+ et −** (staff) : un point de plus ou de moins au classement général.

## Données
<!-- Ce qui est enregistré, et d'où viennent les données lues ailleurs. -->
- `data/tournois.json` : pour chaque jeu, ce qui gagne et les résultats ; les points ajoutés à la main. Les points des jeux ne sont pas enregistrés, ils se recalculent.
- `reglages/tournois.json` : `format` (`scores`) et la liste des jeux. L'`id` d'un jeu ne doit plus changer une fois des résultats saisis.
- Les joueurs sont les inscrits de la page Inscription.

## Règles et calculs
<!-- Formules, répartitions, valeurs par défaut. -->
- **Points par jeu** : 3 pour le 1er, 2 pour le 2e, 1 pour le 3e, 0 ensuite.
- **Ce qui gagne** : la valeur la plus basse par défaut, ou la plus haute au choix du staff, jeu par jeu.
- **Un résultat** est un temps (« 1:23,45 », « 1:02:03 ») ou un nombre (« 12500 »). Un nombre seul se compare à un temps comme des secondes.
- **Ex æquo** : même rang et mêmes points, et le rang suivant est sauté **(choix)**. Deux premiers prennent 3 points chacun, le suivant est 3e.
- Les points sont provisoires tant que tout le monde n'a pas joué.

## Notifications
<!-- Qui reçoit quoi, et quand. -->
- Aucune.

## Cas limites
<!-- Ce qui doit être refusé, et les cas bizarres. -->
- Un résultat illisible (« vite », « 1:75 ») est refusé.
- Un joueur désinscrit garde ses résultats et reste au classement.

## Questions ouvertes
<!-- Ce qui n'est pas encore tranché. -->
- **Quels jeux se gagnent au score le plus haut ?** Ils sont tous réglés sur « le plus bas » au départ, comme demandé.
- **Combien d'essais** par joueur et par jeu, et quand s'arrête le tournoi ? L'appli garde un seul résultat par joueur et par jeu.

<!-- nav -->
[Menu](../README.md#les-pages) · [Suivant : Jeux](../tournois/jeux.md)
<!-- /nav -->
