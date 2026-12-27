<!-- nav -->
[Précédent : Site et salle](../staff/site-et-salle.md) · [Menu](../README.md#les-pages)
<!-- /nav -->

# Staff > Site et salle : exporter et charger la base

## But
- La salle des fêtes n'a pas internet. Un serveur local (une Raspberry Pi) y fait tourner l'appli, avec sa propre copie des données.
- Le staff transporte les données d'un serveur à l'autre, dans un fichier, dans les deux sens.

## Périmètre
- Exporter la base, la charger sur l'autre serveur, revenir en arrière.

## Hors périmètre
- Ce que chaque serveur possède et peut modifier : c'est la répartition (`serveur/repartition.py`).
- Ce que les téléphones apportent tout seuls à la salle : [Mise à jour par les téléphones](relais.md). Le premier chargement se fait toujours ici, à la main.

## Qui voit, qui agit
- **Le staff seul.**

## Écran
1. **Exporter la base** : un bouton, qui télécharge un fichier `.zip`. Un avertissement dit ce qu'il contient.
2. **Charger une base** : le dernier chargement (quand, par qui, export du combien), et le choix du fichier. À la salle, une case « Tout remplacer ».
3. **Revenir en arrière** : les 5 dernières sauvegardes.

## Actions
- **Exporter** : le fichier se prépare, puis se télécharge. Sur téléphone, un second toucher sur « Enregistrer l'export de 21 h 08 » peut être nécessaire.
- **Choisir le fichier** : il est envoyé et contrôlé en entier. Une fenêtre dit d'où il vient, de quand il date et ce qui va changer (ajouts, modifiés, retirés). **Rien ne change avant « Charger ».**
- **Revenir** : remet les données d'une sauvegarde, après confirmation. L'état actuel est sauvegardé avant.
- L'export, le chargement et le retour sont notés dans le journal du staff.

## Données
**Dans le fichier du site** : les comptes (avec l'empreinte des codes), les fiches (téléphone, allergies, moyens de paiement), l'argent, le séjour, les repas, les tournois, le forum, les annonces, et les photos que ces données citent (tickets compris).

**Dans le fichier de la salle** : seulement ce que la salle possède.

**Jamais dans le fichier** : les connexions des appareils, les abonnements aux notifications, les clés des LLM et du serveur.

> Un code n'a que 4 chiffres : son empreinte se retrouve en essayant les 10 000. Le fichier du site se garde donc comme un secret, et s'efface après usage.

**Sur chaque serveur** : `data/echange.json` (son identité et le numéro de son dernier export), `data/import.json` (le dernier chargement), `data/echange/` (fichiers de passage, effacés à l'échange suivant s'ils ont plus d'une heure, et sauvegardes).

## Règles et calculs
- **Un chargement ne remplace que ce que l'autre serveur possède.** Exceptions, à la salle seulement : le premier chargement, un fichier venu d'un autre site que le précédent, et « Tout remplacer ». Le site, lui, ne se remplace jamais en entier.
- **Tout passe ou rien ne change** : une sauvegarde est faite, les données sont écrites, puis l'appli est recalculée pour chaque compte. À la moindre erreur, la sauvegarde revient. Pareil au redémarrage si le serveur a été débranché en pleine écriture.
- **Les 10 dernières sauvegardes sont gardées.** Elles ne contiennent pas les photos : un chargement en ajoute, sans jamais en supprimer.
- **« Plus ancien » se juge au numéro d'export**, pas à la date : sans internet, l'horloge de la salle peut se tromper.
- **Le premier chargement à la salle déconnecte tous les autres appareils** : avant lui, les comptes de départ ont un code connu de tous.

## Notifications
- Aucune.

## Cas limites
- **Refusé** : un fichier abîmé ou incomplet, d'une autre version de l'appli, du mauvais sens, ou une base de salle qui n'est pas partie de ce site (un essai fait avec le site de test n'entre pas en production).
- **Refusé** : des données où celui qui charge n'est pas staff (il s'enfermerait dehors).
- **Déjà chargé, ou plus ancien que le dernier** : un avertissement, et une confirmation.
- **Un envoi coupé** : on recommence, rien n'a changé.
- **Plus de 1 Go** : refusé.

## Critères d'acceptation
- [ ] Un export du site se charge à la salle, photos comprises, et la salle affiche sa date.
- [ ] Ce qui est saisi à la salle revient sur le site, sans toucher au reste.
- [ ] Un fichier refusé ne change rien.
- [ ] Un retour en arrière remet l'état d'avant le chargement.

## Questions ouvertes
- Faut-il protéger le fichier par un mot de passe ?

## Historique
- 24/12/2026 : première version.

<!-- nav -->
[Menu](../README.md#les-pages) · [Suivant : Mise à jour par les téléphones](../staff/relais.md)
<!-- /nav -->
