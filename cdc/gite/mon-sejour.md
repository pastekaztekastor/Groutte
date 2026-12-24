<!-- nav -->
[Précédent : Forum](../communaute/forum.md) · [Menu](../README.md#les-pages)
<!-- /nav -->

# Gîte > Mon séjour

Validée par Mathurin sur proposition (avant et après) le 24/12/2026. La fiche elle-même reste à relire.

## But
- Tout ce qui répond à « quand je viens, où je dors, ce que j'apporte, qui est là ». Elle réunit l'écran de [Présence](presence.md), celui de [Lits](lits.md) et le couchage de [Ma fiche](../compte/ma-fiche.md).

## Qui voit, qui agit
- **Chaque plouc** règle son propre séjour et voit celui du groupe, avec les mêmes droits que dans Présence et Lits.

## Écran
**Le tableau de bord** (`#sejour`) : des cartes, chacune avec ma réponse actuelle. Sans dates, la saisie des dates prend leur place.

| Carte | Adresse | Contenu |
| --- | --- | --- |
| Mes dates | `#sejour/dates` | l'arrivée, le départ, « Je ne viens pas » |
| Je dors | `#sejour/lit` | mon lit et avec qui je le partage ; puis les lits, avec « Prendre » pour tout mon séjour |
| (depuis Je dors) | `#sejour/nuits` | un lit différent selon les nuits |
| J'apporte | `#sejour/affaires` | matelas et duvets |
| Qui est là | `#sejour/groupe` | le groupe jour par jour, et la capacité |
| Je mange | `#repas` | la page [Repas](../repas/mes-repas.md) |

## Actions
- **Prendre un lit** : pour toutes mes nuits d'un coup. Les lits libres tout mon séjour sont en premier, les pleins en dernier. S'il est plein certaines nuits, l'appli dit lesquelles.
- Le reste : voir [Présence](presence.md) et [Lits](lits.md).

## Données
- Rien de nouveau : `presences.json`, `lits.json` et le couchage de `profils.json`.

## Règles et calculs
- Une date sans créneau suffit : arrivée le soir, départ le midi.

## Notifications
- Celles de Présence et de Lits.

## Cas limites
- **Une inscription tardive pas encore acceptée** : la demande à l'hébergeur remplace la saisie des dates.
- **Une seule date choisie, ou un départ avant l'arrivée** : rien n'est enregistré, et la page le dit.
- **Les anciennes adresses** (`#presence`, `#lits`) ouvrent la page correspondante.

## Questions ouvertes
- Aucune.

<!-- nav -->
[Menu](../README.md#les-pages) · [Suivant : Présence](../gite/presence.md)
<!-- /nav -->
