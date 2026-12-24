<!-- nav -->
[Précédent : Exporter et charger la base](../staff/echange-base.md) · [Menu](../README.md#les-pages)
<!-- /nav -->

# Staff > Hors ligne


## But
- Se servir de l'appli au gîte et à la salle, où il n'y a pas d'internet et où la 4G est trop faible.
- Une Raspberry Pi 3B, qu'on branche et qui démarre seule, sert l'appli à la même adresse que le site.

## Périmètre
- La carte SD de la Raspberry : le système, le Wi-Fi, l'adresse, le certificat, l'heure, les coupures de courant, le SSH.

## Hors périmètre
- Le partage des données entre le site et la salle : [Site et salle](site-et-salle.md) ; leur transport : [Exporter et charger la base](echange-base.md).
- Un accès à internet pour les ploucs : la Raspberry ne sert que l'appli.

## Qui voit, qui agit
- Les ploucs : le même écran que d'habitude, avec la date des données.
- Mathurin : fabrique la carte, la branche, et peut s'y connecter en SSH avec sa clé.

## Écran
- Aucune page. Le mode d'emploi, à copier sur son téléphone avant de partir, est dans [raspberry/README.md](../../raspberry/README.md).

## Actions
- **L'heure** : quand un staff ouvre l'appli à la salle, la page donne en silence l'heure de son téléphone à la Raspberry, au plus toutes les 5 minutes.

## Données
- Les mêmes que le site, dans `/srv/groutte/app/data` sur la carte. Une copie toutes les 10 minutes si quelque chose a changé, les 150 dernières gardées.

## Règles et calculs
- **Wi-Fi** : la Raspberry crée le sien. Une box dont le DHCP est coupé, branchée par câble, sert plus de téléphones, sans réglage sur la Raspberry.
- **L'heure n'avance que vers l'avant**, de 60 jours au plus, et seulement si internet ne l'a pas déjà donnée.
- **Aucun secret dans le dépôt** ni dans l'image générique : le Wi-Fi, la clé SSH et le certificat s'ajoutent sur le PC.

## Notifications
- Aucune ne part de la salle : tout arrive dans Quoi de neuf.

## Cas limites
- **Courant coupé** : tout revient seul. Un fichier de données illisible : la dernière bonne copie revient en entier.
- **Le DHCP de la box est resté allumé** : les téléphones ne trouvent pas l'appli par la box. `groutte-etat` le dit, et le Wi-Fi de la Raspberry marche toujours.
- **La 4G** : un téléphone qui la préfère au Wi-Fi tombe sur le vrai site. D'où le mode avion, Wi-Fi rallumé.
- **Un téléphone de staff à la mauvaise heure**, en avance, avance aussi la Raspberry.

## Critères d'acceptation
- [ ] Branchée sans rien d'autre, la Raspberry sert l'appli en moins de cinq minutes.
- [ ] Un iPhone et un Android ouvrent l'appli déjà installée, sans alerte de certificat.
- [ ] Après une coupure brutale, tout revient sans intervention.
- [ ] Quinze appareils connectés en même temps, par la box.

## Questions ouvertes
- Combien de téléphones le Wi-Fi intégré de la 3B accepte-t-il vraiment ?

## Historique
- 24/12/2026 : première version.

<!-- nav -->
[Menu](../README.md#les-pages) · [Suivant : Flux](../budget/flux.md)
<!-- /nav -->
