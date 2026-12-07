#!/usr/bin/env bash
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "Usage: $0 <CHROME_EXTENSION_ID> [DOSSIER_DESTINATION]"
  echo "Exemple: $0 abcdefghijklmnopqrstuvwxyzabcdef ~/GPX_Organizer"
  exit 1
fi

EXT_ID="$1"
DEST_DIR="$(python3 -c 'import os, sys; print(os.path.abspath(os.path.expanduser(sys.argv[1])))' "${2:-$HOME/GPX_Organizer}")"
HOST_NAME="com.strava.gpx_sorter"
INSTALL_DIR="$HOME/.local/share/gpx-event-organizer"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

mkdir -p "$INSTALL_DIR" "$DEST_DIR"
cp "$SCRIPT_DIR/gpx_host.py" "$INSTALL_DIR/gpx_host.py"
chmod +x "$INSTALL_DIR/gpx_host.py"

python3 - "$DEST_DIR" "$INSTALL_DIR/config.json" <<'PY'
import json, sys
with open(sys.argv[2], "w", encoding="utf-8") as f:
    json.dump({"dest_dir": sys.argv[1]}, f, indent=2, ensure_ascii=False)
PY

register_host() {
  local target_dir="$1"
  mkdir -p "$target_dir"
  cat > "$target_dir/$HOST_NAME.json" <<EOF
{
  "name": "$HOST_NAME",
  "description": "Classement et datation automatique des GPX",
  "path": "$INSTALL_DIR/gpx_host.py",
  "type": "stdio",
  "allowed_origins": [
    "chrome-extension://$EXT_ID/"
  ]
}
EOF
  echo "Enregistré : $target_dir/$HOST_NAME.json"
}

if [[ "$(uname -s)" == "Darwin" ]]; then
  register_host "$HOME/Library/Application Support/Google/Chrome/NativeMessagingHosts"
  [ -d "$HOME/Library/Application Support/Chromium" ] && register_host "$HOME/Library/Application Support/Chromium/NativeMessagingHosts"
  [ -d "$HOME/Library/Application Support/BraveSoftware/Brave-Browser" ] && register_host "$HOME/Library/Application Support/BraveSoftware/Brave-Browser/NativeMessagingHosts"
else
  register_host "$HOME/.config/google-chrome/NativeMessagingHosts"
  [ -d "$HOME/.config/chromium" ] && register_host "$HOME/.config/chromium/NativeMessagingHosts"
  [ -d "$HOME/.config/BraveSoftware/Brave-Browser" ] && register_host "$HOME/.config/BraveSoftware/Brave-Browser/NativeMessagingHosts"
fi

echo "OK -> Les GPX seront enregistrés dans : $DEST_DIR"
