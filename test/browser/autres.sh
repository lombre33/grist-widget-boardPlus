#!/bin/sh
# Les essais du navigateur dans Firefox et WebKit (le moteur de Safari), par l'image officielle de Playwright (Docker). `sh test/browser/autres.sh webkit "note|cadre"` : un moteur, puis les mots de run.cjs.
set -e
here=$(cd "$(dirname "$0")/../.." && pwd)
engine=${1:-firefox}
modules=$(dirname "$(dirname "$(node -p "require.resolve('playwright')")")")
version=$(node -p "require('playwright/package.json').version")
# Les gros fichiers pris au réseau par les essais (polices, ECharts, PDF.js) : ceux que Chromium a déjà gardés servent aussi.
tmp=$(node -p "require('os').tmpdir()")
cache="$tmp/boardplus-essais"
mkdir -p "$cache"
cp "$tmp"/boardplus-*.* "$cache"/ 2>/dev/null || true
exec docker run --rm --ipc=host --network=host -e HOME=/root -e BROWSER="$engine" -e NODE_PATH="$modules" -e PLAYWRIGHT_BROWSERS_PATH=/ms-playwright \
  -e VITE="$VITE" -e WORKERS="$WORKERS" -e SEEDS="$SEEDS" -e SHOTS="$SHOTS" -e SCALE="$SCALE" -e FEATURE="$FEATURE" -e SLOW="$SLOW" \
  -e TMPDIR="$cache" -v "$cache:$cache" -v "$here:$here" -v "$modules:$modules:ro" -w "$here" "mcr.microsoft.com/playwright:v$version-noble" node test/browser/run.cjs "$2"
