#!/usr/bin/env bash
# Mengunduh sumber aset Quaternius (CC0) ke sumber-aset/quaternius/ untuk scripts/siapkan-model.mjs.
#   Universal Base Characters [Standard]   — badan pria & wanita + rambut (https://quaternius.itch.io/universal-base-characters)
#   Universal Animation Library [Standard] — UAL1_Standard.glb (https://quaternius.itch.io/universal-animation-library)
#   Universal Animation Library 2 [Standard] — UAL2_Standard.glb (https://quaternius.itch.io/universal-animation-library-2)
# Memakai alur unduhan gratis itch.io ("No thanks, just take me to the downloads").
# Bila alur ini berubah, unduh zip [Standard] secara manual dari halaman di atas lalu jalankan:
#   bash scripts/unduh-quaternius.sh --dari-zip <ubc.zip> <ual1.zip> <ual2.zip>
# Butuh: curl, python3, unzip. Folder sumber-aset/ tidak di-commit (.gitignore).
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=sumber-aset/quaternius
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

json_get() { python3 -I -c 'import sys,json;print(json.load(sys.stdin)[sys.argv[1]])' "$1"; }
csrf_of() { grep -o 'name="csrf_token" value="[^"]*"' "$1" | head -1 | sed 's/.*value="//;s/"$//'; }

# unduh <slug-itch> <pola-nama-zip> <berkas-keluaran>
unduh() {
  local g="$1" pat="$2" out="$3" jar="$TMP/cj-$1.txt"
  curl -sSL --max-time 60 -c "$jar" -b "$jar" -o "$TMP/page-$g.html" "https://quaternius.itch.io/$g"
  local url
  url=$(curl -sS --max-time 60 -b "$jar" -c "$jar" -X POST --form-string "csrf_token=$(csrf_of "$TMP/page-$g.html")" \
    "https://quaternius.itch.io/$g/download_url" | json_get url)
  curl -sS --max-time 60 -b "$jar" -c "$jar" -o "$TMP/dl-$g.html" "$url"
  local uid
  uid=$(python3 -I - "$TMP/dl-$g.html" "$pat" <<'PY'
import re, sys
s = open(sys.argv[1], encoding='utf-8', errors='replace').read()
for m in re.finditer(r'data-upload_id="(\d+)"', s):
    seg = s[max(0, m.start() - 1500):m.start() + 1500]
    if any(sys.argv[2] in n for n in re.findall(r'title="([^"]+\.zip)"', seg)):
        print(m.group(1)); break
PY
)
  [ -n "$uid" ] || { echo "Berkas '$pat' tidak ditemukan di halaman unduhan $g" >&2; exit 1; }
  local cdn
  cdn=$(curl -sS --max-time 60 -b "$jar" -c "$jar" -X POST -H "Referer: $url" -H "X-Requested-With: XMLHttpRequest" \
    --form-string "csrf_token=$(csrf_of "$TMP/dl-$g.html")" "https://quaternius.itch.io/$g/file/$uid?source=game_download" | json_get url)
  curl -sS --max-time 900 -o "$out" "$cdn"
  echo "✓ $g → $(du -h "$out" | cut -f1)"
}

if [ "${1:-}" = "--dari-zip" ]; then
  UBC="$2"; UAL1="$3"; UAL2="$4"
else
  UBC="$TMP/ubc.zip"; UAL1="$TMP/ual1.zip"; UAL2="$TMP/ual2.zip"
  unduh universal-base-characters "Standard" "$UBC"
  unduh universal-animation-library "Standard" "$UAL1"
  unduh universal-animation-library-2 "Standard" "$UAL2"
fi

mkdir -p "$TMP/x/ubc" "$TMP/x/ual1" "$TMP/x/ual2" "$OUT/ubc/rambut" "$OUT/ual1" "$OUT/ual2"
unzip -q -o "$UBC" -d "$TMP/x/ubc"; unzip -q -o "$UAL1" -d "$TMP/x/ual1"; unzip -q -o "$UAL2" -d "$TMP/x/ual2"
pick() { find "$1" -type f -name "$2" | head -1; }
for f in Superhero_Male_FullBody.gltf Superhero_Male_FullBody.bin Superhero_Female_FullBody.gltf Superhero_Female_FullBody.bin T_Eye_Brown.png; do
  cp "$(pick "$TMP/x/ubc" "$f")" "$OUT/ubc/"
done
cp "$(pick "$TMP/x/ubc" 'License*.txt')" "$OUT/ubc/"
for h in Hair_SimpleParted Hair_Long Hair_Buns Hair_Buzzed; do
  src=$(find "$TMP/x/ubc" -path '*Rigged to Head Bone*' -name "$h.gltf" | head -1)
  cp "$src" "${src%.gltf}.bin" "$OUT/ubc/rambut/"
done
cp "$(pick "$TMP/x/ual1" UAL1_Standard.glb)" "$(pick "$TMP/x/ual1" License.txt)" "$OUT/ual1/"
cp "$(pick "$TMP/x/ual2" UAL2_Standard.glb)" "$(pick "$TMP/x/ual2" License.txt)" "$OUT/ual2/"
echo "✓ sumber aset siap di $OUT — lanjutkan: npm run model"
