#!/usr/bin/env bash
# Render rooms and convert to web JPGs (with a soft bloom).
# Usage: bash scenes/render_all.sh [--preview] [room ...]
cd "$(dirname "$0")/.."
BLENDER="${BLENDER:-C:/Program Files/Blender Foundation/Blender 5.3/blender.exe}"
PREV=""
if [ "$1" = "--preview" ]; then PREV="--preview"; shift; fi
ROOMS="${@:-lab sectorb archives medbay control core vents biowaste coldstore}"
for r in $ROOMS; do
  echo "== $r"
  "$BLENDER" -b -P "scenes/$r.py" -- $PREV 2>&1 | grep -E "^\[|Error:|Traceback|File \"" | grep -v faceit
  for f in scenes/out/${r}_*.png; do
    case "$f" in *_preview.png) [ -z "$PREV" ] && continue;; *) [ -n "$PREV" ] && continue;; esac
    node=$(basename "$f" .png); node=${node#${r}_}; node=${node%_preview}
    mkdir -p "public/rooms/$r"
    ffmpeg -y -loglevel error -i "$f" -filter_complex \
      "[0]format=gbrp,split[a][b];[b]colorlevels=rimin=0.6:gimin=0.6:bimin=0.6,gblur=sigma=24[g];[a][g]blend=all_mode=screen:all_opacity=0.55,eq=contrast=1.04:saturation=1.08" \
      -q:v 3 "public/rooms/$r/$node.jpg"
    echo "   -> public/rooms/$r/$node.jpg"
  done
done
