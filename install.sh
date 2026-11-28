#!/usr/bin/env bash
# Sync the TV's apps, package the launcher and install it on an LG TV in Developer Mode.
#   TV_HOST=192.168.1.50 ./install.sh
# One-time setup (Developer Mode app open on the TV, Key Server on):
#   ares-setup-device -a lgtv -i "{'host':'$TV_HOST','port':'9922','username':'prisoner'}"
#   ares-novacom --device lgtv --getkey          # enter the passphrase shown on the TV
#   ares-setup-device -m lgtv -i "{'privatekey':'lgtv_webos','passphrase':'<passphrase>'}"
set -euo pipefail
cd "$(dirname "$0")"
: "${TV_HOST:?set TV_HOST to the TV IP address, e.g. TV_HOST=192.168.1.50 $0}"
DEVICE="${DEVICE:-lgtv}"
APP_ID=com.gathin.tvhome

# LG's webOS CLI: use it from PATH, otherwise fetch it with npx.
ares() {
  if command -v "ares-$1" >/dev/null; then "ares-$1" "${@:2}"
  else npx -y -p @webos-tools/cli "ares-$1" "${@:2}"; fi
}

PY="${PY:-python3}"
if [ ! -x venv/bin/python ]; then
  # First run on a fresh machine: create the Python env sync-apps.py needs.
  python3 -m venv venv
  venv/bin/pip install -q websockets
fi
[ -x venv/bin/python ] && PY=venv/bin/python
"$PY" sync-apps.py "$TV_HOST"

if [ ! -f app/icon.png ]; then
  # The webOS app list wants PNG icons: 80px and 130px. The icons are bundled
  # in this repo, so this only runs if they were deleted.
  if command -v sips >/dev/null; then            # macOS
    sips -s format png -z 80 80 assets/icon.jpg --out app/icon.png >/dev/null
    sips -s format png -z 130 130 assets/icon.jpg --out app/largeIcon.png >/dev/null
  elif command -v magick >/dev/null; then        # ImageMagick 7
    magick assets/icon.jpg -resize 80x80 app/icon.png
    magick assets/icon.jpg -resize 130x130 app/largeIcon.png
  elif command -v convert >/dev/null; then       # ImageMagick 6
    convert assets/icon.jpg -resize 80x80 app/icon.png
    convert assets/icon.jpg -resize 130x130 app/largeIcon.png
  else
    echo "app/icon.png is missing and no image tool (sips/ImageMagick) was found." >&2
    echo "Restore the bundled icons with: git checkout -- app/icon.png app/largeIcon.png" >&2
    exit 1
  fi
fi

rm -rf build && mkdir build
ares package app -o build
shopt -s nullglob
IPKS=(build/"${APP_ID}"_*.ipk)
if [ ${#IPKS[@]} -eq 0 ]; then
  echo "Failed to find packaged .ipk in build/" >&2
  exit 1
fi
ares install -d "$DEVICE" "${IPKS[0]}"
ares launch -d "$DEVICE" "$APP_ID"
echo "Installed. Hold a number key on the remote while it is open to make it a one-press shortcut."
