# Le PC de la salle

Le PC (Arch ou Manjaro) sert l'appli dans la salle, sans internet, à la même adresse que le site : **https://la-groutte.champemont.fr**. Il remplace la Raspberry et reprend ses réglages (`raspberry/systeme/`). Le reste du mode d'emploi (charger la base, mode avion, dépannage des téléphones) est dans [raspberry/README.md](../raspberry/README.md).

## Préparer, avec internet

1. Le certificat, une fois : `sh raspberry/certificat.sh`
2. L'installation : `sudo bash pc/installer.sh`. Elle demande le nom et le mot de passe du Wi-Fi. Elle n'allume rien et ne change pas le réseau.
3. L'essai : `sudo groutte-salle essai`. Le Wi-Fi de la salle s'allume 15 minutes, puis le PC revient seul à son réseau d'avant. Sans câble vers la box de la maison, le PC n'a pas internet pendant ce temps.

L'appli a changé ? `sudo groutte-salle arreter`, puis `sudo bash pc/installer.sh --sans-wifi`. Les données restent.

## Dans la salle

| Commande | Effet |
| --- | --- |
| `sudo groutte-salle box` | le Wi-Fi vient d'une box reliée par câble (port LAN), **DHCP coupé**. Conseillé pour quinze téléphones. |
| `sudo groutte-salle wifi` | le PC crée lui-même le Wi-Fi |
| `sudo groutte-salle etat` | tout doit être `ok` |
| `sudo groutte-salle arreter` | le PC redevient normal |

`box` et `wifi` tiennent après un redémarrage. Tant que la salle tourne, le PC ne s'endort pas, même capot fermé : laisse-le branché au secteur.

## Ce que ça change sur le PC

- Les données sont dans `/srv/groutte/app/data`, avec une copie toutes les 10 minutes dans `/srv/groutte/sauvegardes`.
- Le mot de passe du Wi-Fi et la clé du certificat ne sont lisibles que par root.
- Les téléphones n'atteignent que l'appli : ni internet, ni les autres services du PC (Docker compris).
- nginx tourne avec son propre fichier, `/etc/groutte/nginx.conf` ; `/etc/nginx` n'est pas touché. À l'arrêt, le DNS de la salle, la ligne de `/etc/hosts` et le blocage de la veille sont retirés.
