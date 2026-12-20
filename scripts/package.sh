#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST_DIR="$ROOT/dist"
VERSION="$(node -p "require('$ROOT/manifest.json').version")"
MODE="default"
if [[ "${1:-}" == "--store" ]]; then
  MODE="store"
  ZIP_NAME="gear-ai-hub-v${VERSION}-store.zip"
else
  ZIP_NAME="gear-ai-hub-v${VERSION}.zip"
fi
STAGE_DIR="$DIST_DIR/stage"

rm -rf "$STAGE_DIR" "$DIST_DIR/$ZIP_NAME"
mkdir -p "$STAGE_DIR"

# Copy only runtime extension files (exclude dev scripts, docs, dist)
cp "$ROOT/manifest.json" "$STAGE_DIR/"
cp -R "$ROOT/background" "$STAGE_DIR/"
cp -R "$ROOT/content" "$STAGE_DIR/"
cp -R "$ROOT/shared" "$STAGE_DIR/"
cp -R "$ROOT/sidepanel" "$STAGE_DIR/"
cp -R "$ROOT/options" "$STAGE_DIR/"
cp -R "$ROOT/icons" "$STAGE_DIR/"

# Include README & INSTALLATION guide only in standard (non-store) archive
if [[ "$MODE" != "store" ]]; then
  mkdir -p "$STAGE_DIR/docs"
  cp "$ROOT/docs/INSTALLATION.md" "$STAGE_DIR/docs/"
  cp "$ROOT/README.md" "$STAGE_DIR/"
fi

# Create clean zip archive
(
  cd "$STAGE_DIR"
  zip -r -q "$DIST_DIR/$ZIP_NAME" .
)
rm -rf "$STAGE_DIR"

echo "Packaged: $DIST_DIR/$ZIP_NAME ($(du -h "$DIST_DIR/$ZIP_NAME" | awk '{print $1}'))"
