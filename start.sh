#!/usr/bin/env bash
# MUJDOOM – spuštění (Linux / macOS)
cd "$(dirname "$0")/game"
PORT=8765
URL="http://127.0.0.1:$PORT/index.html"
PY=$(command -v python3 || command -v python)
if [ -z "$PY" ]; then echo "Chybí Python 3 (sudo dnf install python3)"; exit 1; fi
"$PY" -m http.server $PORT --bind 127.0.0.1 >/dev/null 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT INT TERM
sleep 1
(xdg-open "$URL" || open "$URL") >/dev/null 2>&1 &
echo "MUJDOOM běží na $URL  (Ctrl+C ukončí)"
wait $SRV
