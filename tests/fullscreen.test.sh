#!/usr/bin/env bash
# Task #651: a "Full screen" button for the camera feed and overlay, and an "Exit full screen" button.
# Static checks of the page; the behaviour itself (on a phone and a computer) is the tester's walk.
# Run: bash tests/fullscreen.test.sh   (exit 0 = pass)
set -u
cd "$(dirname "$0")/.."
fail=0
need() {  # need <file> <fixed string> <what it means>
  grep -qF -- "$2" "$1" || { echo "FAIL: $1: $3"; fail=1; }
}
for f in index.html "X-Ray Mirror.html"; do
  need "$f" '<button class="fsbtn" id="fsenter" type="button" hidden>Full screen</button>' 'no hidden "Full screen" button'
  need "$f" '<button class="fsbtn" id="fsexit" type="button" hidden>Exit full screen</button>' 'no hidden "Exit full screen" button'
  # the full-screen view must not depend on the Fullscreen API (iPhone Safari has none for elements)
  need "$f" 'html.xr-full .stagecol { position:fixed; inset:0;' 'the full-screen view is not a fixed, whole-screen layer'
  need "$f" 'html.xr-full aside { display:none; }' 'the panels are not hidden in full screen'
  need "$f" 'root.requestFullscreen || root.webkitRequestFullscreen' 'the browser fullscreen is not asked where it exists'
  # leaving full screen any other way leaves no half-state
  need "$f" 'document.addEventListener("fullscreenchange", onFsChange);' 'the browser'"'"'s own exit is not followed'
  need "$f" 'document.addEventListener("webkitfullscreenchange", onFsChange);' 'the Safari (webkit) exit is not followed'
  need "$f" 'e.key === "Escape" && fullOn' 'Esc does not leave full screen'
  need "$f" 'video.addEventListener("resize", setAr);' 'a turned camera picture does not re-fit the stage'
  # the Full screen button shows only once the camera (or the demo scene) is running
  if ! grep -A1 -F '    liveLoop();' "$f" | grep -qF '$("fsenter").hidden = false;'; then
    echo "FAIL: $f: the Full screen button is not shown once the camera runs"; fail=1
  fi
  # the exit button sits outside the stage, so a cropped (cover-sized) stage never hides it
  stage_block=$(awk '/<div class="stage" id="stage">/{f=1} f{print} f&&/^    <\/div>$/{exit}' "$f")
  if grep -q 'id="fsexit"' <<<"$stage_block"; then echo "FAIL: $f: the exit button is inside the stage"; fail=1; fi
done
# the order of taps and browser events (Exit tapped while the browser's fullscreen is still on its way, #652 F1)
for f in index.html "X-Ray Mirror.html"; do
  node tests/fullscreen-race.test.mjs "$f" || fail=1
done
if ! cmp -s index.html "X-Ray Mirror.html"; then
  echo "FAIL: index.html and 'X-Ray Mirror.html' differ"; fail=1
fi
[ "$fail" = 0 ] && echo "PASS: full screen and exit buttons are in both pages"
exit "$fail"
