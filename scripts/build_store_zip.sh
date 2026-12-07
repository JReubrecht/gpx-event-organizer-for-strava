#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MANIFEST_PATH="$ROOT_DIR/manifest.json"
DIST_DIR="$ROOT_DIR/dist"

if [ ! -f "$MANIFEST_PATH" ]; then
  echo "Erreur : manifest.json introuvable dans $ROOT_DIR" >&2
  exit 1
fi

if command -v node >/dev/null 2>&1; then
  VERSION="$(node -e "console.log(JSON.parse(require('fs').readFileSync(process.argv[1], 'utf8')).version)" "$MANIFEST_PATH")"
elif command -v python3 >/dev/null 2>&1; then
  VERSION="$(python3 -c "import json, sys; print(json.load(open(sys.argv[1], encoding='utf-8'))['version'])" "$MANIFEST_PATH")"
else
  VERSION="$(grep -o '"version"[[:space:]]*:[[:space:]]*"[^"]*"' "$MANIFEST_PATH" | head -n 1 | sed -E 's/.*"([^"]+)"$/\1/')"
fi

if [ -z "$VERSION" ]; then
  echo "Erreur : impossible de lire la version dans manifest.json" >&2
  exit 1
fi

mkdir -p "$DIST_DIR"
OUTPUT_ZIP="$DIST_DIR/gpx-event-organizer-v${VERSION}.zip"
rm -f "$OUTPUT_ZIP"

FILES=(
  "manifest.json"
  "background.js"
  "content.js"
  "popup.html"
  "popup.js"
  "icons/icon16.png"
  "icons/icon48.png"
  "icons/icon128.png"
)

cd "$ROOT_DIR"
for f in "${FILES[@]}"; do
  if [ ! -f "$f" ]; then
    echo "Erreur : fichier requis manquant : $f" >&2
    exit 1
  fi
done

if command -v zip >/dev/null 2>&1; then
  zip -q -X "$OUTPUT_ZIP" "${FILES[@]}"
elif command -v powershell.exe >/dev/null 2>&1; then
  WIN_ROOT="$(cygpath -w "$ROOT_DIR" 2>/dev/null || printf '%s' "$ROOT_DIR")"
  WIN_ZIP="$(cygpath -w "$OUTPUT_ZIP" 2>/dev/null || printf '%s' "$OUTPUT_ZIP")"
  powershell.exe -NoProfile -NonInteractive -Command "
    Add-Type -AssemblyName System.IO.Compression
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    \$root = '$WIN_ROOT'
    \$outZip = '$WIN_ZIP'
    \$files = @('manifest.json','background.js','content.js','popup.html','popup.js','icons/icon16.png','icons/icon48.png','icons/icon128.png')
    \$fs = [System.IO.File]::Open(\$outZip, [System.IO.FileMode]::Create)
    try {
      \$archive = New-Object System.IO.Compression.ZipArchive(\$fs, [System.IO.Compression.ZipArchiveMode]::Create, \$false)
      try {
        foreach (\$rel in \$files) {
          \$src = [System.IO.Path]::Combine(\$root, (\$rel -replace '/', '\'))
          [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(\$archive, \$src, \$rel, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
        }
      } finally {
        \$archive.Dispose()
      }
    } finally {
      \$fs.Dispose()
    }
  "
else
  echo "Erreur : aucun outil de compression compatible (zip, powershell.exe) trouvé." >&2
  exit 1
fi

echo "Archive Store générée : $OUTPUT_ZIP"
