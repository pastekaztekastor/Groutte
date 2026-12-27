#!/bin/sh
# Sur le PC : trouve la Raspberry et ouvre sa bascule (Wi-Fi de la Raspberry ou box). poser-bascule.sh en fait une icône.
#     sh raspberry/bascule-pc.sh
#     sh raspberry/bascule-pc.sh --adresse       dit seulement où elle est
options="-o ConnectTimeout=5 -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=5 -o ServerAliveCountMax=3"
trouvee=
for adresse in 10.28.12.1 groutte.local 10.28.13.1; do
	# shellcheck disable=SC2086
	if ssh $options "groutte@$adresse" true </dev/null; then trouvee=$adresse; break; fi
done 2>/tmp/groutte-bascule-erreurs
if [ "${1:-}" = --adresse ]; then
	[ -n "$trouvee" ] || { cat /tmp/groutte-bascule-erreurs >&2; exit 1; }
	echo "$trouvee"
	exit
fi
if [ -n "$trouvee" ]; then
	# shellcheck disable=SC2086
	ssh $options -t "groutte@$trouvee" ./bascule.sh ||
		echo "Connexion coupée. C'est normal si le Wi-Fi que tu utilisais vient de s'éteindre : passe sur l'autre, attends une minute, et relance."
else
	cat /tmp/groutte-bascule-erreurs
	echo "Raspberry introuvable. Ce PC est-il sur son Wi-Fi, ou sur la même box qu'elle ?"
fi
printf "Entrée pour fermer "
read -r _
