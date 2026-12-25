# La Raspberry de la salle

Le gîte et la salle n'ont pas d'internet, et la 4G y est trop faible pour servir. Cette Raspberry Pi 3B y sert l'appli, à la même adresse que le site, **https://la-groutte.champemont.fr**. On la branche, elle démarre seule. Elle crée un Wi-Fi, et travaille aussi derrière une box qui ne fait que le Wi-Fi.

**Une fois sur place, rien ne se télécharge et rien ne se répare en ligne.** Tout ce qui suit se fait et s'essaie avant de partir.

| Quand | Quoi |
| --- | --- |
| [Avant le 28](#1-fabriquer-la-carte) | fabriquer la carte, l'essayer avec une copie de la base, régler la box |
| [Le 28 au matin](#3-le-28-au-matin-avec-internet) | démarrer le partage, exporter, charger sur la Raspberry |
| [Sur place](#4-sur-place) | brancher |
| [Au retour](#6-au-retour) | rapporter la base, annuler le certificat |

## 1. Fabriquer la carte

Sur le PC, dans un terminal ouvert dans le dossier qui contient `raspberry/` : celui du fichier `outils-carte.zip`, ou une copie à jour du dépôt.

**Le certificat** (une fois, cinq minutes). Sans lui, les téléphones refusent la connexion.

```
sh raspberry/certificat.sh
```

Le script affiche un nom (`_acme-challenge.la-groutte...`) et une valeur. Ajoute-les dans cPanel > Zone Editor > champemont.fr, en enregistrement **TXT**, attends une ou deux minutes, puis touche Entrée. Il est valable 90 jours, et il est à la Raspberry seule : la clé du site ne quitte pas l'hébergeur.

**Les secrets dans l'image.** L'image générique ne contient aucun secret. Elle est en deux morceaux, `groutte-raspberry.img.xz.1` et `.2` : télécharge les deux dans le même dossier.

```
python3 raspberry/personnaliser.py ~/Téléchargements/groutte-raspberry.img.xz.1
```

Il demande le nom et le mot de passe du Wi-Fi, prend ta clé SSH (`~/.ssh/id_*.pub`), vérifie le certificat, et écrit `secrets/raspberry/a-flasher.img`. Cette image-là a tes secrets : ne la partage pas, et efface-la après.

**Les affiches** (facultatif) : la page des QR codes à imprimer demande le même nom et le même mot de passe de Wi-Fi. Avec une box, imprime aussi celle du Wi-Fi de la box.

**Flasher.** Raspberry Pi Imager > Pi 3 > « Utiliser image personnalisée » > `a-flasher.img`, sur une carte de 8 Go ou plus. S'il propose des réglages (nom, Wi-Fi, SSH), réponds **non** : tout est déjà dedans.

**Démarrer.** Rien sur le câble réseau, ou la box de la maison. Carte dans la Raspberry, puis le courant. Le premier démarrage prend quelques minutes (la carte s'agrandit), les suivants une à deux.

## 2. L'essayer, chez toi

Fais ces essais avec le téléphone **en mode avion, Wi-Fi rallumé** : c'est la situation de la salle.

1. Connecte-toi au Wi-Fi de la Raspberry. Android peut dire « connexion limitée » ou « pas d'internet » : garde la connexion, et coche « ne plus demander ».
2. Ouvre l'appli déjà installée, ou https://la-groutte.champemont.fr. Avant la première base, le code des comptes de départ est `0000`.
3. Charge une **copie d'essai** de la base (sur le site : Staff > Site et salle > Exporter ; sur la Raspberry : la même page > Charger). Ne démarre pas encore le partage.
4. Demande l'état : `ssh groutte@10.28.12.1 sudo groutte-etat`. Chaque ligne doit dire `ok`.
5. Débranche le courant d'un coup, rebranche : tout doit revenir seul.
6. Recommence les points 1 et 2 avec la box, avec un iPhone et un Android, puis **avec la 4G allumée** : l'accueil doit dire « Serveur de la salle ». Sinon, le téléphone est passé par la 4G et montre le vrai site.

**La box** (conseillée pour quinze personnes : le Wi-Fi intégré de la 3B en accepte un nombre qui varie selon les témoignages, sans chiffre officiel).

1. **Coupe son serveur DHCP.** C'est le réglage indispensable. Sinon les téléphones prennent la box comme annuaire des noms, et ne trouvent pas l'appli.
2. Wi-Fi en WPA2, avec un nom **différent** de celui de la Raspberry. Pas de Wi-Fi invité, de contrôle parental ni d'extinction la nuit.
3. Un câble de la Raspberry à un port **LAN** de la box. Jamais le port WAN, internet ou fibre.
4. Laisse la prise internet de la box vide pendant l'essai.

Une fois son DHCP coupé, la box ne donne plus d'adresse : pour revoir ses réglages, passe par la Raspberry branchée dessus, ou remets la box à zéro.

La Raspberry attend deux minutes qu'une box lui donne une adresse. Personne ne répond : elle les distribue elle-même. Quelqu'un répond (ta box de maison) : elle s'y connecte comme un simple ordinateur, et `ssh groutte@groutte.local` marche.

**Choisir qui fait le Wi-Fi.** Au départ, la Raspberry fait le sien, et une box branchée marche en plus. Pour passer à la box seule, ou revenir : l'icône « Bascule Raspberry » du PC, ou `ssh -t groutte@10.28.12.1 ./bascule.sh`. Le choix reste après un redémarrage.

- Vers la box : elle est vérifiée d'abord (câble branché, DHCP coupé, appli joignable). Sinon c'est refusé, et rien n'a changé.
- Si ton PC est sur le Wi-Fi qui s'éteint, la connexion se coupe. C'est normal, la bascule finit seule : passe sur l'autre Wi-Fi et relance pour voir le résultat.
- Si la box choisie est absente au démarrage, le Wi-Fi de la Raspberry se rallume au bout de trois minutes. Si la box tombe en panne en route, débranche son câble et redémarre la Raspberry.
- Chez toi, avec ta box normale, la bascule vers la box est refusée : c'est voulu, elle distribue encore les adresses.

Sur une carte déjà flashée sans cette bascule : `sh poser-bascule.sh`, une fois, avec la Raspberry allumée. Il pose aussi l'icône.

> Ne laisse pas la Raspberry branchée par câble à ta box de maison pendant que celle-ci redémarre : si la box met plus de deux minutes à répondre, la Raspberry prend sa place.

**L'appli a changé depuis ?** `sh raspberry/mettre-a-jour.sh` envoie la version commitée, sans refaire la carte ni toucher aux données (`groutte.local` à la fin si elle est sur la box de la maison).

## 3. Le 28 au matin, avec internet

1. Sur le site : Staff > Site et salle > **Démarrer** le partage.
2. Sur le site : **Exporter la base**. Garde le fichier sur le téléphone ou le PC.
3. Raspberry allumée, sur son Wi-Fi : Staff > Site et salle > **Charger une base**, en cochant **Tout remplacer**. La copie d'essai disparaît en entier.
4. Vérifie la date des données sur l'accueil, puis `ssh groutte@10.28.12.1 sudo groutte-etat`.
5. Pour l'éteindre proprement avant la route : `ssh groutte@10.28.12.1 sudo poweroff`, puis attends que le voyant vert ne clignote plus.

**À emporter** : la Raspberry, **son** alimentation (5 V, 2,5 A : un chargeur de téléphone faible la fait planter), le câble réseau, la box et son alimentation, une multiprise, le PC et sa clé SSH, le fichier de la base. Une **deuxième carte SD** flashée avec la même image est le meilleur dépannage : sur place, on ne pourra pas en refaire une sans le PC. Copie aussi ce mode d'emploi sur ton téléphone.

## 4. Sur place

1. Branche la box, relie la Raspberry par câble, branche la Raspberry. Compte cinq minutes.
2. Un staff ouvre l'appli le premier : **la page donne à la Raspberry l'heure du téléphone**. Sans internet ni pile, elle n'a pas d'autre moyen de la connaître.
3. Pour les ploucs : **mode avion, Wi-Fi rallumé**, le Wi-Fi de la salle et son mot de passe, puis l'appli comme d'habitude. Chacun retape son code une fois.

**Ce qui se modifie dans la salle : les tournois, et rien d'autre.** Le reste s'y lit seulement, et se modifie sur le site, avec du réseau.

**La salle suit le site toute seule** : un téléphone qui ouvre l'appli avec du réseau emporte les données, et les dépose quand il ouvre l'appli sur le Wi-Fi de la salle. Il faut avoir chargé une première base à la main. Staff > Site et salle dit ce que porte le téléphone, et permet de couper.

**En secours, rapporter une base à la main**, autant de fois que tu veux :

1. Dehors, avec du réseau et **hors du Wi-Fi de la salle** : sur le site, Staff > Site et salle > Exporter la base.
2. Dans la salle, sur son Wi-Fi : la même page > Charger une base, **sans cocher « Tout remplacer »**. Tout est mis à jour, sauf les tournois : les scores saisis sur place restent.

> « Tout remplacer » effacerait les scores de la salle. N'arrête pas non plus le partage pendant le séjour.

Pourquoi le mode avion : il reste un peu de 4G, très faible. Un téléphone qui la préfère au Wi-Fi tourne dans le vide, ou tombe sur le vrai site. Dans le doute, l'accueil de l'appli dit « Serveur de la salle » quand tout va bien.

**Après une coupure de courant**, il n'y a rien à faire. L'horloge a pris un retard égal à la panne, jusqu'à ce qu'un staff ouvre l'appli.

## 5. Quand ça ne marche pas

D'abord : `ssh groutte@10.28.12.1 sudo groutte-etat` (la même adresse marche par la box).

| Ce qu'on voit | Ce qu'il faut faire |
| --- | --- |
| Personne ne trouve l'appli par la box | Le DHCP de la box est resté allumé (`groutte-etat` : « une autre box distribue les adresses »). Coupe-le, ou passe tout le monde sur le Wi-Fi de la Raspberry. |
| Un seul Android ne trouve pas l'appli | Paramètres > Réseau > **DNS privé** : « Automatique » ou « Désactivé ». Un VPN ou un bloqueur de pub fait le même effet. |
| Un seul iPhone ne trouve pas l'appli | Réglages > Wi-Fi > le réseau : coupe « Limiter le suivi de l'adresse IP ». Coupe le VPN. |
| L'appli tourne sans fin, ou l'accueil ne dit pas « Serveur de la salle » | Le téléphone passe par la 4G : mode avion, puis Wi-Fi rallumé. |
| Le téléphone quitte le Wi-Fi tout seul | Oublie les autres réseaux, ou réponds « rester connecté » à la question d'Android. |
| « Connexion non sécurisée » | L'heure **du téléphone** est fausse, ou l'adresse tapée n'est pas https://la-groutte.champemont.fr. |
| Un téléphone ne peut plus se connecter au Wi-Fi de la Raspberry | Le Wi-Fi intégré est plein : passe par la box. |
| L'appli ne répond plus | `ssh groutte@10.28.12.1 sudo systemctl restart groutte-appli`, ou débranche et rebranche. |
| L'heure est fausse | Ouvre l'appli avec un compte staff. À la main, depuis le PC : `ssh groutte@10.28.12.1 sudo date -s @$(date +%s)` |
| Des données perdues | Staff > Site et salle > Revenir en arrière. Sinon, une copie toutes les 10 minutes dans `/srv/groutte/sauvegardes` (les 150 dernières). |

### Dépanner en SSH, sans aide extérieure

Depuis le PC, connecté au Wi-Fi de la Raspberry ou à la box : `ssh groutte@10.28.12.1`. Puis :

| Commande | Résultat attendu |
| --- | --- |
| `sudo groutte-etat` | que des `ok`, et des `info`. Chaque `SOUCI` dit ce qui manque. |
| `./bascule.sh` | qui fait le Wi-Fi, et le menu pour en changer |
| `date` | la bonne heure, à la minute près |
| `systemctl is-active groutte-appli nginx NetworkManager` | trois fois `active` |
| `sudo journalctl -u groutte-appli -n 30` | pas de `Traceback`. S'il y en a un, l'appli plante : `sudo systemctl restart groutte-appli`. |
| `nmcli con show --active` | `groutte-wifi` (sauf si la box est choisie), et `groutte-salle` si la box est branchée (`groutte-maison` : le DHCP de la box est resté allumé) |
| `sudo systemctl restart NetworkManager` | relance le Wi-Fi et la box. Le SSH se coupe : reconnecte-toi après une minute. |
| `ls /srv/groutte/sauvegardes` | des dossiers numérotés, le dernier de moins de 10 minutes si on se sert de l'appli |
| `sudo reboot` | revient seul en deux minutes. À préférer au débranchement. |

**Remettre une copie des données**, si « Revenir en arrière » ne suffit pas. Remplace `NUMERO` par le dossier choisi :

```
sudo systemctl stop groutte-appli
sudo mv /srv/groutte/app/data /srv/groutte/data-ecarte
sudo cp -a /srv/groutte/sauvegardes/NUMERO /srv/groutte/app/data
sudo systemctl start groutte-appli
```

## 6. Au retour

1. Sur la Raspberry : Staff > Site et salle > Exporter. Sur le site : Charger, puis Arrêter le partage.
2. Annule le certificat, surtout si la carte est perdue : la commande est affichée à la fin de `certificat.sh`.
3. Efface la carte et les fichiers de base restés sur les téléphones.

---

## Comment c'est fait

| Fichier | Rôle |
| --- | --- |
| `construire.sh` | Fabrique l'image générique : Raspberry Pi OS Lite 64 bits, les paquets, `systeme/`, l'appli. Aucun secret. |
| `personnaliser.py` | Écrit les secrets dans l'image, à une place réservée, sans droits d'administrateur. |
| `certificat.sh` | Le certificat Let's Encrypt de la Raspberry. |
| `empaqueter.sh`, `mettre-a-jour.sh` | L'archive du code commité, et son envoi à une Raspberry déjà en marche. |
| `poser-bascule.sh`, `bascule-pc.sh` | La bascule du Wi-Fi sur une carte déjà en marche, et son icône sur le PC. |
| `systeme/` | Les fichiers posés tels quels sur la carte. |
| `tests/` | `python3 -m unittest discover -s raspberry/tests` |

- **Réseau** : NetworkManager fait le Wi-Fi (10.28.12.1) et, sur le câble, la box de la salle (10.28.13.1). Il lance dnsmasq avec `dnsmasq-shared.d/groutte.conf` : le nom de l'appli mène à la Raspberry, tout le reste « n'existe pas » aussitôt.
- **Rester sur ce Wi-Fi** : un téléphone quitte un réseau sans internet. nginx répond donc à ses tests de connexion à la place d'Apple et de Google. Il se croit connecté, ce qui n'est vrai que pour l'appli.
- **L'appli** : nginx devant (HTTPS, fichiers statiques), gunicorn derrière, avec `GROUTTE_LIEU=local`. Le service n'a aucun accès au réseau : même branchée à la maison, la Raspberry n'envoie rien aux vrais téléphones.
- **Coupures** : les données sont copiées toutes les 10 minutes. Au démarrage, si un fichier est illisible, la dernière bonne copie revient en entier (l'ancien dossier reste dans `/srv/groutte/abime-*`). Une Raspberry figée redémarre seule.
- **Horloge** : elle repart de la dernière minute notée, et `groutte-heure` ne l'avance que vers l'avant, de 60 jours au plus, sur la foi du téléphone d'un staff. Un téléphone de staff mal réglé la fausserait donc. Un module à pile (DS3231, quelques euros) s'en passerait, mais demande un montage.
- **SSH** : utilisateur `groutte`, par clé seulement. Aucun mot de passe n'existe, pas même sur un écran branché. Sans la clé, il faut refaire la carte.
- **Une carte volée** donne tout ce qu'elle contient : les données, le mot de passe du Wi-Fi, la clé du certificat. Rien n'est chiffré, sinon elle ne démarrerait pas seule.
