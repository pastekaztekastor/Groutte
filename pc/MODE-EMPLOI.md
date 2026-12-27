# Le serveur de la salle : mode d'emploi hors ligne

Ton PC sert l'appli Groutte dans la salle, sans internet. Il crée son propre Wi-Fi. Les téléphones s'y connectent et ouvrent **https://la-groutte.champemont.fr**, comme d'habitude.

Tout se tape dans un terminal. Quand il demande un mot de passe, c'est celui de ta session du PC, et rien ne s'affiche pendant que tu tapes.

## L'essentiel

| Je veux | Je tape |
| --- | --- |
| Allumer la salle | `sudo groutte-salle wifi` |
| Vérifier que tout va bien | `groutte-salle etat` |
| Montrer le Wi-Fi (nom, mot de passe, QR code) | `sudo groutte-salle connexion` |
| Débloquer l'appli | `sudo groutte-salle relancer` |
| Mettre les données à l'abri | `sudo groutte-salle copie` |
| Tout éteindre, retrouver mon PC normal | `sudo groutte-salle arreter` |
| Revoir la liste des commandes | `groutte-salle` |

## Mettre la salle à jour

Oui, les téléphones apportent les données récentes à la salle, tout seuls. Il faut une seule fois, au début, avoir chargé la vraie base à la main (partie 4).

### Par les téléphones

1. Avec du réseau, ouvre l'appli et laisse-la à l'écran une dizaine de secondes. Le téléphone emporte les données du site.
2. Dans la salle, passe sur le Wi-Fi LaGroutteLocal, ouvre l'appli et laisse-la encore à l'écran une dizaine de secondes.
3. Le message « La salle vient d'être mise à jour par ton téléphone » s'affiche. **La date des données, sur l'accueil, est plus récente.**

N'importe quel téléphone connecté à son compte peut le faire. L'appli doit être **ouverte à l'écran** les deux fois : fermée, elle ne prend rien. Si la salle est déjà aussi récente, rien ne s'affiche, c'est normal. Les scores saisis dans la salle restent.

Ça ne marche que dans un sens, du site vers la salle. Les scores retournent sur le site à la main, à la fin (partie 4, « Au retour »).

### À la main, si la date ne bouge pas

1. Avec du réseau, sur le site, avec un compte staff : Staff > Site et salle > **Exporter la base** ou **Refaire un export**, puis **Enregistrer l'export de…**. Un téléphone suffit.
2. Passe sur le Wi-Fi LaGroutteLocal et rouvre l'appli.
3. Staff > Site et salle > Charger une base > **Choisir le fichier**. **Ne coche pas « Tout remplacer ».**
4. Lis la fenêtre avant de valider. Si elle dit « TOUT SERA REMPLACÉ », annule.
5. Vérifie la date des données sur l'accueil.

La raison d'un échec est écrite dans Staff > Site et salle, sous le partage.

## 1. Avant de partir, tant qu'il y a internet

1. **L'installation est faite.** `groutte-salle` doit afficher la liste des commandes. Sinon :

```
sudo bash ~/Documents/4-Projets/Groutte-salle/pc/installer.sh
```

2. **Même version des deux côtés**, salle allumée. Sinon, la salle garderait une autre version que le site, sans prévenir :

```
groutte-salle versions
```

La version prévue ce soir du 27 décembre est `9e138460c69f`.

3. **Charge la base** : voir la partie 4.
4. **Vérifie** : `groutte-salle etat` ne montre que des `ok` et des `info`. Dans l'appli, l'accueil dit « Serveur de la salle », et « Tournoi Dragon Ball » est dans Tournois.
5. **Emporte** le PC, son chargeur, une rallonge, les étiquettes, et une clé USB avec le fichier de la base.

> Tant que la salle est allumée, l'adresse de l'appli mène au serveur du PC, même dans ton navigateur et même chez toi. Pour voir le vrai site depuis le PC : `sudo groutte-salle arreter`.

## 2. Dans la salle

1. Pose le PC **en hauteur, au milieu, dégagé**, et **branche-le au secteur**.
2. Allume-le et ouvre ta session.
3. Allume la salle :

```
sudo groutte-salle wifi
```

4. Vérifie :

```
groutte-salle etat
```

Si la salle était déjà allumée quand tu as éteint le PC, elle revient seule au démarrage : passe directement à `etat`.

Le PC ne s'endort pas tant que la salle est allumée, même capot fermé. L'écran, lui, s'éteint et se verrouille : c'est normal.

## 3. Connecter les téléphones

1. **Mode avion**, puis **rallumer le Wi-Fi**. Sans cela, un téléphone peut préférer la 4G et ne jamais trouver la salle.
2. Se connecter au Wi-Fi de la salle : avec l'étiquette, ou le QR code de `sudo groutte-salle connexion`.
3. Si Android dit « pas d'internet », répondre **rester connecté**.
4. Ouvrir l'appli déjà installée, ou https://la-groutte.champemont.fr.
5. Taper son code. Il est redemandé une fois dans la salle, c'est normal. Avant la première base chargée, le code est `0000`.

**Ce qui se modifie dans la salle : les tournois, et rien d'autre.** Le reste s'y lit, et se modifie sur le site avec du réseau.

**Le staff et l'argent : sur le site, avec du réseau.** Valider les tickets, saisir une dépense et suivre les comptes à jour se font là-bas. Dans la salle, l'argent se consulte seulement, tel qu'il était au dernier passage d'un téléphone.

`groutte-salle etat` dit combien de téléphones sont connectés.

## 4. Échanger la base entre le site et la salle

Tout se passe dans l'appli, avec un compte staff : **Staff > Site et salle**. Suis l'ordre.

> Si tu as fait des essais sur ce PC, repars d'abord d'un serveur vierge : `sudo groutte-salle vider`. Les essais sont mis de côté, pas effacés.

### Avant de partir, avec internet

1. Éteins la salle (`sudo groutte-salle arreter`) pour que le navigateur du PC voie le vrai site.
2. Sur le site : Staff > Site et salle > **Démarrer**. La fenêtre nomme ceux qui ont encore un code provisoire. Ils ne pourront pas entrer dans la salle : fais-leur changer leur code sur le site **avant** d'exporter.
3. Même page : **Exporter la base**. Puis touche **Enregistrer l'export de…**, avec l'heure du fichier. Si ce bouton est déjà là en arrivant, touche d'abord **Refaire un export**, sinon tu reprends l'ancien fichier. Garde ce `.zip` pour toi, il contient les fiches et l'argent. Mets-en une copie sur une clé USB.
4. Allume la salle (`sudo groutte-salle wifi`) et ouvre https://la-groutte.champemont.fr sur ce PC. Compte Mathurin, code `0000`, choisis un code, puis « Passer le guide ».
5. Staff > Site et salle > Charger une base > **Choisir le fichier**, sans rien cocher. « TOUT SERA REMPLACÉ » est normal **cette seule fois**. Si on te dit que le partage n'était pas démarré, annule et reprends à l'étape 2.
6. Vérifie : l'accueil dit « Serveur de la salle » avec la date de l'export, Site et salle dit « Démarré », Tournois montre Dragon Ball et le tirage de Guilty Gear.
7. Mets tout à l'abri : `sudo groutte-salle copie`.

Chacun tape ensuite son code du site, une fois.

### Pendant le séjour

1. Les tournois se saisissent dans la salle, le reste sur le site.
2. La salle se met à jour quand un téléphone ouvre l'appli avec du réseau, puis sur le Wi-Fi de la salle. Laisse l'appli ouverte une dizaine de secondes à chaque fois.
3. En secours : exporte sur le site, puis charge dans la salle **sans cocher « Tout remplacer »**. Les scores restent.
4. Chaque soir, dans la salle : **Refaire un export**, et garde le fichier ailleurs que sur le PC.

> Si la fenêtre dit « TOUT SERA REMPLACÉ » pendant le séjour, **annule** : ce n'est pas le bon fichier, ou la case est cochée. N'arrête pas le partage. Ne charge rien du site de test.

### Au retour, avec internet

1. Dans la salle, une fois la dernière partie saisie : **Exporter la base** ou **Refaire un export**.
2. `sudo groutte-salle arreter`, puis sur le site : Charger une base, avec ce fichier. Seuls les tournois doivent changer.
3. Vérifie les derniers scores sur le site.
4. Seulement ensuite : **Arrêter** le partage.

### Si on s'est trompé

| Ce qui s'est passé | Quoi faire |
| --- | --- |
| Scores effacés par un chargement | dans la salle : Site et salle > Revenir en arrière, la ligne la plus récente. Les téléphones ne mettent alors plus la salle à jour, jusqu'au prochain export chargé à la main. |
| « On regarde seulement » dans la salle | le partage n'était pas démarré : il faut un export, ou un téléphone, passé par le site après Démarrer |
| Partage arrêté trop tôt | démarre-le de nouveau, puis charge la base de la salle |
| « Fichier abîmé » | rien n'a changé, refais l'export |
| Vieux fichier | la fenêtre le dit : annule |

Sur le **site**, n'utilise pas « Revenir en arrière » pour les tournois : l'argent et les repas saisis depuis partiraient aussi.

## 5. Copies et retour en arrière

Une copie se fait seule toutes les 10 minutes. Les 150 dernières sont gardées.

| Commande | Effet |
| --- | --- |
| `sudo groutte-salle copie` | une copie tout de suite, plus un fichier dans `~/Groutte-copies` à mettre sur clé USB |
| `sudo groutte-salle copies` | la liste, avec un numéro, la date et l'heure |
| `sudo groutte-salle revenir 12` | remet la copie numéro 12 |
| `sudo groutte-salle vider` | repart d'un serveur vierge, les données sont mises de côté |

« Revenir » et « vider » n'effacent rien : les données remplacées restent dans un dossier `/srv/groutte/ecarte-…`, dont le nom s'affiche.

Pour annuler seulement le dernier **chargement de base**, il y a aussi un bouton dans l'appli : Staff > Site et salle > Revenir en arrière.

## 6. Arrêter, relancer, redémarrer

| Commande | Effet |
| --- | --- |
| `sudo groutte-salle relancer` | relance l'appli, le Wi-Fi reste allumé |
| `sudo groutte-salle arreter`, puis `sudo groutte-salle wifi` | relance tout, Wi-Fi compris |
| `sudo reboot` | redémarre le PC : la salle revient seule |
| `sudo poweroff` | éteint le PC proprement |
| `sudo groutte-salle essai 15` | allume la salle 15 minutes, puis revient seul au réseau d'avant |

## 7. Quand ça ne marche pas

Commence toujours par `groutte-salle etat`. Chaque ligne `SOUCI` dit ce qui manque.

| Ce que tu vois | Ce que tu fais |
| --- | --- |
| `SOUCI groutte-appli` ou `groutte-nginx` | `sudo groutte-salle relancer` |
| `SOUCI un réseau de la salle est allumé` | `sudo groutte-salle wifi` |
| `SOUCI le nom de l'appli mène ici` | `sudo groutte-salle arreter`, puis `sudo groutte-salle wifi` |
| `SOUCI le PC est branché au secteur` | rebranche le chargeur, vérifie la rallonge |
| Personne ne voit le Wi-Fi | arrêter, puis wifi. Toujours rien : `sudo reboot` |
| Le Wi-Fi est visible mais refuse les téléphones | voir « Le Wi-Fi sature » plus bas |
| **Un seul** téléphone ne trouve pas l'appli | mode avion et Wi-Fi rallumé, couper le VPN. Android : Réseau > DNS privé > Désactivé. iPhone : Réglages > Wi-Fi > le réseau > couper « Limiter le suivi de l'adresse IP » |
| L'accueil ne dit pas « Serveur de la salle » | le téléphone passe par la 4G : mode avion, puis Wi-Fi |
| « Connexion non sécurisée » | l'heure du téléphone est fausse, ou l'adresse est mal tapée |
| L'appli dit que la connexion est perdue | se rapprocher du PC, puis rouvrir l'appli |
| Données effacées ou fausses | partie 5 : `copies`, puis `revenir` |
| Le PC a planté | rallume-le : la salle revient seule |

### Le Wi-Fi sature

La carte Wi-Fi du PC est ancienne, et je ne sais pas combien de téléphones elle accepte. Dans l'ordre :

1. Rapproche les téléphones, éloigne les enceintes Bluetooth et le micro-ondes.
2. Demande à ceux qui n'utilisent pas l'appli de couper le Wi-Fi. L'appli s'ouvre aussi sans réseau pour consulter.
3. Change de canal (1, 6 ou 11) :

```
sudo nmcli con mod groutte-wifi 802-11-wireless.channel 1
sudo nmcli con up groutte-wifi
```

4. En dernier recours, réinitialise la carte :

```
sudo groutte-salle arreter
sudo modprobe -r brcmsmac && sudo modprobe brcmsmac
sudo groutte-salle wifi
```

### Lire les journaux

| Commande | Ce qu'on y cherche |
| --- | --- |
| `groutte-salle journal` | un bloc `Traceback` : l'appli a planté, fais `relancer`. Un `connect() to unix:` juste après un démarrage est normal. |
| `journalctl -u NetworkManager -n 50 --no-pager` | les problèmes de Wi-Fi |
| `df -h /` | le disque : il doit rester de la place |

### Si `groutte-salle` lui-même ne marche plus

```
sudo systemctl restart groutte-salle.target groutte-appli groutte-nginx
sudo nmcli con up groutte-wifi
```

Et pour le réinstaller, sans internet et sans toucher aux données ni au Wi-Fi choisi :

```
sudo groutte-salle arreter
sudo bash ~/Documents/4-Projets/Groutte-salle/pc/installer.sh --sans-wifi
sudo groutte-salle wifi
```

**Changer le nom ou le mot de passe du Wi-Fi** : les mêmes trois lignes, sans `--sans-wifi`. Il faudra refaire les étiquettes.

## 8. Retrouver mon PC normal

```
sudo groutte-salle arreter
```

Le Wi-Fi de la salle s'éteint, ton réseau d'avant revient, le PC peut de nouveau s'endormir, et la salle ne se rallume plus au démarrage. Les données restent dans le PC. S'il ne retrouve pas ton Wi-Fi seul : `nmcli dev wifi connect "NOM" --ask`.

## Ce qui a été essayé

Le 27 décembre au soir, sur un PC **simulé** avec les mêmes logiciels, et un téléphone simulé relié par câble. Puis sur le vrai PC : l'installation, le Wi-Fi, et l'appli ouverte sur un iPhone.

| Essayé, ça marche | Pas encore essayé |
| --- | --- |
| l'installation, et la réinstallation avec `--sans-wifi` sans internet | le changement de canal du Wi-Fi, `modprobe` |
| `etat`, `connexion`, `relancer`, `copie`, `copies`, `revenir`, `vider`, `versions`, `arreter`, `journal` | plus d'un téléphone à la fois : on ne sait pas combien la carte en accepte |
| l'ouverture de l'appli en HTTPS, et la salle qui revient après un redémarrage | charger une vraie base sur ce PC (les tests automatiques de l'appli le font, eux) |
| le retour automatique à la fin d'un essai, le blocage de la veille | le PC capot fermé pendant plusieurs heures |

## Où sont les choses

| Quoi | Où |
| --- | --- |
| Ce mode d'emploi | sur le Bureau, dans `Documents`, et `groutte-salle aide` |
| Les données | `/srv/groutte/app/data` |
| Les copies automatiques | `/srv/groutte/sauvegardes` |
| Tes copies à emporter | `~/Groutte-copies` |
| Le code et l'installation | `~/Documents/4-Projets/Groutte-salle` (ne pas effacer) |
| Le certificat, valable jusqu'au 27 mars 2027 | `~/Documents/4-Projets/Groutte-salle/secrets` (à ne donner à personne) |
