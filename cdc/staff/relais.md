<!-- nav -->
[Précédent : Exporter et charger la base](../staff/echange-base.md) · [Menu](../README.md#les-pages)
<!-- /nav -->

# Staff > Site et salle : mise à jour par les téléphones

## But
- Pendant le séjour, on va et vient entre des endroits avec et sans réseau. Les téléphones apportent à la salle les données récentes du site, sans que personne n'y pense.

## Périmètre
- Du site vers la salle. Chargement automatique, photos déjà vues, bouton pour couper.

## Hors périmètre
- Le retour des tournois vers le site : à la main, voir [Exporter et charger la base](echange-base.md).

## Qui voit, qui agit
- Tous les téléphones connectés portent les données pendant le partage. Avant qu'il démarre, seulement ceux du staff, pour essayer.
- Le staff voit l'état et peut couper, sur chaque serveur séparément.

## Écran
- Dans Site et salle, sous le partage : autorisée ou coupée, le dernier échec et sa raison, les photos pas encore arrivées, ce que porte ce téléphone.
- À la salle, un court message quand le téléphone vient de la mettre à jour.

## Actions
- **Rien à faire** : ouvrir l'appli quelques secondes avec du réseau, puis l'ouvrir sur le Wi-Fi de la salle.
- **Couper**, **Autoriser**.

## Données
- Le paquet contient la même base que l'export du site, sans les photos. Il est chiffré : le téléphone ne peut ni le lire, ni le changer.
- La clé est créée par le site. Elle arrive à la salle dans le premier export chargé à la main.
- Le cache d'affichage du téléphone ne sert pas : il ne contient que ce que son compte a le droit de voir, et son propriétaire peut le modifier. Seules les photos en viennent, reconnues à leur contenu.

## Règles et calculs
- La salle charge un paquet seulement s'il vient du même site, s'il est plus récent (au numéro, pas à la date) et si le partage est le même. Ce que la salle possède, les tournois, ne change pas.
- Une sauvegarde est faite avant. Si les données font planter l'appli, tout revient comme avant, et ce paquet n'est pas réessayé.
- Les 3 dernières sauvegardes automatiques sont gardées, à part des autres.
- Revenir en arrière à la salle coupe la mise à jour : sinon, le prochain téléphone annulerait ce retour. Une base plus récente chargée à la main la rétablit.

## Notifications
- Aucune.

## Cas limites
- **iPhone** : rien ne se passe appli fermée.
- **Un compte créé pendant le séjour** : son propre téléphone le fait connaître à la salle, avant même sa connexion.
- **Partage arrêté ou redémarré sur le site** : la salle refuse et attend un staff, pour ne pas perdre de scores.
- **Photos** : la première connexion d'un téléphone à la salle vide celles qu'il gardait. Il n'en apporte donc qu'aux passages suivants.
- **Plus de 1,5 Mo** : la base ne tient plus dans un téléphone, il reste l'export.

## Critères d'acceptation
- [x] Une donnée changée sur le site arrive à la salle par un téléphone, et les tournois saisis sur place restent.
- [x] Un paquet modifié, plus ancien ou d'un autre site ne change rien.
- [ ] Essayé avec un vrai iPhone, un vrai Android et la Raspberry.

## Questions ouvertes
- Aucune.

## Historique
- 25/12/2026 : première version.

<!-- nav -->
[Menu](../README.md#les-pages) · [Suivant : Hors ligne](../staff/hors-ligne.md)
<!-- /nav -->
