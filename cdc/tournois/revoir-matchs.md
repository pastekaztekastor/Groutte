<!-- nav -->
[Précédent : Multijeux](../tournois/multijeux.md) · [Menu](../README.md#les-pages)
<!-- /nav -->

# Tournois > Revoir les matchs

Demandée par Mathurin le 01/01/2027 : les tournois ont été castés, on doit pouvoir revoir les matchs. Les vidéos sont des fichiers sur disque. Ce qui est marqué **(choix)** est à confirmer.

## But
- Retrouver la vidéo d'un match, et l'ouvrir au moment où il commence.

## Qui voit, qui agit
- **Tout le monde** regarde, réagit et commente (sauf un compte muet).
- **Le staff** dit quelle vidéo va avec quel match, et où il y commence.

## Écran
1. **La page d'un tournoi** : « Revoir » sous le « vs » d'un match filmé, dans les onglets Matchs et Rondes. Sous les derniers résultats, le bouton « Revoir les matchs ».
2. **Revoir les matchs** (`#tournoi-revoir/<id>`), de haut en bas :
   - la vidéo, qui reste en haut quand on fait défiler la page ; tous les combats s'y suivent, d'un fichier au suivant ;
   - la frise des combats, qui défile de côté : l'heure dans la vidéo, les deux joueurs, le nombre de commentaires. Le combat en cours est en couleur. Elle ne dit pas qui gagne **(choix)** ;
   - les réactions et les commentaires du combat en cours, dans l'ordre de la vidéo ;
   - la zone pour commenter, collée en bas.

```
┌──────────────────────────┐
│          vidéo           │
├──────────────────────────┤
│ ●────────●────────○────  │
│ 0:00     4:12     9:30   │
│ Elvis    Josh     Zoé    │
│ Zoé      Elvis    Josh   │
├──────────────────────────┤
│ Ronde 1 · Josh vs Elvis  │
│ [XD 2] [+]               │
│ Zoé  5:02  Quel coup !   │
├──────────────────────────┤
│ Commenter ce moment... > │
└──────────────────────────┘
```
3. **Vidéos des matchs** (`#tournoi-videos/<id>`, staff, depuis la page de saisie) : tous les matchs, avec leur vidéo et leur moment de départ.

## Actions
- **Toucher « Revoir »** sur un match : la page s'ouvre sur ce combat.
- **Toucher un combat de la frise**, ou l'heure d'un commentaire : la vidéo y va. En avançant, elle change le combat affiché.
- **Réagir** : une des réactions du forum, sur le combat.
- **Commenter** : le commentaire se pose à l'instant où l'on commence à écrire, même si la vidéo continue.
- **Supprimer un commentaire** : son auteur, ou le staff, après confirmation.
- **Toucher un match** (staff) : choisir une vidéo de la dropbox du staff, avancer jusqu'au début du match, puis « Le match commence ici ». Le moment se tape aussi (1:02:03). Le match suivant propose la même vidéo, au même endroit.
- **Enlever la vidéo de ce match** (staff) : le fichier reste dans la dropbox.

## Données
- `data/rediffusions.json` : pour chaque match, le fichier de la dropbox et le moment de départ, en secondes ; puis ses réactions et ses commentaires, chacun avec son moment.
- À part de `data/tournois.json` : charger la base de la salle remplace ce fichier en entier, et garde donc les vidéos.

## Règles et calculs
- Une vidéo contient un match ou toute une soirée : plusieurs matchs peuvent partager la même.
- Rattacher une vidéo à un match la rend visible par tout le monde, en entier. Le reste de la dropbox du staff reste au staff.
- La dropbox refuse d'effacer une vidéo qui sert à un match.

## Notifications
- Une personne citée avec @ dans un commentaire : sa notification ouvre la vidéo à ce moment.
- Rien d'autre **(choix)** : ni pour une vidéo ajoutée, ni pour chaque commentaire.

## Cas limites
- Un tirage refait crée de nouveaux matchs : leurs vidéos sont à choisir de nouveau.
- Un format que le téléphone ne lit pas (`.mkv`, souvent) : la page le dit. Le fichier est à convertir en `.mp4`.

- Un match change de fichier : ses commentaires restent au même moment du match.
- 300 commentaires au plus par match, de 500 caractères.

## Questions ouvertes
- Le Multijeux n'a pas de vidéos : ses parties n'ont pas été prévues ici. A-t-il été casté ?

## Historique
- 2027-01-01 : demandé par Mathurin : sur téléphone, la vidéo de tous les matchs à la suite en haut, la frise des combats en dessous, et de quoi réagir et commenter ensemble. Remplace la liste des matchs, où chacun s'ouvrait dans une fenêtre.

<!-- nav -->
[Menu](../README.md#les-pages) · [Suivant : Jeux](../tournois/jeux.md)
<!-- /nav -->
