#!/usr/bin/env bash
# Deploys the latest commit of a branch. Runs on the server, as the app's own
# user, inside the clone:   ./scripts/deploy.sh [branch]
#
# The build being served is never touched until the new one is complete: it is
# built in .next-staging, swapped in by rename, and the previous one comes back
# if the app does not answer.
# Exit codes: 0 deployed · 1 nothing changed, or the previous build restored
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BRANCH="${1:-main}"
PORT="${APP_PORT:-3010}"
export APP_PORT="$PORT" NEXT_TELEMETRY_DISABLED=1
cd "$APP_DIR"

say() { printf '\n▸ %s\n' "$*"; }
die() { printf '\n✗ %s\n' "$*" >&2; exit 1; }

[ "$(id -u)" -ne 0 ] || die "Run it as the app's user, not as root"

# Private temporary files, and one deploy at a time.
export TMPDIR="$HOME/.cache/tmp"
(umask 077 && mkdir -p "$TMPDIR" "$HOME/data")
[ -w "/var/log/$(id -un)" ] || mkdir -p "$HOME/logs"
exec 9>"$HOME/.cache/deploy.lock"
flock -n 9 || die "Another deploy is running"

healthy() {  # the first start builds the demo data, so it gets a minute
  local _
  for _ in $(seq 60); do
    curl -fsS -m 5 -o /dev/null "http://127.0.0.1:${PORT}/api/health" 2>/dev/null && return 0
    sleep 1
  done
  return 1
}
reload() { pm2 startOrReload ecosystem.config.cjs --update-env >/dev/null; }

# ── Code ─────────────────────────────────────────────────────────────────────
say "Code: origin/$BRANCH"
before="$(sha256sum "$0")"
git fetch -q origin "$BRANCH"
[ "$(git rev-list --count "origin/$BRANCH..HEAD")" -eq 0 ] || die "This server has commits that are not on origin/$BRANCH"
git reset -q --hard "origin/$BRANCH"
git log -1 --format='%h %s'
if [ "$before" != "$(sha256sum "$0")" ]; then
  say "The deploy script changed: starting again with the new one"
  exec 9>&-
  exec "$0" "$BRANCH"
fi

# ── Build ────────────────────────────────────────────────────────────────────
say "Dependencies"
npm ci --include=dev --no-fund --no-audit
npm audit --omit=dev --audit-level=high || die "A production dependency has a known high vulnerability, or the audit could not run"

say "Build in .next-staging"
rm -rf .next-staging
NEXT_DIST_DIR=.next-staging npm run build
[ -f .next-staging/standalone/server.js ] || die "The build has no server"

# ── Swap ─────────────────────────────────────────────────────────────────────
say "Swap and reload"
rm -rf .next.prev
[ ! -d .next ] || mv .next .next.prev
mv .next-staging .next
reload || true
if ! healthy; then
  pm2 logs arriendos --lines 30 --nostream --raw || true
  if [ -d .next.prev ]; then
    rm -rf .next.failed && mv .next .next.failed && mv .next.prev .next
    reload && healthy && die "The new build did not answer. The previous one is back; the failed one is in .next.failed"
  fi
  die "The app does not answer on 127.0.0.1:$PORT"
fi
pm2 save >/dev/null

# The standalone build carries what it needs: 600 MB less on disk.
rm -rf node_modules
say "Deployed: $(git rev-parse --short HEAD) answers on 127.0.0.1:$PORT"
