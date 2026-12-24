<!-- nav -->
[Précédent : Checklist d'avancement](../staff/checklist.md) · [Menu](../README.md#les-pages)
<!-- /nav -->

# Staff > Site et salle

## But

La salle des fêtes n'a aucun réseau : un Raspberry Pi y fait tourner sa propre copie de l'appli. Le site et la salle ne se parlent pas, la base passe de l'un à l'autre à la main. Cette page démarre et arrête le **partage** : pendant ce temps, chaque type de données se modifie d'un seul côté.

## Périmètre

Qui peut modifier quoi, le refus de l'autre côté, et la réunion des deux bases.

## Hors périmètre

- L'export et le chargement du fichier, la date des données affichée dans la salle, la bascule de l'appli d'un serveur à l'autre, la préparation de la Raspberry.

## Qui voit, qui agit

Le staff seul. Le partage se démarre et s'arrête sur le site ; dans la salle, la page se lit seulement.

## Écran

1. **Le partage** : arrêté, ou démarré (quand, par qui), et le bouton **Démarrer** ou **Arrêter**.
2. **Qui modifie quoi** : la liste ci-dessous.

En haut des autres pages, une mention dit où aller quand la page ne se modifie pas ici. Le forum n'en a pas : son aspect ne change pas, le refus suffit.

## Actions

- **Démarrer** : une fenêtre rappelle ce qui ne se modifiera plus sur le site, et nomme ceux qui ont encore un code provisoire (ils ne pourraient pas entrer dans la salle).
- **Arrêter** : le site reprend tous ses droits. La fenêtre demande si la dernière base de la salle a bien été chargée.

## Données

- `reglages/partage.json` : la répartition, un mot par type de données (« site » ou « local »).
- `data/partage.json` : le partage en cours, son identifiant, et la répartition au moment où il a démarré. Il voyage avec la base.

## Règles et calculs

Choix de Mathurin, le 24/12/2026 :

| Données                          | Se modifient  | Pourquoi                                                                          |
| -------------------------------- | ------------- | --------------------------------------------------------------------------------- |
| Tournois, inscriptions comprises | dans la salle | on y joue                                                                         |
| Dates, lits, repas, menus        | dans la salle | on y vit la journée ; les quatre vont ensemble, changer ses dates modifie le reste |
| Argent                           | sur le site   | payer et lire un ticket demandent internet                                        |
| Comptes, codes, fiches           | sur le site   | un seul endroit pour les codes                                                    |
| Forum, annonces                  | sur le site   | une annonce sans réseau ne prévient personne                                      |

- Le serveur refuse, pas seulement l'écran. Sans partage démarré, le site garde tous ses droits.
- **Du site vers la salle**, tout est pris, sauf ce que la salle possède. **De la salle vers le site**, seulement ce que la salle possède.
- Un partage arrêté par erreur reprend tel quel si ce que possède la salle n'a pas bougé sur le site. Sinon, c'est un nouveau partage, et le site refuse les fichiers de l'ancien.
- Chaque serveur garde pour lui les connexions, les notifications reçues, ce qui est lu et le journal du staff.
- Les rappels datés et les confirmations d'office des paiements ne tournent que là où l'argent se modifie.

## Notifications

Celles créées dans la salle y restent, dans Quoi de neuf : elles ne partent pas sur les téléphones et ne reviennent pas sur le site.

## Cas limites

- **Renommer un compte** : refusé des deux côtés pendant le partage, un nom est écrit partout.
- **Un code oublié dans la salle** : il ne peut pas y être remis à zéro.
- **Une inscription sur le site pendant le partage** : le compte existe dans la salle après la copie suivante. La personne ne peut pas donner ses dates avant.
- **Un retardataire** ne peut pas changer son arrivée depuis la route.
- **Les montants du site** suivent les dates et les repas de la salle seulement après une copie.
- **La salle avant son premier chargement** n'est pas bridée ; chargée sans partage démarré, elle ne modifie rien.
- **Après l'arrêt sur le site**, la salle ne le sait pas et accepte encore des saisies : elles seront refusées par le site.

## Critères d'acceptation

- [x] Une action de l'autre côté est refusée par le serveur, avec où aller.
- [x] Un aller-retour garde les tournois de la salle et l'argent du site.
- [x] Le fichier de la salle ne contient aucun code.

## Questions ouvertes

- Y a-t-il du réseau au gîte ? S'il est bon, confier les dates et les repas au site redevient intéressant : un mot à changer dans `reglages/partage.json`.

## Historique

- 24/12/2026 : première version.

<!-- nav -->
[Menu](../README.md#les-pages) · [Suivant : Exporter et charger la base](../staff/echange-base.md)
<!-- /nav -->
