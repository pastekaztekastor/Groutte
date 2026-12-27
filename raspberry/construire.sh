#!/bin/bash
# Fabrique l'image générique de la carte SD : Raspberry Pi OS, l'appli, tous les réglages, et aucun secret.
#     sudo bash raspberry/construire.sh /chemin/groutte-raspberry.img [commit]
# Il faut un Linux avec qemu-user-static, mtools, fdisk, parted et e2fsprogs, et internet. Dix minutes environ.
# Ensuite, sur le PC : raspberry/personnaliser.py (les secrets), puis Raspberry Pi Imager.
set -euo pipefail
sortie=${1:?usage : construire.sh image.img [commit]}
version=${2:-HEAD}
ici=$(cd "$(dirname "$0")" && pwd)
base=https://downloads.raspberrypi.com/raspios_lite_arm64/images/raspios_lite_arm64-2026-12-24/2026-12-24-raspios-trixie-arm64-lite.img.xz
empreinte=32c714792587ada27dc9fb56fce9fe6f5232705d2321635ee6866078427e8e34
cache=${CACHE:-/var/tmp/groutte-image}
travail=$(mktemp -d)
racine=$travail/racine

nettoyer() {
	for point in "$racine/dev/pts" "$racine/dev" "$racine/proc" "$racine/sys" "$racine"; do
		mountpoint -q "$point" && umount "$point"
	done
	rm -rf "$travail"
}
trap nettoyer EXIT

echo "== Le système officiel"
mkdir -p "$cache" "$racine"
archive=$cache/${base##*/}
[ -f "$archive" ] || { curl -fL "$base" -o "$archive.part" && mv "$archive.part" "$archive"; }
echo "$empreinte  $archive" | sha256sum -c -
xz -dkcT0 "$archive" > "$sortie"
truncate -s +700M "$sortie"
parted -s "$sortie" resizepart 2 100%
mapfile -t debuts < <(sfdisk -J "$sortie" | python3 -c 'import json,sys; [print(p["start"]*512) for p in json.load(sys.stdin)["partitiontable"]["partitions"]]')
boucle=$(losetup -f --show -o "${debuts[1]}" "$sortie")
e2fsck -pf "$boucle" || [ $? -le 1 ]
resize2fs "$boucle"
losetup -d "$boucle"

echo "== Les paquets"
mount -o "loop,offset=${debuts[1]}" "$sortie" "$racine"
mount -t proc proc "$racine/proc"
mount -t sysfs sys "$racine/sys"
mount --bind /dev "$racine/dev"
mount --bind /dev/pts "$racine/dev/pts"
mv "$racine/etc/resolv.conf" "$travail/resolv.conf" 2>/dev/null || true
cp -L /etc/resolv.conf "$racine/etc/resolv.conf"
printf '#!/bin/sh\nexit 101\n' > "$racine/usr/sbin/policy-rc.d"     # rien ne démarre pendant la fabrication
chmod 755 "$racine/usr/sbin/policy-rc.d"
dans() { chroot "$racine" /usr/bin/env -i PATH=/usr/sbin:/usr/bin:/sbin:/bin HOME=/root LC_ALL=C.UTF-8 DEBIAN_FRONTEND=noninteractive ${https_proxy:+https_proxy=$https_proxy} "$@"; }
sed -i 's#http://#https://#' "$racine"/etc/apt/sources.list.d/*
if [ -n "${CA:-}" ]; then      # derrière un proxy qui a son propre certificat : CA=/chemin/ca.crt
	cp "$CA" "$racine/tmp/ca.crt"
	echo 'Acquire::https::CAInfo "/tmp/ca.crt";' > "$racine/etc/apt/apt.conf.d/99-fabrication"
fi
dans apt-get update -q
dans apt-get install -qy --no-install-recommends nginx-light gunicorn python3-cryptography dnsmasq-base bind9-dnsutils nftables avahi-daemon
sed -i 's/^# *fr_FR.UTF-8/fr_FR.UTF-8/' "$racine/etc/locale.gen"
dans locale-gen
echo LANG=fr_FR.UTF-8 > "$racine/etc/default/locale"
dans apt-get clean
rm -f "$racine/tmp/ca.crt" "$racine/etc/apt/apt.conf.d/99-fabrication"
rm -rf "$racine"/var/lib/apt/lists/*

echo "== Les réglages"
dans userdel -r pi 2>/dev/null || true
dans useradd -m -s /bin/bash -G sudo,adm,systemd-journal,netdev,video groutte
dans usermod -p '*' groutte                    # aucun mot de passe ne va : la clé SSH seulement
dans useradd -r -d /srv/groutte -s /usr/sbin/nologin appli
cp -r --no-preserve=ownership "$ici/systeme/." "$racine/"
chmod -R u=rwX,go=rX "$racine/etc/nginx" "$racine/etc/systemd/system"
chmod 755 "$racine"/usr/local/sbin/groutte-* "$racine/home/groutte/bascule.sh"
chmod 440 "$racine/etc/sudoers.d/groutte"
chmod 600 "$racine"/etc/NetworkManager/system-connections/*
dans visudo -cq
echo groutte > "$racine/etc/hostname"
sed -i 's/^127\.0\.1\.1.*/127.0.1.1\tgroutte/' "$racine/etc/hosts"
ln -sf /usr/share/zoneinfo/Europe/Paris "$racine/etc/localtime"
echo Europe/Paris > "$racine/etc/timezone"
# Le Wi-Fi est coupé d'origine tant qu'aucun pays n'est choisi : c'est la France (et la ligne de démarrage, plus bas).
rm -f "$racine/etc/modprobe.d/rfkill_default.conf"
sed -i 's/^WirelessEnabled=.*/WirelessEnabled=true/' "$racine/var/lib/NetworkManager/NetworkManager.state"
# L'assistant du premier démarrage attendrait un clavier ; les mises à jour automatiques attendraient internet.
# mask et non disable : au premier démarrage, systemd réactive ce qui n'est que désactivé.
touch "$racine/etc/cloud/cloud-init.disabled"
rm -f "$racine/etc/ssh/sshd_config.d/rename_user.conf"      # « aucun utilisateur n'est réglé », affiché à chaque connexion
dans systemctl mask userconfig.service sshswitch.service apt-daily.timer apt-daily-upgrade.timer man-db.timer \
	NetworkManager-wait-online.service rpi-eeprom-update.service bluetooth.service
dans systemctl enable ssh.service nginx.service nftables.service groutte-secrets.service groutte-adresse.service groutte-reseau.service groutte-appli.service \
	groutte-sauvegarde.timer groutte-heure.path

echo "== L'appli"
mkdir -p "$racine/srv/groutte"
sh "$ici/empaqueter.sh" "$version" > "$travail/code.tar"
chroot "$racine" /usr/local/sbin/groutte-poser-code < "$travail/code.tar"
rm -rf "$racine/srv/groutte/code-precedent"
dans chown appli:appli /srv/groutte /srv/groutte/app

echo "== Fermeture"
rm -f "$racine/usr/sbin/policy-rc.d" "$racine/etc/resolv.conf" "$racine"/etc/ssh/ssh_host_*
if [ -e "$travail/resolv.conf" ] || [ -L "$travail/resolv.conf" ]; then mv "$travail/resolv.conf" "$racine/etc/resolv.conf"; fi
rm -rf "$racine"/var/log/*.log "$racine"/var/log/apt/* "$racine"/root/.bash_history
touch "$racine/var/lib/systemd/timesync/clock"       # au plus tôt, la Raspberry se croit le jour de la fabrication
for point in dev/pts dev proc sys; do umount "$racine/$point"; done
# La place libre remplie de zéros, pour que l'image se compresse bien.
dd if=/dev/zero of="$racine/zeros" bs=4M status=none 2>/dev/null || true
rm -f "$racine/zeros"
umount "$racine"

echo "== La partition de démarrage"
demarrage="$sortie@@${debuts[0]}"
mtype -i "$demarrage" ::/cmdline.txt | tr -d '\r\n' > "$travail/cmdline.txt"
echo " cfg80211.ieee80211_regdom=FR rfkill.default_state=1" >> "$travail/cmdline.txt"
mcopy -o -i "$demarrage" "$travail/cmdline.txt" ::/cmdline.txt
python3 "$ici/personnaliser.py" --fichier-vide > "$travail/groutte-secrets.bin"
mcopy -o -i "$demarrage" "$travail/groutte-secrets.bin" ::/groutte-secrets.bin
# personnaliser.py écrit au même endroit sans lire le système de fichiers : le fichier doit être d'un seul tenant.
python3 - "$sortie" "$travail/groutte-secrets.bin" <<'PY'
import mmap, sys
vide = open(sys.argv[2], "rb").read()
with open(sys.argv[1], "rb") as f, mmap.mmap(f.fileno(), 1 << 30, access=mmap.ACCESS_READ) as m:
    if m.find(vide) < 0:
        raise SystemExit("le fichier réservé aux secrets est en morceaux : recommencer")
PY
# La même image compressée : c'est elle qu'on donne à personnaliser.py.
# En morceaux de 300 Mo : la bibliothèque du projet refuse les fichiers de plus de 500 Mo.
xz -6 -T0 -kf "$sortie"
split -b 300M -a 1 --numeric-suffixes=1 "$sortie.xz" "$sortie.xz."
echo "Image prête : $sortie.xz ($(git -C "$ici" rev-parse --short "$version"))"
