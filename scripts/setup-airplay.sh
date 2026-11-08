#!/usr/bin/env bash
# One-time setup for AirPlay speakers in the Mac app (this machine only):
# a Python venv with pyatv, plus ffmpeg from Homebrew.
set -euo pipefail
cd "$(dirname "$0")/.."

# Same location the app looks in (dev and packaged).
VENV="$HOME/Library/Application Support/Radio Project/airplay-venv"
mkdir -p "$(dirname "$VENV")"
if [ ! -x "$VENV/bin/python" ]; then
  echo "Creating $VENV ..."
  python3 -m venv "$VENV"
fi
if ! "$VENV/bin/python" -c "import pyatv" 2>/dev/null; then
  "$VENV/bin/pip" install --quiet --upgrade pip
  "$VENV/bin/pip" install --quiet pyatv
fi
if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "Installing ffmpeg (Homebrew)..."
  brew install ffmpeg
fi
echo "AirPlay ready."
