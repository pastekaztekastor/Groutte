<!-- nav -->
[Précédent : Leaderboard](../tournois/leaderboard.md) · [Menu](../README.md#les-pages)
<!-- /nav -->

# Drop box > Photos et vidéos

## But
- Réunir les photos et les vidéos du séjour : chacun dépose les siennes, regarde celles des autres, et les récupère d'un coup.

## Hors périmètre
- Convertir les vidéos : le fichier est gardé tel quel. Un `.mkv` ou un `.avi` ne se lit pas sur iPhone.
- Commentaires, albums, « j'aime ».

## Qui voit, qui agit
- **Chaque plouc** voit tout, envoie les siennes et efface les siennes.
- **Le staff** peut effacer n'importe laquelle (noté dans le journal).

## Écran
1. **Photos et vidéos** (`#photos`) : « Ajouter mes photos et vidéos », puis trois blocs (Tout voir, Télécharger, Les miennes) et les six dernières. Pendant un envoi, sa progression est tout en haut.
2. **Toutes les photos** (`#photos/tout`) : une grille, un filtre par personne, 60 à la fois. Toucher ouvre en plein écran ; une vidéo se lit sur place.
3. **Ce que j'ai envoyé** (`#photos/miennes`).
4. **Tout télécharger** (`#photos/telecharger`) : une archive, ou plusieurs parties de 2 Go au plus.

## Données
- `data/depot.json` : la liste. Les fichiers sont dans `depot/`, à côté de `data/` : une sauvegarde de `data/` ne les contient pas.
- L'image légère de la grille est faite par l'appareil qui envoie.

## Règles et calculs
- Pas de limite de taille, tout est hébergé (un garde-fou technique à 200 Go par fichier).
- L'envoi se fait par morceaux et reprend là où il s'est arrêté s'il est coupé : tout seul si l'appli est restée ouverte, sinon en choisissant de nouveau le même fichier. Un envoi abandonné s'efface après 30 jours.
- Le même fichier envoyé deux fois par la même personne n'est gardé qu'une fois.
- Chaque fichier garde le nom de la personne qui l'a envoyé.
- « Tout télécharger » ne récupère que ce que je n'ai pas envoyé moi-même, rangé en un dossier par personne.
- Les plus récentes d'abord, d'après la date du fichier : c'est celle de la prise de vue, sauf quand le téléphone ne la donne pas.

## Notifications
- Aucune : quinze personnes qui déposent des centaines de photos feraient trop de bruit.

## Cas limites
- Plus de place sur le serveur : l'envoi s'arrête avec un message, ce qui est arrivé est gardé.
- Autre chose qu'une photo ou une vidéo : refusé.
- L'adresse d'un fichier contient une clé secrète : quelqu'un à qui on la copie peut l'ouvrir sans compte, comme les images du forum.
- À la salle, sans internet : rien ne s'affiche, les fichiers restent sur le site.

<!-- nav -->
[Menu](../README.md#les-pages) · [Suivant : Fichiers du staff](../dropbox/fichiers-staff.md)
<!-- /nav -->
