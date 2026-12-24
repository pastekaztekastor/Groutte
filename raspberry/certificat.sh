#!/bin/sh
# Le certificat de la Raspberry : à elle, pas celui du site. Une carte perdue se révoque sans toucher à la production.
#     sh raspberry/certificat.sh          à lancer sur le PC, avec internet
# La clé naît ici et n'en sort que dans l'image. Let's Encrypt demande d'ajouter une ligne TXT au DNS de champemont.fr
# (cPanel > Zone Editor) pour prouver que le domaine est à toi : certbot affiche son nom et sa valeur, puis attend.
set -eu
nom=la-groutte.champemont.fr
secrets=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)/secrets/raspberry
umask 077
mkdir -p "$secrets"
if [ ! -x "$secrets/outil/bin/certbot" ]; then
	python3 -m venv "$secrets/outil" || { rm -rf "$secrets/outil"; echo "Il manque un outil : sudo apt install python3-venv, puis relance." >&2; exit 1; }
	"$secrets/outil/bin/pip" install --quiet certbot
fi
"$secrets/outil/bin/certbot" certonly --manual --preferred-challenges dns --cert-name "$nom" -d "$nom" \
	--key-type ecdsa --agree-tos --register-unsafely-without-email \
	--config-dir "$secrets/acme" --work-dir "$secrets/acme/travail" --logs-dir "$secrets/acme/journaux"
cp -L "$secrets/acme/live/$nom/fullchain.pem" "$secrets/certificat.pem"
cp -L "$secrets/acme/live/$nom/privkey.pem" "$secrets/cle.pem"
echo "Certificat rangé dans $secrets. Au retour, pour l'annuler :"
echo "  $secrets/outil/bin/certbot revoke --cert-name $nom --config-dir $secrets/acme --work-dir $secrets/acme/travail --logs-dir $secrets/acme/journaux"
