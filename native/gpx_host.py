#!/usr/bin/env python3
import json
import os
import re
import struct
import sys
from datetime import datetime
from pathlib import Path

CONFIG_PATH = Path(__file__).resolve().parent / "config.json"


def read_message():
    raw_len = sys.stdin.buffer.read(4)
    if not raw_len or len(raw_len) < 4:
        return None
    msg_len = struct.unpack("=I", raw_len)[0]
    raw_msg = sys.stdin.buffer.read(msg_len)
    return json.loads(raw_msg.decode("utf-8"))


def send_message(payload: dict):
    encoded = json.dumps(payload).encode("utf-8")
    sys.stdout.buffer.write(struct.pack("=I", len(encoded)))
    sys.stdout.buffer.write(encoded)
    sys.stdout.buffer.flush()


def safe_segment(name: str, fallback: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9._-]+", "_", (name or "").strip())
    cleaned = cleaned.strip("._")
    if not cleaned or cleaned in (".", ".."):
        return fallback
    return cleaned[:100]


def safe_folder_parts(raw_folder: str) -> list[str]:
    normalized = (raw_folder or "").replace("\\", "/")
    parts = []
    for part in normalized.split("/"):
        cleaned = safe_segment(part, "")
        if cleaned:
            parts.append(cleaned)
    return parts


def main():
    try:
        msg = read_message()
        if not msg:
            return

        config = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
        base_dir = Path(config["dest_dir"]).expanduser().resolve()

        folder_parts = safe_folder_parts(msg.get("folder", ""))
        filename = safe_segment(msg.get("fileBaseName", ""), "trace.gpx")
        if not filename.lower().endswith(".gpx"):
            filename += ".gpx"

        target_dir = base_dir.joinpath(*folder_parts).resolve() if folder_parts else base_dir
        if base_dir != target_dir and base_dir not in target_dir.parents:
            raise ValueError("Chemin de destination non autorisé.")
        target_dir.mkdir(parents=True, exist_ok=True)

        dest = target_dir / filename
        stem, suffix = dest.stem, dest.suffix
        counter = 1
        while dest.exists():
            dest = target_dir / f"{stem}_{counter}{suffix}"
            counter += 1

        dest.write_text(msg["gpxXml"], encoding="utf-8")

        # Aligne la date système du fichier sur la date GPS (tolère les montages réseau SMB)
        start_iso = msg.get("startIso")
        if start_iso:
            try:
                ts = datetime.fromisoformat(start_iso.replace("Z", "+00:00")).timestamp()
                os.utime(dest, (ts, ts))
            except OSError:
                pass

        send_message({"ok": True, "path": str(dest)})
    except Exception as exc:
        send_message({"ok": False, "error": str(exc)})


if __name__ == "__main__":
    main()
