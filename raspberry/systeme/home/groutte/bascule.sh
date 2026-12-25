#!/bin/bash
# La bascule de la salle : le Wi-Fi de la Raspberry, ou celui d'une box.
#     ./bascule.sh            le menu
#     ./bascule.sh box        directement
#     ./bascule.sh wifi
if [ $# -gt 0 ]; then exec sudo groutte-reseau "$1"; fi
while true; do
	echo
	sudo groutte-reseau
	echo
	echo "  1  Le Wi-Fi de la Raspberry"
	echo "  2  La box (reliée par câble, son DHCP coupé)"
	echo "  3  Tout vérifier"
	echo "  Entrée seule : quitter"
	read -rp "Ton choix : " reponse || exit 0
	echo
	case "$reponse" in
		1) sudo groutte-reseau wifi ;;
		2) sudo groutte-reseau box ;;
		3) sudo groutte-etat ;;
		"") exit 0 ;;
	esac
done
