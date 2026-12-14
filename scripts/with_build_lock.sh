#!/usr/bin/env bash
# Run a command (normally a `next build`) while holding a machine-wide lock, so parallel
# feature teams never run several memory-heavy Next.js builds at once.
#   bash scripts/with_build_lock.sh env DIST_DIR=.next-pkg_x NEXT_IGNORE_TS=1 NEXT_PUBLIC_API_URL=http://127.0.0.1:87xx npx next build
LOCK="/c/Users/vibin/AppData/Local/Temp/claude/61bd328ed9ea2559/6ccdfa7c-223f-4e5e-88ce-c8840bc1f2bf/scratchpad/next_build.lock"
waited=0
until mkdir "$LOCK" 2>/dev/null; do
  # A lock older than 15 minutes is stale (its owner died) — clear it.
  if [ -d "$LOCK" ] && [ $(( $(date +%s) - $(stat -c %Y "$LOCK" 2>/dev/null || echo 0) )) -gt 900 ]; then
    rmdir "$LOCK" 2>/dev/null && echo "[build-lock] cleared a stale lock"
    continue
  fi
  [ $((waited % 30)) -eq 0 ] && echo "[build-lock] waiting for another build to finish… (${waited}s)"
  sleep 5; waited=$((waited + 5))
done
trap 'rmdir "$LOCK" 2>/dev/null' EXIT
echo "[build-lock] acquired after ${waited}s"
"$@"
