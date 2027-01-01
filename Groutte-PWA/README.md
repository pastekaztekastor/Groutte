# Groutte PWA

L'appli du Nouvel An à la Groutte, construite sur le **socle PWA** partagé ([Squelette-PWA](https://github.com/pastekaztekastor/Squelette-PWA), le sous-module `socle/`). Le cahier des charges est dans [../cdc/README.md](../cdc/README.md). Ce README décrit ce qui est propre à Groutte ; le fonctionnement commun (serveur, état, comptes, notifications, design, déploiement) est dans [socle/README.md](socle/README.md). Ce qui reste à faire est dans `../TODO.md`.

**Jalon 1 (le socle)** : inscription et connexion, Ma fiche, Moyen de paiement, Notifications, Carnet d'adresses, Staff > Comptes, `roles.json`.

**Jalon 2 (l'essentiel)** : Forum (repris de NextSession), Contacter le staff, Présence, Lits, Mes repas, Remboursement, Créances gîte et salle, Dépenses, Comment ça marche ; pour le staff, Gîte et salle, Réglages compta, Validation des dépenses. Tout l'argent est calculé par `compta.py` (section 6).

**Jalon 3** : Pings reçus, Menu, Accueil en widgets, guide de bienvenue, Tournois ; pour le staff, Réglages LLM (lecture des tickets), Suivi des dépenses, Annonces (section 7).

```
git clone --recurse-submodules https://github.com/pastekaztekastor/Groutte.git   # le socle avec
git config submodule.recurse true          # une fois : git pull met aussi le socle à jour
python3 Groutte-PWA/lancer.py              # http://127.0.0.1:8000 (PORT=9124 pour un autre port)
```

Comptes de départ dans `reglages/config.json` (premier démarrage seulement). Chacun choisit son vrai code à la première connexion.

---

## 1. Le socle et Groutte

- **On ne modifie pas `socle/` pour Groutte.** Ce qui est propre à Groutte est dans `serveur/`, `static/` et `reglages/`. Groutte se branche sur le socle par ses points d'extension (`socle/README.md`, section 5), réunis dans deux fichiers : `serveur/branchements.py` et `static/js/branchements.js`.
- **Une amélioration qui servirait à une autre appli** (un composant, une correction, un point d'extension) se fait dans le socle et se publie pour tous : skill `modifier-socle`.
- **Récupérer les nouveautés du socle** : `git submodule update --remote Groutte-PWA/socle`, tester, puis `git add Groutte-PWA/socle` et commit.
- Pour Claude : `CLAUDE.md` (qui importe celui du socle) et les skills de `.claude/skills/` (liens vers ceux du socle, posés par `sh socle/outils/brancher.sh`).

---

## 2. Arborescence

| Dossier | Contenu | Sur le serveur |
| --- | --- | --- |
| `socle/` | Le socle partagé (sous-module) : serveur et page communs. | envoyé, sans `socle/exemple/` ni `socle/.git` |
| `passenger_wsgi.py` | Le point d'entrée de Passenger (il doit rester à la racine). | envoyé |
| `lancer.py` | Lancer l'appli en local. | jamais |
| `serveur/` | Le code Python de Groutte et `llm-essai.png`. | envoyé |
| `reglages/` | Ce que le webmaster modifie, versionné : `config.json`, `roles.json`, `tournois.json`, `persos.json`, `flairs.json`, `reactions.json`, `requirements.txt`. | envoyé |
| `static/` | La page de Groutte, servie par-dessus celle du socle : `projet.css`, `faq.json`, `js/`, `icones/`. | envoyé |
| `data/` | Les données, créées par l'appli. | au premier déploiement seulement |
| `depot/` | Les photos, les vidéos et les fichiers du staff, créés par l'appli. À côté de `data/` : **une sauvegarde de `data/` ne les contient pas**. | jamais, et ne jamais l'effacer |
| `secrets/` | Les clés d'API des LLM, créées par l'appli. | jamais |
| `tests/` | Les tests (unittest, bibliothèque standard). | jamais |
| `outils/` | Le faux ticket du test LLM (`ticket-essai.svg`). Les captures et les icônes des environnements sont dans `socle/outils/`. | jamais |

| Fichier | Rôle |
| --- | --- |
| `serveur/projet.py` | Le point d'entrée : importe les modules de Groutte (le socle l'importe). |
| `serveur/lieu.py` | En ligne ou à la salle (`GROUTTE_LIEU=local` dans l'environnement du serveur) : la date des données chargées, les notifications coupées. Sans la variable, rien ne change. |
| `serveur/branchements.py` | **Tout ce que Groutte branche sur le socle** : ce que chaque compte voit en plus (séjour, budget, forum, tournois, LLM), les cartes des comptes (fiche, rôles automatiques), les filtres d'annonce, la protection des hébergeurs et des soldes à la désactivation, les vérifications (literie, rappels datés, inscription tardive), le détail d'un fil du forum. |
| `static/js/regles-tournois.js` | « Comment ça se joue » : les règles de chaque tournoi, écrites d'après ses réglages. |
| `serveur/nouveautes.py`, `static/js/nouveautes.js` | Quoi de neuf : « Tout effacer », et une notification lue dès que sa page est vue. |
| `serveur/donnees.py` | Les chemins des fichiers de données de Groutte, et les flairs et réactions du forum. |
| `serveur/fiche.py` | Ma fiche (champs de `/api/profil`, régimes, catégories, couchage) et Moyen de paiement (`/api/paiement`, IBAN vérifié...). |
| `serveur/relais.py` | Les téléphones portent la base du site à la salle, dans un paquet chiffré qu'ils ne lisent pas ; bouton pour couper (`data/relais.json`). Page : `static/js/relais.js`. Fiche : `cdc/staff/relais.md`. |
| `serveur/echange.py` | Staff > Site et salle : exporter la base dans un fichier et charger celle de l'autre serveur ; contrôles, sauvegardes, retour en arrière (`data/echange.json`, `data/import.json`, `data/echange/`). Fiche : `cdc/staff/echange-base.md`. |
| `serveur/depot.py`, `static/js/depot.js` | Photos et vidéos (tout le monde) et Fichiers du staff (dossiers) : envoi par morceaux avec reprise, lecture par passages, archives de « Tout télécharger » (`data/depot.json`, les fichiers dans `depot/`). `depot.fichier(id)`, `@depot.utilisation` et `choisirFichier()` servent aux autres pages. Fiches : `cdc/dropbox/`. |
| `serveur/forum.py` | Communauté > Forum, repris de NextSession : posts, commentaires en arbre, votes, réactions, suivi des fils, modération (`data/forum.json`). |
| `serveur/sejour.py` | Les dates du séjour (`config.json > sejour`) et le modèle de présence : créneaux, nuits, repas, heures des repas. |
| `serveur/presence.py` | Gîte > Présence : arrivée et départ de chacun (`data/presences.json`). Prévient les hébergeurs, les créanciers d'un retardataire, le staff si la capacité est dépassée. |
| `serveur/lits.py` | Gîte > Lits : les réservations nuit par nuit (`data/lits.json`) ; le bilan de literie et l'alerte de manque au staff. |
| `serveur/repas.py` | Repas > Mes repas : les choix de chacun (`data/repas.json`) ; seuls les repas gérés par la communauté comptent. |
| `serveur/menu.py` | Repas > Menu : les plats proposés et leurs inscrits (`data/menus.json`) ; le rôle automatique Chef. |
| `serveur/gite_salle.py` | Staff > Gîte et salle (`data/gite-salle.json`) : montants, hébergeurs, dates limites, exemptions, ouverture des paiements, lits, plan, inscriptions tardives. |
| `serveur/compta.py` | **Le calcul de l'argent**, sans rien enregistrer : parts, retardataires, grand livre, soldes, dettes. |
| `serveur/creances.py` | Budget > Créances : paiements à l'hébergeur, confirmations, reports, rappels datés (`data/creances.json`). |
| `serveur/argent.py` | Argent : ce que je dois, une ligne par personne, tout compris ; un paiement et sa confirmation d'un coup (champ `lot` de `creances.json` et `remboursements.json`). Ne calcule rien : additionne `compta.py`. |
| `serveur/depenses.py` | Budget > Dépenses et Staff > Validation (`data/depenses.json`). |
| `serveur/mes_comptes.py` | Budget > Remboursement : remboursements, grâces, relances, confirmation d'office (`data/remboursements.json`). |
| `serveur/reglages_compta.py` | Staff > Réglages compta : catégories, mode de remboursement, repas gérés (datés), clôture. |
| `serveur/suivi.py` | Staff > Suivi des dépenses : toutes les dettes, dette effacée, dette manuelle (`data/dettes-manuelles.json`). |
| `serveur/llm.py` | Staff > Réglages LLM et la lecture des tickets : clés dans `secrets/llm.json`, appels à Claude, ChatGPT ou Mistral. |
| `serveur/taches.py` | Les rappels datés, vérifiés au chargement de l'état au plus toutes les 5 minutes (`data/taches.json`). |
| `serveur/repartition.py`, `static/js/passerelle.js` | Staff > Site et salle : ce qui se modifie sur le site ou sur le serveur local de la salle (`reglages/partage.json`, `data/partage.json`), le refus de l'autre côté, et la réunion de deux bases. Une nouvelle action s'y range dans `ACTIONS`, un nouveau fichier de `data/` dans `FICHIERS_DE`. |
| `serveur/tournois.py` | Tournois > Inscription : les tournois (`reglages/tournois.json`), les inscriptions et le rôle automatique de chaque tournoi. |
| `serveur/competitions.py` | Tournois > la page d'un tournoi : tirage et matchs (Guilty Gear, et Dragon Ball par équipes fixes), jeux du Multijeux (ajout, score, un contre un, équipes, Elo) et leur barème, classements (`data/tournois.json`). |
| `serveur/rediffusions.py` | Tournois > Revoir les matchs : la vidéo de chaque match casté (dans la dropbox du staff) et son moment de départ, les réactions et les commentaires (`data/rediffusions.json`). |
| `serveur/euros.py` | Montants en centimes : écriture en euros, lecture d'un montant reçu. |
| `reglages/config.json` | Titre, préfixe, comptes de départ, régimes, thèmes, catégories de notifications, dates du séjour, heures des repas, Discord de gestion, modèles des LLM. |
| `static/js/rubriques.js` | **Les écrans de Groutte**, le contenu du panneau, ce qui se relit tout seul. |
| `static/js/branchements.js` | **Ce que Groutte règle dans la page commune** : liens vers les fiches, guide de bienvenue, phrases du journal, désactivation avec dettes, filtres d'annonce, Contacter le staff. |
| `static/projet.css` | Les styles de Groutte, chargés après ceux du socle, sur les mêmes jetons. |
| `static/js/fiche.js`, `rembourser.js`, `paiement.js`, `qrcode.js` | Ma fiche, Moyen de paiement, montants et QR code de virement SEPA (qrcode-generator 1.4.4, MIT). |
| `static/js/carnet.js` | Carnet d'adresses : répertoire, filtres par rôle, fiche contact façon iPhone. |
| `static/js/forum.js`, `reactions.js` | Le forum de NextSession. |
| `static/js/tableau.js` | Les cartes des tableaux de bord (Accueil, Argent, Mon séjour). |
| `static/js/mon-sejour.js`, `sejour.js`, `presence.js`, `lits.js` | Mon séjour : le tableau de bord, le modèle de présence côté page, les dates et le groupe, les lits. |
| `static/js/repas.js`, `menu.js` | Repas : la liste et un repas ; un plat et « Je cuisine ». |
| `static/js/argent.js`, `creances.js`, `depenses.js` | Argent : le tableau de bord et ses pages, le calcul et le suivi de l'hébergeur, mes dépenses. |
| `static/js/validation.js`, `suivi.js` | Le budget côté staff. |
| `static/js/faq.js`, `static/faq.json` | Comment ça marche : le texte de la FAQ du budget (modifié par le webmaster). |
| `static/js/gite-salle.js`, `reglages-compta.js`, `reglages-llm.js` | Staff > Gîte et salle, Réglages compta, Réglages LLM. |
| `static/js/lieu.js` | À la salle : la date des données, et l'explication là où il faut internet. |
| `static/js/accueil.js`, `aide.js`, `bienvenue.js` | L'accueil en widgets, Réglages et aide, le guide de la première connexion. |
| `static/js/tournois.js` | Tournois : la liste et la page d'un tournoi. |
| `static/js/direct.js` | Les onglets d'un tournoi en cours : matchs, classement, graphiques, rondes. |
| `static/js/competitions.js` | Staff > la saisie d'un tournoi, et les résultats d'un jeu. |
| `static/js/rediffusions.js` | Staff > les vidéos des matchs castés. |
| `static/js/revoir.js` | Revoir les matchs : la vidéo, la frise des combats, les réactions et les commentaires. |
| `static/icones/persos/` | Les images des persos des tournois (Dragon Ball n'en a pas encore) : un fichier `<id>.png` ou `.webp` par perso, avec les identifiants de `reglages/persos.json`. |
| `tests/` | Les tests de Groutte : `python3 -m unittest discover -s tests` (avec le sous-module `socle/`), sur un projet jetable. Jamais envoyés sur le serveur. |
| `static/icones/` | Les icônes de Groutte (elles remplacent celles du socle). `test/` et `local/` : `python3 socle/outils/icones_environnements.py` depuis ce dossier. |

---

## 3. Déployer (O2Switch, cPanel, Passenger)

Comme dans `socle/README.md` (section 9). Sur le serveur, tout le projet est dans `~/la-groutte/` :

| Dossier | Domaine |
| --- | --- |
| `la-groutte/prod/app` (le code et `data/`) | la-groutte.champemont.fr |
| `la-groutte/test/app` | test.la-groutte.champemont.fr |

Les dossiers `web/` à côté sont les racines web des domaines : seulement le `.htaccess` de Passenger, on n'y met rien.

En FTP, dans le dossier `app/` de l'environnement visé, envoie :
- **`passenger_wsgi.py`, `socle/` (sans `socle/exemple/` ni `socle/.git`), `serveur/`, `reglages/` et `static/`**, c'est tout ;
- jamais `secrets/` : les clés des LLM se posent depuis Staff > Réglages LLM, sur le serveur ;
- jamais `outils/`, `tests/` ni `lancer.py` ;
- `data/` seulement au premier déploiement. **Ne l'écrase jamais ensuite.**

Puis Setup Python App : `reglages/requirements.txt`, « Run Pip Install », et **Restart** après chaque envoi de fichiers Python (y compris une mise à jour du socle). Le guide pas à pas complet est dans `../Nextsession/DEPLOIEMENT.md`.

---

## 4. Tester

- **Toujours sur une copie** : les essais écrivent dans `data/`. Sans `abonnements.json` dans la copie, aucune notification ne part vers les vrais téléphones.
- **Les tests** : `python3 -m unittest discover -s Groutte-PWA/tests`, depuis la racine du dépôt. Ils ont besoin du socle (sinon ils sont sautés, avec le message), et travaillent dans un dossier temporaire commun (`tests/projet_jetable.py`, à importer en premier), jamais sur `data/`.
- Captures : `node socle/outils/captures.mjs /tmp/captures 390 sombre Bob:2345 "#fiche" "#carnet"` (serveur sur le port 9124). Sur une copie de données dont on ne connaît pas les codes : `JETON=<un jeton de data/acces.json>`.
- Le reste (curl, syntaxe, arrêter un serveur) : `socle/README.md`, section 10, et le skill `verifier-rendu`.

---

## 5. Pièges propres à Groutte

- **Un changement de format des données** que l'ancien code ne sait plus lire : augmenter `FORMAT` dans `echange.py`, sinon le site et la salle s'échangent une base illisible. Un nouveau fichier de `data/` se range dans `repartition.py`.
- **`nom` dans une action** est toujours le compte qui agit : le nom d'une catégorie s'envoie donc sous `libelle`, une autre personne sous `qui`.
- **Un champ ajouté aux comptes** (`inscription_acceptee`) se lit avec `.get()` : les comptes du socle ne l'ont pas tous.
- **Une adresse supprimée** (`#comptes`, `#lits`...) reste dans `ANCIENNES` (`rubriques.js`) : des notifications déjà reçues y mènent.
- Les autres pièges sont dans `socle/README.md`, section 11.

---

## 6. L'argent (jalon 2)

- **Tout se compte en centimes** (des entiers), et ne s'écrit en euros qu'à l'affichage (`euros.py`, `paiement.js`). Les centimes en trop d'une division vont au payeur, ou à l'hébergeur pour le gîte et la salle (`compta.repartir`).
- **Rien n'est enregistré par le calcul.** `Compta(config)` lit une fois tous les fichiers, puis calcule à la demande (résultats gardés le temps de la requête). L'état et les actions partent d'un seul `Compta` : la page ne voit jamais deux calculs différents.
- **Le gîte et la salle se font en deux temps.** Avant l'ouverture des paiements, les parts suivent les présences en direct. À l'ouverture, `gite_salle.py` enregistre l'instantané des nuits de chacun : un changement de montant, d'exemption ou de répartition recalcule les parts sur cet instantané ; des nuits en plus font un retardataire (`Compta.retards`), des nuits en moins ne changent rien.
- **Le grand livre** (`Compta.obligations`) : parts des dépenses validées, reports, avoirs (trop-payés), manques (après la clôture) et dettes des retardataires. Un remboursement confirmé (ou une grâce) de A à B compte comme une dette de B envers A.
- **Les dettes** : `dettes_directes()` (par paire, sans compensation, sauf le tampon des retardataires) ou `dettes_minimum()` (le plus gros débiteur paie le plus gros créancier). `dettes()` donne celles du mode actif.
- **Les parts d'une dépense sont figées à la validation** (`depenses.valider` les enregistre). Avant, `Compta.parts_depense` donne l'aperçu affiché au staff.
- **Supprimer une dépense validée** (`depenses.supprimer_validee`, staff, jusqu'à la clôture) la retire du fichier : les soldes suivent seuls. `Compta.effets_suppression` traite ce qui était déjà réglé : les dettes effacées sur sa ligne et les grâces en trop passent à l'état `annule`, les vrais remboursements restent et le payeur doit les rendre. Tests : `tests/`.
- **Les rappels datés** (paiements du gîte, confirmation d'office d'un remboursement) partent au chargement de l'état, sous le verrou, au plus toutes les 5 minutes (`taches.py`). Chaque envoi est noté pour ne jamais partir deux fois.
- **La clôture des comptes** (Staff > Réglages compta, en retapant CLÔTURER) : `reglages-compta.json > cloture` est respecté partout (plus de dépense, plus de changement de présence ni de repas, les restes deviennent des manques), et chacun reçoit son plan final de virements.
- **Piège** : dans une action, `nom` est toujours le compte qui agit. Le nom d'une catégorie s'envoie donc sous `libelle`.

---

## 7. Le jalon 3

- **Routes lentes** : une action qui appelle un LLM (jusqu'à 50 s) se déclare `@route(..., sans_verrou=True)` (`socle/serveur/routes.py`). `app.py` l'appelle hors du verrou ; elle prend `verrou()` seulement pour écrire. Attention : `verrou()` n'est pas réentrant (deux `flock` du même processus se bloquent), donc jamais de `verrou()` dans une fonction appelée sous le verrou.
- **Pings reçus** : `notifier()` garde chaque notification dans `data/pings.json` pour chacun de ses destinataires (tous les comptes actifs si `destinataires` vaut `None`), qu'elle parte ou non. `genre` (« annonce », « relance », « autre ») et `de` servent à la fenêtre des non lus à l'ouverture (`fenetrePings`, appelée par `main.js`). `garder=False` pour la notification de test.
- **Repas gérés** : `reglages-compta.json > repas_historique` date chaque réglage ; un repas suit celui en vigueur à son heure de début (`reglages_compta.regle_repas`). Les repas passés ne bougent donc jamais. `data/repas.json` garde les choix explicites (`pris`), le reste suit le défaut du créneau ; `Compta.repas_pris` fait le calcul, et l'état envoie la liste à la page (`presences[nom].repas`).
- **Un seul plat à un repas** : tous les mangeurs en mangent (`menu.inscrits_de`), la liste `inscrits` ne sert que s'il y en a plusieurs.
- **Menu et Mes repas** : s'inscrire coche le repas (`repas.poser`), se désinscrire du dernier menu le décoche, décocher le repas désinscrit (`menu.desinscrire_repas`).
- **Menu modifié par le staff** : `menu.par_le_staff` laisse un staff modifier ou supprimer le menu d'un autre ; le repas visé est vérifié pour l'auteur, qui reste l'auteur. L'auteur est prévenu (sans catégorie, donc toujours reçu), le journal note `menu-modifie` / `menu-supprime`, et `modifie_par` garde le dernier staff passé (effacé quand l'auteur modifie).
- **Literie** : `lits.bilan(c)` nuit par nuit ; `lits.verifier_manques` tourne après chaque action POST (dans `app.py`) et prévient le staff des nouveaux manques, en un message, une fois par nuit et par objet. Rien tant que les lits ne sont pas déclarés.
- **Dettes effacées** : une grâce du staff (`par_staff`, `message`, `ligne`) dans `remboursements.json`. `Compta.dettes_directes` l'impute d'abord sur sa ligne (`cle` = « type:ref » de l'obligation), puis le reste des remboursements de la plus ancienne à la plus récente. La désactivation d'un compte efface ses dettes par paire (`suivi.effacer_compte`).
- **LLM** : `llm.py` parle aux trois API en HTTP (urllib), sans SDK : Anthropic (`/v1/messages`, sortie JSON imposée par `output_config.format`), OpenAI et Mistral (`/chat/completions`, `response_format: json_object`). Les modèles sont dans `config.json > llm_modeles`. La clé ne sort jamais du serveur, ni dans l'état, ni dans le journal, ni dans les erreurs (les messages des fournisseurs ne sont jamais recopiés). Pour tester sans clé, remplacer `llm.appeler` par une fonction qui renvoie un JSON.

