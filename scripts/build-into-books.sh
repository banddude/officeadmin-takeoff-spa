#!/usr/bin/env bash
# Build the ProTakeoff SPA and stage the bundle into officeadmin-books/public/takeoff.
#
# Usage:
#   scripts/build-into-books.sh [path-to-officeadmin-books]
#   BOOKS_REPO=~/code/officeadmin-books scripts/build-into-books.sh
#
# What it does:
#   1. npm ci + vite build in frontend/ with base=/takeoff/ (Books serves the
#      bundle at https://books.officeadmin.io/takeoff/ via a next.config rewrite).
#   2. Records sha256 + sizes of the fresh dist into dist.SHA256SUMS so the
#      shipped bundle in officeadmin-books can always be traced back to a
#      commit of THIS repo.
#   3. Replaces officeadmin-books/public/takeoff with the fresh dist
#      (leaves git staging/committing to you -- review the diff, then commit
#      on a branch of officeadmin-books referencing this repo's commit SHA).
#
# IMPORTANT: run this from the branch that actually ships (local-authless /
# main of banddude/officeadmin-takeoff-spa), NOT from the third-party
# upstream (ilirkl/protakeoff-public) -- upstream still has Clerk auth and
# Tauri-only code paths and does not include the Books integration.

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BOOKS_REPO="${1:-${BOOKS_REPO:-$HOME/code/officeadmin-books}}"
TARGET="$BOOKS_REPO/public/takeoff"

if [ ! -d "$BOOKS_REPO/.git" ]; then
  echo "officeadmin-books repo not found at: $BOOKS_REPO" >&2
  echo "Pass the path as arg 1 or set BOOKS_REPO." >&2
  exit 1
fi

cd "$REPO_ROOT/frontend"

echo "==> Building SPA (commit $(git -C "$REPO_ROOT" rev-parse --short HEAD), branch $(git -C "$REPO_ROOT" rev-parse --abbrev-ref HEAD))"
npm ci
npx vite build --base=/takeoff/

echo "==> Recording bundle manifest"
( cd dist && find . -type f -exec sha256sum {} \; | sort -k2 ) > "$REPO_ROOT/dist.SHA256SUMS"
echo "source-commit: $(git -C "$REPO_ROOT" rev-parse HEAD)" >> "$REPO_ROOT/dist.SHA256SUMS"

echo "==> Staging into $TARGET"
rm -rf "$TARGET"
mkdir -p "$TARGET"
cp -R dist/. "$TARGET/"
cp "$REPO_ROOT/dist.SHA256SUMS" "$TARGET/BUNDLE-MANIFEST.txt"

echo
echo "Done. Now in $BOOKS_REPO:"
echo "  git checkout -b takeoff/<fix-name>"
echo "  git add public/takeoff"
echo "  git commit  # reference source commit $(git -C "$REPO_ROOT" rev-parse --short HEAD) of banddude/officeadmin-takeoff-spa"
echo "  open a PR -- never push the bundle straight to master"
