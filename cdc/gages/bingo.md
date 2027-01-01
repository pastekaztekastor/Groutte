<!-- nav -->
[Précédent : Leaderboard](../tournois/leaderboard.md) · [Menu](../README.md#les-pages)
<!-- /nav -->

# Gages > Bingo et dead pool

D'après la demande de Mathurin du 01/01/2027. Ce qui est marqué **(choix)** n'y figure pas : c'est une décision à confirmer.

## But

- Suivre les gages et objectifs que chacun s'est fixés pour 2027, et en faire un jeu : un **bingo** (une grille de gages qui se cochent quand ils sont ratés) et une **dead pool** (un pari sur la personne qui craquera en premier).

## Périmètre

- La liste des gages, la grille de chacun, les échecs, le pari, et les réglages du staff.

## Hors périmètre

- Aucun argent : ce que gagne le bon parieur est une phrase, pas une dette dans Argent.
- L'appli ne sait pas si un objectif est réussi : un gage tient tant que le staff n'a pas noté d'échec **(choix)**.

## Qui voit, qui agit

- **Le staff** crée les gages, enregistre et annule les échecs, règle le jeu.
- **Chaque plouc**, staff compris, range les gages dans sa grille et parie.
- **Les grilles et les paris des autres sont secrets** jusqu'à la fermeture, même pour le staff, qui joue aussi **(choix)**. Le serveur ne les envoie pas.

## Écran

1. **Gages 2027** (`#gages`), le tableau de bord : ma grille en petit, mon pari, combien de gages tiennent, les grilles des autres.
2. **Ma grille** : toucher une case pour choisir son gage. Une case ratée est pleine, avec une croix ; un bingo est cerclé d'or.
3. **Dead pool** : la liste de ceux sur qui parier, puis, une fois fermée, le premier à craquer, les gagnants et tous les paris.
4. **Les gages** : les ratés, avec qui et quand, puis ceux qui tiennent.
5. **Les grilles des autres**, celles qui ont le plus de bingos d'abord.
6. **Staff > Gages 2027** (`#gages-staff`) : la taille, la date limite, ce que gagne le bon parieur, et la liste des gages.

## Actions

- **Toucher une case** : y mettre un gage, la vider, ou échanger avec un gage déjà placé ailleurs.
- **Compléter au hasard** : les gages pas encore placés vont dans les cases vides.
- **Parier** : toucher une personne ; toucher encore retire le pari.
- **Nouveau gage** (staff) : le texte, et pour qui : une personne ou tout le groupe **(choix)**.
- **Enregistrer l'échec** (staff) : le jour, et qui a craqué si c'est un gage du groupe. **Annuler l'échec** décoche la case.

## Données

- `data/gages.json` : les gages et leurs échecs, la grille et le pari de chacun, les réglages. Les bingos et les gagnants se recalculent.
- Ces données se modifient sur le site, jamais dans la salle (voir [Site et salle](../staff/site-et-salle.md)).

## Règles et calculs

- **Chacun a sa grille**, remplie avec les gages de tout le monde. Une case se coche quand son gage est raté.
- **Un bingo** : une ligne, une colonne ou une diagonale entière de gages ratés. Une case vide ne se coche jamais.
- **La taille** : 4 x 4 au départ, 3 x 3 ou 5 x 5 au choix du staff **(choix)**. La changer garde les gages à leur place ; en plus petit, ce qui dépasse est perdu.
- **La date limite** : le 15/01/2027 compris au départ, réglable **(choix)**. Après, les grilles, les paris et la liste des gages sont figés.
- **Un gage déjà raté** ne se place plus et ne se déplace plus, même avant la date limite : sinon il suffirait d'attendre les échecs pour remplir sa grille.
- **La dead pool** ferme à la date limite, ou au premier échec enregistré s'il vient avant. « Perdre », c'est rater un gage.
- **Le premier à craquer** est celui dont l'échec a la date la plus ancienne. Le même jour, tous comptent, et tous leurs parieurs gagnent **(choix)**.
- **On ne parie pas sur soi (choix)**, ni sur quelqu'un qui n'a pas de gage. S'il y a un gage du groupe, tout le monde peut craquer.

## Notifications

Catégorie « Gages 2027 », que chacun peut couper.

- **Un gage raté** : tout le monde. Ceux qui font un bingo ou gagnent la dead pool reçoivent ce message-là à la place.
- **Un pari annulé** parce que la personne n'a plus de gage : son auteur.
- Créer un gage ne prévient personne : le staff en saisit beaucoup d'un coup.

## Cas limites

- **Moins de gages que de cases** : la page du staff le dit, des cases restent vides.
- **Plus de gages que de cases** : chacun choisit ceux qu'il place.
- **Supprimer un gage** vide sa case dans les grilles. Refusé s'il est raté, ou une fois les grilles figées.
- **Repousser la date limite après la fermeture** rouvre les grilles, que tout le monde a pu voir : une confirmation le rappelle.
- **Un échec annulé avant la date limite** rouvre la dead pool, alors que les paris ont été montrés.

## Critères d'acceptation

- [x] Un plouc ne crée pas de gage et n'enregistre pas d'échec : le serveur refuse.
- [x] Avant la fermeture, l'état envoyé à un compte ne contient ni les grilles ni les paris des autres.
- [x] Une ligne, une colonne ou une diagonale de gages ratés fait un bingo ; annuler un échec le défait.
- [x] Un gage raté ne se place plus après coup.
- [x] Renommer un compte le suit dans les gages, les grilles et les paris.

## Questions ouvertes

- **La liste des gages** : à saisir par le staff.
- **Ce que gagne le bon parieur**, et ce que gagne le premier bingo.
- Les points marqués **(choix)**.

<!-- nav -->
[Menu](../README.md#les-pages) · [Suivant : Photos et vidéos](../dropbox/photos-videos.md)
<!-- /nav -->
