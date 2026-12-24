#!/bin/sh
# Envoie le code commité à la Raspberry, sans refaire la carte. Les données ne bougent pas.
#     sh raspberry/mettre-a-jour.sh                          par son Wi-Fi (10.28.12.1)
#     sh raspberry/mettre-a-jour.sh groutte.local            par la box de la maison
#     sh raspberry/mettre-a-jour.sh groutte.local origin/main
set -eu
archive=$(mktemp)
trap 'rm -f "$archive"' EXIT
sh "$(dirname "$0")/empaqueter.sh" "${2:-HEAD}" > "$archive"
ssh "groutte@${1:-10.28.12.1}" sudo groutte-poser-code < "$archive"
