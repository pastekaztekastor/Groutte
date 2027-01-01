<!-- nav -->
[Précédent : Multijeux](../tournois/multijeux.md) · [Menu](../README.md#les-pages)
<!-- /nav -->

# Tournois > Revoir les matchs

Demandée par Mathurin le 01/01/2027 : les tournois ont été castés, on doit pouvoir revoir les matchs. Les vidéos sont des fichiers sur disque. Ce qui est marqué **(choix)** est à confirmer.

## But
- Retrouver la vidéo d'un match, et l'ouvrir au moment où il commence.

## Qui voit, qui agit
- **Tout le monde** regarde.
- **Le staff** dit quelle vidéo va avec quel match, et où il y commence.

## Écran
1. **La page d'un tournoi** : « Revoir » sous le « vs » d'un match filmé, dans les onglets Matchs et Rondes. Sous les derniers résultats, le bouton « Revoir les matchs ».
2. **Revoir les matchs** (`#tournoi-revoir/<id>`) : les matchs filmés, ronde par ronde, de tous ou d'un seul joueur.
3. **Vidéos des matchs** (`#tournoi-videos/<id>`, staff, depuis la page de saisie) : tous les matchs, avec leur vidéo et leur moment de départ.

## Actions
- **Toucher un match filmé** : la vidéo s'ouvre dans une fenêtre, au bon moment.
- **Toucher un match** (staff) : choisir une vidéo de la dropbox du staff, avancer jusqu'au début du match, puis « Le match commence ici ». Le moment se tape aussi (1:02:03). Le match suivant propose la même vidéo, au même endroit.
- **Enlever la vidéo de ce match** (staff) : le fichier reste dans la dropbox.

## Données
- `data/rediffusions.json` : pour chaque match, le fichier de la dropbox et le moment de départ, en secondes.
- À part de `data/tournois.json` : charger la base de la salle remplace ce fichier en entier, et garde donc les vidéos.

## Règles et calculs
- Une vidéo contient un match ou toute une soirée : plusieurs matchs peuvent partager la même.
- Rattacher une vidéo à un match la rend visible par tout le monde, en entier. Le reste de la dropbox du staff reste au staff.
- La dropbox refuse d'effacer une vidéo qui sert à un match.

## Notifications
- Aucune **(choix)** : le staff règle les matchs un par un, chacun enverrait la sienne.

## Cas limites
- Un tirage refait crée de nouveaux matchs : leurs vidéos sont à choisir de nouveau.
- Un format que le téléphone ne lit pas (`.mkv`, souvent) : la fenêtre le dit. Le fichier est à convertir en `.mp4`.

## Questions ouvertes
- Le Multijeux n'a pas de vidéos : ses parties n'ont pas été prévues ici. A-t-il été casté ?

<!-- nav -->
[Menu](../README.md#les-pages) · [Suivant : Jeux](../tournois/jeux.md)
<!-- /nav -->
