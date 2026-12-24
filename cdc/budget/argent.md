<!-- nav -->
[Précédent : Lits](../gite/lits.md) · [Menu](../README.md#les-pages)
<!-- /nav -->

# Budget > Argent

Validée par Mathurin sur proposition (avant et après) le 24/12/2026. La fiche elle-même reste à relire.

## But
- Répondre à une seule question : **combien je dois, à qui, et comment je paie**. Que l'argent parte au gîte, à la salle ou aux courses ne change rien pour celui qui paie.
- Elle remplace trois pages : [Mes comptes](mes-comptes.md), [Créances gîte et salle](creances.md) et la liste des [Dépenses](depenses.md). Ces fiches gardent les calculs, que cette page ne change pas.

## Qui voit, qui agit
- **Chaque plouc** voit ce qu'il doit et ce qu'on lui doit, déclare ses paiements et confirme ceux qu'il reçoit.
- **L'hébergeur** a en plus le suivi de ce qu'il a avancé.
- **Le staff** garde les distinctions dans ses pages : [Gîte et salle](../staff/gite-salle.md), [Validation](../staff/validation-depenses.md), [Suivi](../staff/suivi-depenses.md).

## Écran
**Le tableau de bord** (`#argent`), de haut en bas :
1. Le total : « Tu dois 121,05 € », « On te doit 8,75 € » ou « Tu es quitte ».
2. **Une ligne par personne à payer**, avec pourquoi (« Le gîte et Courses Leclerc »), la date limite s'il y en a une, et **Payer**. Toucher la ligne donne le détail.
3. Ce qui viendra (« Bientôt : environ 46 € pour la salle »), et ce qui attend une confirmation.
4. **J'ai payé pour les autres** : la saisie d'une dépense.
5. Les cartes : On te doit, Ce que j'ai payé, Gîte et salle, Historique, et Ce que j'ai avancé pour l'hébergeur.

```
Argent
┌───────────────────────────────────────────┐
│              Tu dois 121,05 €             │
├───────────────────────────────────────────┤
│ (o) Martine   Le gîte    93,33 € [Payer]  │
│     avant le 27/12                        │
│ (o) Bob       Courses    27,72 € [Payer]  │
├───────────────────────────────────────────┤
│        [+ J'ai payé pour les autres]      │
│ [On te doit 7,37 €] [Ce que j'ai payé]    │
│ [Gîte et salle]     [Historique]          │
└───────────────────────────────────────────┘
```

**Les pages de détail** :

| Adresse | Contenu |
| --- | --- |
| `#payer/<nom>` | les moyens de paiement de la personne, puis « J'ai payé », montant modifiable |
| `#argent/recevoir` | les paiements à confirmer, ce qu'on me doit, Relancer, Faire grâce |
| `#argent/calcul` | ma part du gîte et de la salle, et le calcul |
| `#argent/historique` | tout ce qui a fait bouger mes comptes |
| `#argent/hebergeur` | avancé, reçu, manquant, et le suivi de chacun |
| `#depenses`, `#depenses/nouvelle` | mes dépenses, et la saisie |

## Actions
- **J'ai payé** : un seul montant pour tout ce que je dois à cette personne.
- **Bien reçu / Rien reçu** : celui qui reçoit confirme ou annule tout le paiement d'un coup.
- **Relancer, Faire grâce, Accepter le report** : comme dans Mes comptes et Créances.

## Données
- Aucun nouveau fichier. Un paiement est rangé dans `creances.json` (gîte, salle) et `remboursements.json` (le reste), une déclaration par raison.
- Ces déclarations partagent un même **lot** (champ `lot`). Une ancienne déclaration, sans ce champ, forme un lot à elle seule.

## Règles et calculs
- **Ce que je dois à quelqu'un** = le reste de ma part du gîte et de la salle s'il en est l'hébergeur et si les paiements sont ouverts + ma dette envers lui − ce que j'ai déjà déclaré et qu'il n'a pas encore confirmé.
- **Un paiement partiel** va au gîte, puis à la salle, puis au reste : les deux premiers ont une date limite.
- **Un paiement plus grand que le total** : le surplus va sur la dernière raison. Un avoir pour le gîte et la salle, une dette dans l'autre sens pour les dépenses.
- **Ce qu'on me doit n'est pas retiré de ce que je dois** : le mode de remboursement (direct ou minimum) s'applique comme avant.

## Notifications
- **Celui qui reçoit** : « Bob dit t'avoir payé 121,05 € pour le gîte et des dépenses. À confirmer. »
- **Celui qui a payé** : la confirmation, ou « n'a pas reçu ».
- Elles ne se coupent pas quand le gîte ou la salle est concerné, comme dans Créances.

## Cas limites
- **Payer quelqu'un à qui je ne dois rien**, ou un montant nul ou négatif : refusé.
- **Confirmer un lot qui n'est pas pour moi, ou déjà traité** : refusé par le serveur.
- **Les paiements ne sont pas ouverts** : le montant est une estimation, sans bouton.
- **Dépenses cachées par le staff** : « J'ai payé pour les autres » et « Ce que j'ai payé » n'apparaissent pas.
- **Les anciennes adresses** (`#comptes`, `#creances`, `#rembourser-a/<nom>`) ouvrent la page correspondante : des notifications déjà reçues les utilisent.

## Questions ouvertes
- Aucune.

<!-- nav -->
[Menu](../README.md#les-pages) · [Suivant : Mes comptes](../budget/mes-comptes.md)
<!-- /nav -->
