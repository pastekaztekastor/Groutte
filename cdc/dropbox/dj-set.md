<!-- nav -->
[Précédent : Musique](../dropbox/musique.md) · [Menu](../README.md#les-pages)
<!-- /nav -->

# Souvenirs > DJ set

## But
- Revivre le DJ set du séjour : la tracklist, les vidéos, et l'enregistrement d'ambiance de la soirée.

## Périmètre
- Un seul DJ set, celui du séjour 2026-2027.
- L'envoi et le rangement des fichiers sont dans la drop box du staff ; cette page en montre quelques-uns.

## Hors périmètre
- Plusieurs DJ sets, les commentaires (le forum est là pour ça), la lecture qui continue sur les autres pages.

## Qui voit, qui agit
- **Tous les ploucs** regardent, écoutent et téléchargent.
- **Le staff** seul remplit et modifie.

## Écran
1. **DJ set** (`#djset`) : le titre, qui mixait, la date, un mot sur la soirée ; le lecteur de l'enregistrement ; un bloc Tracklist et un bloc Vidéos.
2. **Tracklist** (`#djset/tracklist`) : les morceaux dans l'ordre, avec leur heure dans l'enregistrement. Le lecteur reste en bas de l'écran, et le morceau en cours est surligné.
3. **Vidéos** (`#djset/videos`) : la liste ; en toucher une l'ouvre en plein écran, où elle se télécharge aussi.
4. **Modifier le DJ set** (`#djset/modifier`, staff) : le son, les vidéos, puis le texte et la tracklist.

L'entrée du menu est cachée aux ploucs tant que tout est vide.

## Actions
- **Toucher l'heure d'un morceau** : le lecteur y va et se lance. Sans enregistrement, l'heure s'affiche seulement.
- **Toucher le titre d'un morceau** : ouvre son lien, s'il en a un.
- **Choisir le son, ajouter ou retirer une vidéo** (staff) : enregistré tout de suite. Retirer laisse le fichier dans la drop box.
- **Enregistrer** (staff) : le texte et la tracklist, d'un bloc.

## Données
- `data/djset.json` (`serveur/djset.py`) : les textes, les morceaux, et les identifiants des fichiers de la drop box.

## Règles et calculs
- **La tracklist se colle en texte**, un morceau par ligne : `1:02:30 Artiste - Titre https://...`.
  - Seul le titre est obligatoire. Sans tiret entouré d'espaces, toute la ligne est le titre.
  - Un numéro devant (« 12. ») est retiré : le rang se compte tout seul.
  - L'heure s'écrit `4:05`, `75:10` ou `1:02:30`, comptée depuis le début de l'enregistrement d'ambiance.
- **Choisir un fichier du staff pour cette page le rend visible par tous les ploucs**, lui seul, pas le reste de son dossier.

## Notifications
- Aucune d'office. Le staff prévient avec une annonce, qui peut ouvrir cette page.

## Cas limites
- Une ligne sans titre ou avec une heure impossible : rien n'est enregistré, le message cite la ligne.
- Un fichier montré ici ne s'efface pas de la drop box : il faut d'abord le retirer du DJ set.
- Un son choisi comme vidéo, ou l'inverse : refusé.
- Pendant un partage avec la salle, le DJ set se modifie sur le site. Il ne voyage pas vers la salle, comme les fichiers qu'il montre.

## Critères d'acceptation
- [ ] Un plouc écoute l'enregistrement et saute à un morceau depuis la tracklist.
- [ ] Le son continue quand la page se redessine toute seule.
- [ ] Un plouc ne peut rien modifier, même en appelant le serveur directement.
- [ ] Un fichier du staff qui n'est pas choisi ici reste invisible aux ploucs.

## Questions ouvertes
- Le format de la tracklist fournie par le DJ n'est pas connu : un export de logiciel de mix demandera peut-être une lecture à part.

## Historique
- 01/01/2027 : première version.

<!-- nav -->
[Menu](../README.md#les-pages) · [Suivant : POV du tournoi](../dropbox/pov-tournoi.md)
<!-- /nav -->
