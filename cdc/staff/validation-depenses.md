<!-- nav -->
[Précédent : Réglages compta](../staff/reglages-compta.md) · [Menu](../README.md#les-pages)
<!-- /nav -->

# Staff > Validation des dépenses


## But
<!-- À quoi sert la page, en une ou deux phrases. -->
- Valider ou refuser les dépenses envoyées par les ploucs, pour qu'elles entrent dans les comptes (voir [Dépenses](../budget/depenses.md)).
- Voir toutes les dépenses envoyées par les ploucs, en attente comme validées.

## Qui voit, qui agit
<!-- Plouc, staff, ou seulement la personne concernée. -->
- **Le staff seul.** Il y voit toutes les dépenses envoyées et toutes leurs pièces jointes.
- **Un staff ne valide jamais sa propre dépense** : c'est un autre staff qui s'en charge. S'il n'y a qu'un seul staff, il valide ses propres dépenses.

## Écran
<!-- Ce qu'on voit, de haut en bas. Un croquis ASCII est bienvenu. -->
1. **En attente** : les dépenses envoyées, pas encore validées.
2. **Validées** : les dépenses déjà validées. Elles ne se modifient plus, mais leur détail a un bouton **Supprimer la dépense**.

Les deux listes sont dans l'ordre chronologique d'envoi. Chaque ligne affiche la date, l'auteur et le montant. Les brouillons n'apparaissent pas : ils ne sont pas encore envoyés.

**Le détail d'une dépense**, en touchant une ligne : tout ce que contient la dépense (date, motif, montant, mode de répartition, lignes ou catégories, personnes concernées), la photo du ticket en grand, et l'historique. Pour une dépense en attente, il montre aussi **les parts de chacun telles qu'elles seraient figées** si on validait maintenant. Pour une dépense validée, il montre les parts figées.

```
┌───────────────────────────────────────────┐
│ En attente (2)                            │
│ 29/12  Bob       84,20 €               >  │
│ 30/12  Alice     41,50 €               >  │
├───────────────────────────────────────────┤
│ Validées (12)                             │
│ 28/12  Léo       23,00 €               >  │
│ …                                         │
└───────────────────────────────────────────┘

Détail :
┌───────────────────────────────────────────┐
│ Courses Leclerc · 84,20 € · Bob · 29/12   │
│ [ photo du ticket ]                       │
│ Communauté :                              │
│   Alimentaire 70,00 €  Monster 14,20 €    │
│ Parts si validée : Alice 9,12 € · Léo …   │
│ [ Refuser ]                  [ Valider ]  │
└───────────────────────────────────────────┘
```

## Actions
<!-- Chaque bouton ou saisie, et ce qui se passe ensuite. -->
- **Valider (un staff autre que l'auteur)** : la dépense devient **Validée**, et ne se modifie plus. Les parts de chacun sont calculées et figées à ce moment. Elle passe dans la liste Validées.
- **Refuser** : la dépense revient en **Brouillon** chez son auteur, avec un motif obligatoire qui explique pourquoi. Elle sort des deux listes.
- **Supprimer une dépense validée** (un essai, un doublon, une erreur). C'est définitif : il faut **retaper le montant**, et un message facultatif dit pourquoi. La dépense disparaît des comptes de chacun, avec la photo du ticket et son aperçu. L'action est inscrite au journal du staff, avec le motif et le montant de la dépense.
- **Sur ordinateur** (700 px et plus), **Valider** et **Refuser** restent visibles en bas de l'écran. À partir de 1200 px, la liste reste à gauche et la dépense s'ouvre à droite. Une fois la dépense traitée, la suivante en attente s'ouvre, dans l'ordre d'envoi, sans celles du staff lui-même ; sans suivante, on revient à la liste.
- **Toucher la photo** : elle s'ouvre en plein écran, avec le zoom.

## Données
<!-- Ce qui est enregistré, et d'où viennent les données lues ailleurs. -->
- Rien de propre à cette page. Les dépenses, leurs parts et leur historique (qui a envoyé, validé ou refusé, et quand) sont décrits dans [Dépenses](../budget/depenses.md).

## Règles et calculs
<!-- Formules, répartitions, valeurs par défaut. -->
- **Les parts affichées avant validation** sont calculées avec les nuits, les repas et les coches de Ma fiche du moment, comme le serait la validation elle-même (voir [Dépenses](../budget/depenses.md)).
- **Sa propre dépense** s'affiche normalement, mais le bouton Valider est grisé, avec « Un autre staff doit la valider ». S'il n'y a qu'un seul staff, le bouton est actif.

- **Supprimer une dépense validée** recalcule les soldes comme si elle n'avait jamais existé. Ce qui avait déjà été réglé suit deux règles, et la fenêtre de confirmation dit ce qui va se passer, personne par personne :
  - **Aucun argent n'a circulé : c'est annulé avec la dépense.** Une dette effacée par le staff sur cette dépense, en entier. Une grâce du payeur, ou une dette effacée à la désactivation d'un compte, mais seulement pour la partie qui dépasse ce que la personne doit encore au payeur. Exemple : Bob devait 10 € à Alice pour cette dépense, le staff les a effacés ; la dépense supprimée, ils sont quittes.
  - **De l'argent a circulé : le remboursement confirmé reste.** Exemple : Bob a remboursé 10 € à Alice ; la dépense supprimée, c'est Alice qui doit 10 € à Bob. Si ce remboursement était lui aussi un essai, le staff crée une dette manuelle de Bob envers Alice ([Suivi des dépenses](suivi-depenses.md)).
  - Un remboursement déclaré et pas encore confirmé reste en attente : la personne peut le refuser.
  - En mode minimum de virements, une grâce faite à quelqu'un d'autre que le payeur n'est pas reliée à la dépense : elle reste.

## Notifications
<!-- Qui reçoit quoi, et quand. -->
- **Le staff**, quand une dépense est envoyée : la notification ouvre cette page, sur le détail de la dépense.
- **L'auteur**, quand sa dépense est validée ou refusée, et **les personnes concernées**, quand elle est validée : envoyées par [Dépenses](../budget/depenses.md).
- **Le payeur et tous ceux qui avaient une part**, quand une dépense validée est supprimée, avec leur nouveau solde. Toujours reçue, comme les autres actions du staff sur l'argent.

## Cas limites
<!-- Ce qui doit être refusé, et les cas bizarres. -->
- **Une dépense validée ne se modifie plus.** Si le staff a validé une erreur, il peut effacer la part d'une personne depuis [Suivi des dépenses](suivi-depenses.md), ou supprimer toute la dépense.
- **Un staff peut supprimer sa propre dépense validée**, ou une dépense qui le concerne : c'est inscrit au journal, que les autres staffs voient.
- **Un refus sans motif** est refusé.
- **Deux staffs agissent en même temps** sur la même dépense : la première action enregistrée l'emporte. L'autre voit « Cette dépense vient d'être validée (ou refusée) par Alice ».
- **Une dépense qui n'a plus de concerné au moment de valider** (par exemple, tous ceux qui avaient coché la catégorie l'ont décochée) : la validation est refusée. Il faut la refuser, avec un motif, pour que l'auteur la corrige.
- **Après la clôture des comptes**, aucune dépense ne peut plus être validée ni supprimée (voir [Mes comptes](../budget/mes-comptes.md)).

## Questions ouvertes
<!-- Ce qui n'est pas encore tranché. -->
-

<!-- nav -->
[Menu](../README.md#les-pages) · [Suivant : Contacter le staff](../communaute/contact-staff.md)
<!-- /nav -->
