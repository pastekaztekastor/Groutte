#!/bin/bash
# Prépare ce PC (Arch, Manjaro) à servir l'appli dans la salle. N'allume rien et ne change pas le réseau : ensuite,
# « sudo groutte-salle essai ». Se relance sans danger : les données et le certificat restent.
#     sudo bash pc/installer.sh               tout, puis demande le nom et le mot de passe du Wi-Fi
#     sudo bash pc/installer.sh --sans-wifi   met à jour le code et les réglages, garde le Wi-Fi déjà choisi
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Avec sudo : sudo bash pc/installer.sh" >&2; exit 1; }
ici=$(cd "$(dirname "$0")" && pwd)
depot=$(dirname "$ici")
rasp=$depot/raspberry/systeme
secrets=$depot/secrets/raspberry
connexions=/etc/NetworkManager/system-connections
proprietaire=$(stat -c %U "$depot")
for f in certificat.pem cle.pem; do
	[ -s "$secrets/$f" ] || { echo "Il manque le certificat. D'abord, sans sudo : sh $depot/raspberry/certificat.sh" >&2; exit 1; }
done
if systemctl is-active -q groutte-salle.target; then echo "La salle est en marche : sudo groutte-salle arreter, puis relance." >&2; exit 1; fi

manque=()
for p in nginx gunicorn python-cryptography dnsmasq nftables iw curl openssl; do pacman -Q "$p" >/dev/null 2>&1 || manque+=("$p"); done
[ ${#manque[@]} = 0 ] || pacman -S --needed "${manque[@]}"

getent passwd appli >/dev/null || useradd --system --home-dir /srv/groutte --shell /usr/bin/nologin --user-group appli
install -d -o appli -g appli /srv/groutte /srv/groutte/app
install -d /etc/groutte /usr/local/lib/groutte
install -d -m 700 /etc/groutte/tls

for s in groutte-donnees groutte-poser-code; do install -Dm755 "$rasp/usr/local/sbin/$s" "/usr/local/sbin/$s"; done
install -Dm755 "$ici/salle.sh" /usr/local/bin/groutte-salle
install -Dm644 "$ici/demander-nom.py" /usr/local/lib/groutte/demander-nom.py
install -Dm644 "$ici/MODE-EMPLOI.md" /usr/local/share/groutte/MODE-EMPLOI.md
install -m644 "$ici/systeme/pare-feu.nft" /etc/groutte/pare-feu.nft
install -m644 "$rasp/etc/NetworkManager/dnsmasq-shared.d/groutte.conf" /etc/groutte/dnsmasq.conf
sed -e 's/^user www-data;/user http;/' -e 's#^pid .*#pid /run/groutte-nginx/nginx.pid;#' \
	-e 's#^error_log .*#error_log stderr warn;#' \
	-e 's#^    server_tokens off;#&\n    types_hash_max_size 4096;#' "$rasp/etc/nginx/nginx.conf" > /etc/groutte/nginx.conf
unites=/etc/systemd/system
for u in groutte-appli.service groutte-adresse.service groutte-sauvegarde.service groutte-sauvegarde.timer; do
	install -m644 "$rasp/etc/systemd/system/$u" "$unites/$u"
done
for u in groutte-salle.target groutte-nginx.service groutte-veille.service groutte-pare-feu.service; do
	install -m644 "$ici/systeme/$u" "$unites/$u"
done
for u in groutte-appli.service groutte-adresse.service groutte-sauvegarde.timer groutte-nginx.service groutte-veille.service groutte-pare-feu.service; do
	install -Dm644 "$ici/systeme/partie-de-la-salle.conf" "$unites/$u.d/salle.conf"
done
install -m644 "$ici/systeme/adresse-retiree.conf" "$unites/groutte-adresse.service.d/retour.conf"
install -m644 "$secrets/certificat.pem" /etc/groutte/tls/chaine.pem
install -m600 "$secrets/cle.pem" /etc/groutte/tls/cle.pem

archive=$(mktemp)
trap 'rm -f "$archive"' EXIT
runuser -u "$proprietaire" -- sh "$depot/raspberry/empaqueter.sh" > "$archive"
systemctl daemon-reload
# groutte-poser-code relance l'appli : on l'arrête après, elle ne doit tourner qu'avec la salle.
/usr/local/sbin/groutte-poser-code < "$archive"
systemctl stop groutte-appli.service
install -d /run/groutte-nginx
nginx -t -q -c /etc/groutte/nginx.conf

python3 -I "$ici/reseau.py" "$connexions" "${1:-}"
nmcli con reload
echo
echo "Prêt, rien n'est allumé. Pour essayer 15 minutes : sudo groutte-salle essai"
if [ -t 0 ]; then
	read -r -p "Lancer cet essai maintenant ? Le PC quitte son Wi-Fi 15 minutes, puis y revient seul. [o/N] " reponse
	case "$reponse" in [oOyY]*) rm -f "$archive"; exec /usr/local/bin/groutte-salle essai ;; esac
fi
