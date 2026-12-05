#!/usr/bin/env bash
# Task #625 (upstream issues #5, #6): the page must load only the pinned three.js,
# never a module named by the query string (?three=<url> with #demo).
# Run: bash tests/pinned-three.test.sh   (exit 0 = pass)
set -u
cd "$(dirname "$0")/.."
PINNED='const THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";'
fail=0
for f in index.html "X-Ray Mirror.html"; do
  if grep -q 'get("three")' "$f"; then
    echo "FAIL: $f reads \"three\" from the query string"; fail=1
  fi
  if ! grep -qF "$PINNED" "$f"; then
    echo "FAIL: $f does not pin three.js 0.160.0 on jsDelivr"; fail=1
  fi
  if ! grep -qF 'THREE = await import(THREE_URL);' "$f"; then
    echo "FAIL: $f does not import three.js from THREE_URL alone"; fail=1
  fi
done
if ! cmp -s index.html "X-Ray Mirror.html"; then
  echo "FAIL: index.html and 'X-Ray Mirror.html' differ"; fail=1
fi
[ "$fail" = 0 ] && echo "PASS: both pages load only the pinned three.js"
exit "$fail"
