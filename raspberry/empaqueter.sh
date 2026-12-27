#!/bin/sh
# L'archive du code de l'appli, comme sur le serveur : ce qui est commité, rien d'autre (ni data/ ni secrets/).
#     sh raspberry/empaqueter.sh > code.tar            le code commité (HEAD)
#     sh raspberry/empaqueter.sh origin/main > code.tar
set -eu
version=${1:-HEAD}
depot=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
socle=${SOCLE:-$depot/Groutte-PWA/socle}      # le dépôt du socle, s'il n'est pas dans le sous-module
commit_socle=$(git -C "$depot" rev-parse "$version:Groutte-PWA/socle")
[ "$(git -C "$socle" rev-parse --show-toplevel)" != "$depot" ] || { echo "le socle est absent : git submodule update --init Groutte-PWA/socle" >&2; exit 1; }
git -C "$socle" cat-file -e "$commit_socle" || { echo "le socle n'a pas le commit $commit_socle : git -C $socle fetch" >&2; exit 1; }
tas=$(mktemp -d)
trap 'rm -rf "$tas"' EXIT
git -C "$depot" archive "$version:Groutte-PWA" passenger_wsgi.py serveur reglages static | tar -x -C "$tas"
mkdir -p "$tas/socle"
git -C "$socle" archive "$commit_socle" serveur static | tar -x -C "$tas/socle"
echo "$(git -C "$depot" rev-parse --short "$version") (socle $(git -C "$socle" rev-parse --short "$commit_socle"))" > "$tas/VERSION"
chmod -R u=rwX,go=rX "$tas"
tar -c --owner=0 --group=0 -C "$tas" .
