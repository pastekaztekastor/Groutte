#!/bin/bash
# Le PC devient le serveur de la salle, ou redevient un PC normal. Posé en /usr/local/bin/groutte-salle par installer.sh.
#
#     sudo groutte-salle essai [minutes]   le Wi-Fi de la salle, puis retour automatique à l'état d'avant (15 min)
#     sudo groutte-salle wifi              le PC crée le Wi-Fi de la salle, jusqu'à « arreter », même après un redémarrage
#     sudo groutte-salle box               pareil, avec le Wi-Fi d'une box (DHCP coupé) reliée par câble
#     sudo groutte-salle arreter           redevient un PC normal
#     groutte-salle etat                   tout va bien ? (sans sudo)
#     sudo groutte-salle relancer          relance l'appli, sans couper le Wi-Fi
#     sudo groutte-salle connexion         nom, mot de passe et QR code du Wi-Fi
#     sudo groutte-salle copie             copie des données, plus un fichier dans ~/Groutte-copies
#     sudo groutte-salle copies            les copies existantes
#     sudo groutte-salle revenir NUMERO    remet une de ces copies
#     sudo groutte-salle vider             repart d'un serveur vierge (les données actuelles sont mises de côté)
#     groutte-salle versions               le site et la salle ont-ils la même version ? (sans sudo, avec internet)
#     groutte-salle journal                les derniers messages de l'appli (sans sudo)
#     groutte-salle aide                   le mode d'emploi complet (q pour quitter)
set -u
nom=la-groutte.champemont.fr
adresse=10.28.12.1
memoire=/var/lib/groutte
sauvegardes=/srv/groutte/sauvegardes
dns=/etc/NetworkManager/dnsmasq-shared.d/groutte.conf
hosts="$adresse $nom # groutte-salle"

fin() { echo "$*" >&2; exit 1; }
actif() { nmcli -t -f NAME con show --active | grep -qx "$1"; }
wifi() { nmcli -t -f DEVICE,TYPE dev | awk -F: '$2 == "wifi" { print $1; exit }'; }
cable() { nmcli -t -f DEVICE,TYPE dev | awk -F: '$2 == "ethernet" { print $1 }' | grep -m1 '^en'; }
minuteur() { systemctl stop groutte-retour.timer 2>/dev/null; systemctl reset-failed groutte-retour.service 2>/dev/null; true; }

services() {
	install -Dm644 /etc/groutte/dnsmasq.conf "$dns"
	grep -qF "$hosts" /etc/hosts || echo "$hosts" >> /etc/hosts
	systemctl start groutte-salle.target
}

retour() {
	minuteur
	systemctl disable --quiet groutte-salle.target 2>/dev/null
	for c in groutte-wifi groutte-salle; do
		nmcli con mod "$c" connection.autoconnect no 2>/dev/null
		actif "$c" && nmcli con down "$c" >/dev/null
	done
	systemctl stop groutte-salle.target
	rm -f "$dns"
	sed -i '/# groutte-salle$/d' /etc/hosts
	# Le réseau d'avant, s'il est là ; sinon NetworkManager choisit parmi ceux qu'il connaît. Pas de « nmcli dev connect » :
	# loin de tout réseau connu, il rallumerait celui de la salle.
	for quoi in wifi cable; do
		d=$($quoi)
		avant=$(cat "$memoire/$quoi" 2>/dev/null)
		[ -n "$d" ] || continue
		nmcli dev set "$d" autoconnect yes
		[ -z "$avant" ] || actif "$avant" || nmcli -w 40 con up "$avant" >/dev/null 2>&1
	done
	rm -f "$memoire/wifi" "$memoire/cable"
}

retenir() {   # retenir wifi|cable : la connexion en place, sauf si c'est déjà celle de la salle
	mkdir -p "$memoire"
	c=$(nmcli -g GENERAL.CONNECTION dev show "$($1)" 2>/dev/null)
	case "$c" in groutte-*) ;; *) echo "$c" > "$memoire/$1" ;; esac
}

appli_prete() {
	for _ in $(seq 20); do
		curl -sf --max-time 5 --resolve "$nom:443:127.0.0.1" "https://$nom/api/etat" >/dev/null && return 0
		sleep 1
	done
	return 1
}

demarrer_wifi() {
	[ -n "$(wifi)" ] || fin "Aucune carte Wi-Fi."
	services
	appli_prete || { retour; fin "L'appli ne répond pas en HTTPS (certificat ?). Rien n'a changé : journalctl -u groutte-appli -u groutte-nginx"; }
	retenir wifi
	actif groutte-wifi || nmcli -w 30 con up groutte-wifi >/dev/null || { retour; fin "Le Wi-Fi de la salle n'a pas démarré. Le réseau d'avant est revenu."; }
	echo "Le Wi-Fi « $(nmcli -g 802-11-wireless.ssid con show groutte-wifi) » est allumé : https://$nom"
}

rester() {   # rester CONNEXION : le choix tient après un redémarrage
	minuteur
	nmcli con mod groutte-wifi connection.autoconnect no
	nmcli con mod groutte-salle connection.autoconnect no
	nmcli con mod "$1" connection.autoconnect yes
	systemctl enable --quiet groutte-salle.target
}

box() {
	d=$(cable)
	[ -n "$d" ] || fin "Aucune prise réseau."
	[ "$(cat "/sys/class/net/$d/carrier" 2>/dev/null)" = 1 ] || fin "Le câble n'est pas branché, ou la box est éteinte. Rien n'a changé."
	retenir cable
	actif groutte-salle && nmcli con down groutte-salle >/dev/null
	# Une autre machine distribue-t-elle des adresses sur ce câble ? Deux à la fois, et les téléphones ne trouvent plus rien.
	echo "Je vérifie que le DHCP de la box est coupé (30 secondes au plus)…"
	nmcli -w 35 con up groutte-essai-dhcp ifname "$d" >/dev/null 2>&1; reponse=$?
	nmcli con down groutte-essai-dhcp >/dev/null 2>&1
	if [ $reponse = 0 ]; then
		avant=$(cat "$memoire/cable"); [ -z "$avant" ] || nmcli -w 40 con up "$avant" >/dev/null 2>&1
		fin "Cette box distribue encore des adresses : coupe son DHCP. Rien n'a changé."
	fi
	services
	appli_prete || { retour; fin "L'appli ne répond pas en HTTPS. Le réseau d'avant est revenu."; }
	nmcli -w 30 con up groutte-salle >/dev/null || { retour; fin "Le câble n'a pas démarré. Le réseau d'avant est revenu."; }
	if actif groutte-wifi; then nmcli con down groutte-wifi >/dev/null; fi
	rester groutte-salle
	echo "Le PC sert la box : connecte les téléphones au Wi-Fi de la box, puis https://$nom"
}

certificat() { echo | openssl s_client -connect 127.0.0.1:443 -servername "$nom" 2>/dev/null | openssl x509 -noout "$@" 2>/dev/null; }
souci=0
si() { local texte=$1; shift; if "$@" >/dev/null 2>&1; then echo "  ok      $texte"; else echo "  SOUCI   $texte"; souci=1; fi; }
nom_mene_ici() { python3 -I /usr/local/lib/groutte/demander-nom.py "$1" "$nom" "$adresse"; }
secteur() { grep -qx 1 /sys/class/power_supply/A*/online; }
etat() {
	echo "La Groutte, $(date '+%A %d %B %Y, %H:%M'), code $(cat /srv/groutte/app/VERSION 2>/dev/null || echo "pas installé")"
	for s in groutte-appli groutte-nginx groutte-pare-feu groutte-veille groutte-sauvegarde.timer NetworkManager; do si "$s tourne" systemctl is-active "$s"; done
	if actif groutte-wifi; then
		si "le Wi-Fi du PC est allumé" true
		si "le nom de l'appli mène ici" nom_mene_ici "$adresse"
		echo "  info    téléphones sur ce Wi-Fi : $(iw dev "$(wifi)" station dump | grep -c ^Station)"
	elif actif groutte-salle; then
		si "le PC sert la box" true
		si "le nom de l'appli mène ici" nom_mene_ici 10.28.13.1
	else
		si "un réseau de la salle est allumé" false
	fi
	si "l'appli répond en HTTPS, certificat accepté" curl -sf --max-time 10 --resolve "$nom:443:127.0.0.1" "https://$nom/api/etat"
	fin_cert=$(certificat -enddate | cut -d= -f2)
	si "certificat valable encore 10 jours (${fin_cert:-aucun})" sh -c "echo | openssl s_client -connect 127.0.0.1:443 -servername $nom 2>/dev/null | openssl x509 -noout -checkend 864000"
	si "le PC est branché au secteur" secteur
	if systemctl is-active -q groutte-retour.timer; then echo "  info    essai en cours : retour automatique bientôt"
	elif systemctl is-enabled -q groutte-salle.target 2>/dev/null; then echo "  info    la salle revient seule après un redémarrage"; fi
	echo "  info    dernière copie des données : $(ls /srv/groutte/sauvegardes 2>/dev/null | tail -1)"
	exit $souci
}

relancer() {
	systemctl is-active -q groutte-salle.target || fin "La salle est arrêtée : sudo groutte-salle wifi"
	systemctl restart groutte-appli groutte-nginx
	appli_prete || fin "L'appli ne répond pas : groutte-salle journal"
	echo "L'appli est relancée et répond."
}

connexion() {
	ssid=$(nmcli -e no -g 802-11-wireless.ssid con show groutte-wifi)
	mdp=$(nmcli -e no -s -g 802-11-wireless-security.psk con show groutte-wifi)
	proteger() { printf '%s' "$1" | sed 's/[\\;,:"]/\\&/g'; }
	echo "Wi-Fi : $ssid"; echo "Mot de passe : $mdp"; echo "Appli : https://$nom"
	if command -v qrencode >/dev/null; then echo "À scanner pour se connecter au Wi-Fi :"; qrencode -t ansiutf8 "WIFI:T:WPA;S:$(proteger "$ssid");P:$(proteger "$mdp");;"; fi
}

copies() { find "$sauvegardes" -mindepth 1 -maxdepth 1 -name '[0-9]*_*' ! -name '*.tmp' -printf '%f\n' 2>/dev/null | sort; }

copie() {
	systemctl start groutte-sauvegarde.service || fin "La copie a échoué : journalctl -u groutte-sauvegarde -n 20"
	derniere=$(copies | tail -1)
	[ -n "$derniere" ] || fin "Aucune donnée à copier."
	qui=${SUDO_USER:-root}
	dossier=$(getent passwd "$qui" | cut -d: -f6)/Groutte-copies
	install -d -m 700 -o "$qui" "$dossier"
	fichier=$dossier/groutte-$(date +%Y-%m-%d-%H%M%S).tar.gz
	( umask 077; tar -czf "$fichier" -C "$sauvegardes" "$derniere" ) || fin "Le fichier n'a pas pu s'écrire."
	chown "$qui" "$fichier"
	echo "Copie $derniere, et $fichier (à garder pour toi : elle contient les fiches et l'argent)."
}

revenir() {
	case "${1:-}" in ''|*[!0-9]*) copies | tail -20; fin "Quel numéro ? Par exemple : sudo groutte-salle revenir 12" ;; esac
	choix=$(copies | grep -E "^0*$((10#$1))_" | head -1)
	[ -n "$choix" ] || fin "Pas de copie numéro $1 : sudo groutte-salle copies"
	marchait=$(systemctl is-active groutte-appli)
	# Préparée à côté d'abord : si le disque est plein, rien n'a changé.
	rm -rf /srv/groutte/app/data-neuf
	cp -a "$sauvegardes/$choix" /srv/groutte/app/data-neuf || fin "La copie n'a pas pu être relue. Rien n'a changé."
	systemctl stop groutte-appli
	ecarte=/srv/groutte/ecarte-$(date +%Y-%m-%d-%H%M%S)
	[ ! -d /srv/groutte/app/data ] || mv /srv/groutte/app/data "$ecarte"
	mv /srv/groutte/app/data-neuf /srv/groutte/app/data
	[ "$marchait" != active ] || { systemctl start groutte-appli; appli_prete || fin "Données remises, mais l'appli ne répond pas : groutte-salle journal"; }
	echo "Les données de $choix sont remises. Celles d'avant sont dans $ecarte."
}

vider() {
	[ -d /srv/groutte/app/data ] || fin "Le serveur est déjà vierge."
	echo "Toutes les données de la salle, scores compris, vont être mises de côté."
	read -r -p "Tape OUI pour continuer : " reponse
	[ "$reponse" = OUI ] || fin "Rien n'a changé."
	marchait=$(systemctl is-active groutte-appli)
	systemctl stop groutte-appli
	ecarte=/srv/groutte/ecarte-$(date +%Y-%m-%d-%H%M%S)
	mv /srv/groutte/app/data "$ecarte" || fin "Les données n'ont pas pu être mises de côté."
	[ "$marchait" != active ] || { systemctl start groutte-appli; appli_prete || fin "L'appli ne répond pas : groutte-salle journal"; }
	echo "Le serveur est vierge : compte Mathurin, code 0000. Les données d'avant sont dans $ecarte."
}

# L'adresse du site chez o2switch, en dur : quand la salle est allumée, son nom mène à ce PC.
site=109.234.164.215
version_de() { curl -s --max-time 10 --resolve "$nom:443:$1" "https://$nom/api/etat" | grep -o '"version": "[^"]*"' | cut -d'"' -f4; }
versions() {
	a=$(version_de $site); b=$(version_de 127.0.0.1)
	echo "Site en ligne : ${a:-pas de réponse (internet ?)}"
	echo "Salle         : ${b:-pas de réponse (la salle est-elle allumée ?)}"
	[ -n "$a" ] && [ -n "$b" ] || exit 1
	if [ "$a" = "$b" ]; then echo "Même version : c'est bon."; else echo "SOUCI : versions différentes."; exit 1; fi
}

case "${1:-}" in etat|versions|journal|aide|"") ;; *) [ "$(id -u)" = 0 ] || fin "Avec sudo : sudo groutte-salle $*" ;; esac
case "${1:-}" in
	essai)
		minutes=${2:-15}
		case "$minutes" in ''|*[!0-9]*|0*) fin "Un nombre de minutes : sudo groutte-salle essai 15" ;; esac
		! systemctl is-enabled -q groutte-salle.target 2>/dev/null || fin "La salle est déjà en marche : sudo groutte-salle arreter d'abord."
		[ -n "$(wifi)" ] || fin "Aucune carte Wi-Fi."
		minuteur
		# Le retour est programmé AVANT de toucher au réseau : il a lieu même si ce terminal ou Claude est coupé.
		systemd-run --quiet --unit=groutte-retour --on-active="${minutes}min" --timer-property=AccuracySec=1s /usr/local/bin/groutte-salle arreter || fin "Le retour automatique ne se programme pas : je ne touche à rien."
		demarrer_wifi
		echo "Retour automatique dans $minutes minutes. Pour rester : sudo groutte-salle wifi" ;;
	wifi) demarrer_wifi; if actif groutte-salle; then nmcli con down groutte-salle >/dev/null; fi; rester groutte-wifi
		echo "Il reviendra seul après un redémarrage. Pour arrêter : sudo groutte-salle arreter" ;;
	box) box ;;
	arreter) retour; echo "Le PC est redevenu normal." ;;
	etat) etat ;;
	relancer) relancer ;;
	connexion) connexion ;;
	copie) copie ;;
	copies) copies | tail -30 ;;
	revenir) revenir "${2:-}" ;;
	aide) ${PAGER:-less} /usr/local/share/groutte/MODE-EMPLOI.md ;;
	vider) vider ;;
	versions) versions ;;
	journal) journalctl -u groutte-appli -u groutte-nginx -u groutte-sauvegarde -u groutte-veille -n 60 --no-pager ;;
	*) sed -n '2,18s/^# \{0,1\}//p' "$0"; exit 1 ;;
esac
