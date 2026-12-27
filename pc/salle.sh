#!/bin/bash
# Le PC devient le serveur de la salle, ou redevient un PC normal. Posé en /usr/local/bin/groutte-salle par installer.sh.
#
#     sudo groutte-salle essai [minutes]   le Wi-Fi de la salle, puis retour automatique à l'état d'avant (15 min)
#     sudo groutte-salle wifi              le PC crée le Wi-Fi de la salle, jusqu'à « arreter », même après un redémarrage
#     sudo groutte-salle box               pareil, avec le Wi-Fi d'une box (DHCP coupé) reliée par câble
#     sudo groutte-salle arreter           redevient un PC normal
#     groutte-salle etat                   tout va bien ? (sans sudo)
set -u
nom=la-groutte.champemont.fr
adresse=10.28.12.1
memoire=/var/lib/groutte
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
	# Le réseau d'avant, s'il est là ; sinon NetworkManager choisit parmi ceux qu'il connaît.
	for quoi in wifi cable; do
		d=$($quoi)
		avant=$(cat "$memoire/$quoi" 2>/dev/null)
		[ -n "$d" ] || continue
		nmcli dev set "$d" autoconnect yes
		[ -z "$avant" ] || actif "$avant" || nmcli -w 40 con up "$avant" >/dev/null 2>&1 || nmcli -w 40 dev connect "$d" >/dev/null 2>&1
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
	echo "La Groutte, $(date '+%A %d %B %Y, %H:%M'), code $(cat /srv/groutte/app/VERSION)"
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

[ "$(id -u)" = 0 ] || [ "${1:-}" = etat ] || fin "Avec sudo : sudo groutte-salle ${1:-etat}"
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
	*) sed -n '2,9s/^# \{0,1\}//p' "$0"; exit 1 ;;
esac
