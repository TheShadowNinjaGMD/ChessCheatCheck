#!/usr/bin/env bash
# Commit and push ChessCheatCheck to GitHub, creating the repo and enabling Pages if needed.
#
#   ./pushtogithub.sh                      -> commits with a default message
#   ./pushtogithub.sh "Tweak the ring"     -> commits with your message
#
# Optional overrides:  GH_OWNER=you GH_REPO=name GH_BRANCH=main ./pushtogithub.sh
set -euo pipefail

OWNER="${GH_OWNER:-TheShadowNinjaGMD}"
REPO="${GH_REPO:-chesscheatcheck}"
BRANCH="${GH_BRANCH:-main}"
MSG="${1:-Update ChessCheatCheck}"
DESC="Statistical fair-play analysis of public Chess.com data, in a liquid-glass UI."

cd "$(dirname "$0")"

say()  { printf '\033[1;34m▸\033[0m %s\n' "$*"; }
ok()   { printf '\033[1;32m✓\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m!\033[0m %s\n' "$*"; }
die()  { printf '\033[1;31m✗\033[0m %s\n' "$*" >&2; exit 1; }

command -v git >/dev/null || die "git is not installed."

# 1. make sure it still builds (only if dependencies are installed)
if [ -d node_modules ] && command -v npm >/dev/null; then
  say "Checking the production build…"
  npm run build --silent >/dev/null || die "Build failed. Fix it before pushing."
  ok "Build passes"
fi

# 2. repo + branch
if [ ! -d .git ]; then
  say "Initialising git repository…"
  git init -q
fi
git checkout -q -B "$BRANCH" 2>/dev/null || git branch -M "$BRANCH"

# 3. remote (create the GitHub repo with gh if it doesn't exist yet)
REMOTE_URL="https://github.com/$OWNER/$REPO.git"
if ! git remote get-url origin >/dev/null 2>&1; then
  if command -v gh >/dev/null && gh auth status >/dev/null 2>&1; then
    if gh repo view "$OWNER/$REPO" >/dev/null 2>&1; then
      say "Repo $OWNER/$REPO already exists, linking it…"
      git remote add origin "$REMOTE_URL"
    else
      say "Creating github.com/${OWNER}/${REPO}…"
      gh repo create "$OWNER/$REPO" --public --description "$DESC" >/dev/null
      git remote add origin "$REMOTE_URL"
      ok "Repo created"
    fi
  else
    warn "GitHub CLI not available or not logged in. Create an empty repo at https://github.com/new named '$REPO', then re-run."
    git remote add origin "$REMOTE_URL"
  fi
fi

# 4. commit
git add -A
if git diff --cached --quiet; then
  warn "Nothing new to commit."
else
  git commit -q -m "$MSG"
  ok "Committed: $MSG"
fi

# 5. push (if GitHub already has commits we don't, rebase onto them; never force-push)
say "Pushing to origin/${BRANCH}…"
if PUSH_OUT=$(git push -u origin "$BRANCH" 2>&1); then
  echo "$PUSH_OUT"
elif echo "$PUSH_OUT" | grep -qE "fetch first|non-fast-forward|rejected"; then
  warn "GitHub already has commits that aren't here. Rebasing your work on top of them (your files win any conflict)…"
  git fetch -q origin "$BRANCH"
  if ! git pull -q --rebase -X theirs origin "$BRANCH"; then
    git rebase --abort >/dev/null 2>&1 || true
    die "Couldn't merge automatically. Run 'git pull --rebase origin ${BRANCH}', fix any conflicts, then re-run this script."
  fi
  git push -u origin "$BRANCH"
else
  echo "$PUSH_OUT" >&2
  die "Push failed. If it's an authentication error, run 'gh auth login' and try again."
fi
ok "Pushed"

# 6. enable GitHub Pages (deployed by .github/workflows/pages.yml)
if command -v gh >/dev/null && gh auth status >/dev/null 2>&1; then
  gh api -X POST "repos/$OWNER/$REPO/pages" -f build_type=workflow >/dev/null 2>&1 \
    || gh api -X PUT "repos/$OWNER/$REPO/pages" -f build_type=workflow >/dev/null 2>&1 \
    || true
fi

echo
ok "Repo:  https://github.com/$OWNER/$REPO"
ok "Site:  https://$(echo "$OWNER" | tr '[:upper:]' '[:lower:]').github.io/$REPO/  (live after the Pages workflow finishes, ~1 min)"
