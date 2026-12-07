#!/usr/bin/env bash
set -euo pipefail

OWNER="${GH_OWNER:-TheShadowNinjaGMD}"
REPO="${GH_REPO:-ChessCheatCheck}"
BRANCH="${GH_BRANCH:-main}"
MSG="${1:-Update ChessCheatCheck}"
DESC="Statistical fair-play analysis of public Chess.com data, in a liquid-glass UI."

cd "$(dirname "$0")"

say()  { printf '\033[1;34m▸\033[0m %s\n' "$*"; }
ok()   { printf '\033[1;32m✓\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m!\033[0m %s\n' "$*"; }
die()  { printf '\033[1;31m✗\033[0m %s\n' "$*" >&2; exit 1; }

command -v git >/dev/null || die "git is not installed."

if [ -d node_modules ] && command -v npm >/dev/null; then
  say "Checking the production build..."
  npm run build --silent >/dev/null || die "Build failed. Fix it before pushing."
  ok "Build passes"
fi

if [ ! -d .git ]; then
  say "Initialising git repository..."
  git init -q
fi
git checkout -q -B "$BRANCH" 2>/dev/null || git branch -M "$BRANCH"

REMOTE_URL="https://github.com/$OWNER/$REPO.git"
if ! git remote get-url origin >/dev/null 2>&1; then
  if command -v gh >/dev/null && gh auth status >/dev/null 2>&1; then
    if gh repo view "$OWNER/$REPO" >/dev/null 2>&1; then
      say "Repo $OWNER/$REPO already exists, linking it..."
      git remote add origin "$REMOTE_URL"
    else
      say "Creating github.com/$OWNER/$REPO..."
      gh repo create "$OWNER/$REPO" --public --description "$DESC" >/dev/null
      git remote add origin "$REMOTE_URL"
      ok "Repo created"
    fi
  else
    warn "GitHub CLI not available or not logged in. Create an empty repo at https://github.com/new named '$REPO', then re-run."
    git remote add origin "$REMOTE_URL"
  fi
fi

git add -A
if git diff --cached --quiet; then
  warn "Nothing new to commit."
else
  git commit -q -m "$MSG"
  ok "Committed: $MSG"
fi

say "Pushing to origin/$BRANCH..."
git push -u origin "$BRANCH"
ok "Pushed"

if command -v gh >/dev/null && gh auth status >/dev/null 2>&1; then
  gh api -X POST "repos/$OWNER/$REPO/pages" -f build_type=workflow >/dev/null 2>&1 \
    || gh api -X PUT "repos/$OWNER/$REPO/pages" -f build_type=workflow >/dev/null 2>&1 \
    || true
fi

echo
ok "Repo:  https://github.com/$OWNER/$REPO"
ok "Site:  https://$(echo "$OWNER" | tr '[:upper:]' '[:lower:]').github.io/$REPO/  (live after the Pages workflow finishes, ~1 min)"
