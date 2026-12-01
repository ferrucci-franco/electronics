#!/usr/bin/env bash
# Offline copy of quadrature-encoder-animation: site/quadrature-encoder-animation/quadrature-encoder-animation_<commit>.zip,
# a folder quadrature-encoder-animation/ that works without Internet (no external library: index.html and its .js files).
# Run from the repository root after the site is assembled:
#   .github/scripts/offline-quadrature-encoder.sh site
set -euo pipefail
SITE="$(cd "${1:-site}" && pwd)"
APP=quadrature-encoder-animation
SHA=$(git log -1 --format=%h --abbrev=7 -- "$APP")
# the published page shows the link to its zip
sed -i "s/const BUILD_COMMIT = '';/const BUILD_COMMIT = '$SHA';/" "$SITE/$APP/index.html"
grep -q "const BUILD_COMMIT = '$SHA';" "$SITE/$APP/index.html"

WORK=$(mktemp -d)
OFF="$WORK/$APP"
mkdir -p "$OFF"
cp "$SITE/$APP"/index.html "$SITE/$APP"/*.js "$OFF/"
test -f "$OFF/encoder_svg.js"
test -f "$OFF/fullscreen.js"
cat > "$OFF/LISEZMOI-README-LEAME.txt" <<TXT
Codeur incrémental — animation interactive, version hors ligne ($SHA)
Ouvrir index.html dans un navigateur (Chrome, Edge, Firefox, Safari) : fonctionne sans Internet.

Incremental encoder — interactive animation, offline version ($SHA)
Open index.html in a browser (Chrome, Edge, Firefox, Safari): works without Internet.

Encoder incremental — animación interactiva, versión sin conexión ($SHA)
Abrir index.html en un navegador (Chrome, Edge, Firefox, Safari): funciona sin Internet.

https://ferrucci-lab.com/quadrature-encoder-animation/
TXT
(cd "$WORK" && zip -qr "$SITE/$APP/${APP}_$SHA.zip" "$APP")
rm -rf "$WORK"
ls -l "$SITE/$APP/${APP}_$SHA.zip"
