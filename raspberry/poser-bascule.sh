#!/bin/sh
# Ajoute la bascule (Wi-Fi de la Raspberry ou box) à une carte déjà en service, et une icône sur le bureau du PC.
# Rien n'est coupé, ni les données ni le réseau. On peut le relancer.
#     sh raspberry/poser-bascule.sh              cherche la Raspberry
#     sh raspberry/poser-bascule.sh groutte.local
set -eu
ici=$(cd "$(dirname "$0")" && pwd)
raspberry=${1:-$(sh "$ici/bascule-pc.sh" --adresse)} || { echo "Raspberry introuvable. Ce PC est-il sur son Wi-Fi, ou sur la même box qu'elle ?" >&2; exit 1; }

echo "Raspberry : $raspberry"
# Des fichiers seulement, sans les dossiers : ceux de la Raspberry gardent leurs droits.
tar -c --owner=0 --group=0 --mode=u=rwX,go=rX -C "$ici/systeme" home/groutte/bascule.sh usr/local/sbin/groutte-reseau \
	usr/local/sbin/groutte-etat etc/systemd/system/groutte-reseau.service |
	ssh "groutte@$raspberry" "sudo sh -c 'tar -x -m -C / -f - && chmod 755 /home/groutte/bascule.sh /usr/local/sbin/groutte-* && systemctl daemon-reload && systemctl enable --quiet groutte-reseau.service && sync'"
echo "Posé sur la Raspberry : ./bascule.sh, dans le dossier d'accueil de groutte"

programmes=${XDG_DATA_HOME:-$HOME/.local/share}
mkdir -p "$programmes/groutte" "$programmes/applications"
cp "$ici/bascule-pc.sh" "$programmes/groutte/bascule-pc.sh"
icone=$programmes/applications/groutte-bascule.desktop
cat > "$icone" <<FIN
[Desktop Entry]
Type=Application
Name=Bascule Raspberry
Comment=Le Wi-Fi de la Raspberry, ou celui d'une box
Exec=sh "$programmes/groutte/bascule-pc.sh"
Icon=network-wireless
Terminal=true
Categories=Network;
FIN
bureau=$(xdg-user-dir DESKTOP 2>/dev/null || echo "$HOME/Bureau")
if [ -d "$bureau" ] && [ "$bureau" != "$HOME" ]; then
	cp "$icone" "$bureau/groutte-bascule.desktop"
	chmod 755 "$bureau/groutte-bascule.desktop"
	gio set "$bureau/groutte-bascule.desktop" metadata::trusted true 2>/dev/null || true      # GNOME : « Autoriser le lancement »
	echo "Icône « Bascule Raspberry » : sur le bureau, et dans le menu des applications"
else
	echo "Icône « Bascule Raspberry » : dans le menu des applications"
fi
