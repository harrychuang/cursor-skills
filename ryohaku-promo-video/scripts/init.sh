#!/usr/bin/env bash
# ryohaku-promo-video · set up a working folder
#   bash init.sh <working-folder>
# Copies the page template into <dir>/video/, a shots.mjs to edit, and installs puppeteer-core there.
# Never overwrites a file that already exists, so it is safe to run again.
set -euo pipefail
SKILL="$(cd "$(dirname "$0")/.." && pwd)"
DIR="${1:?usage: init.sh <working-folder>}"
mkdir -p "$DIR"/{clips,stills,music,shots,out,video/seq}
for f in index.html engine.js patterns.js scenes.js; do
  [ -e "$DIR/video/$f" ] || cp "$SKILL/assets/template/$f" "$DIR/video/$f"
done
[ -e "$DIR/shots.mjs" ] || cp "$SKILL/assets/shots.example.mjs" "$DIR/shots.mjs"
cd "$DIR"
[ -e package.json ] || printf '{ "name": "promo-video", "private": true, "type": "module" }\n' > package.json
[ -d node_modules/puppeteer-core ] || npm i --silent --no-audit --no-fund puppeteer-core@23 >/dev/null
for t in ffmpeg ffprobe python3 node; do command -v "$t" >/dev/null || echo "missing: $t"; done
python3 -c "import numpy" 2>/dev/null || echo "missing: numpy (pip install numpy)"
python3 -c "import PIL" 2>/dev/null || echo "missing: Pillow (pip install pillow) — contact sheets need it"
node -e "import('$SKILL/scripts/rec.mjs').then(m=>console.log('chromium:', m.findChrome()))"
echo "ready: $DIR"
