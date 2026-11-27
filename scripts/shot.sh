#!/bin/bash
# usage: scripts/shot.sh <shot-id> [extra query] [out]
C="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
ID=${1:-1}; Q=${2:-}; OUT=${3:-/tmp/nu-shot$ID.png}
"$C" --headless=new --enable-unsafe-swiftshader --use-angle=swiftshader --enable-logging=stderr --v=0 \
  --window-size=1280,720 --virtual-time-budget=${BUDGET:-6000} --screenshot="$OUT" \
  "http://localhost:5199/?shot=$ID&t=20$Q" 2>&1 | grep -iE "console|error|uncaught" | grep -v -iE "gpu|angle|swiftshader|dbus|ssl|sandbox|cv_display_link|vite]" | head -20
echo "saved $OUT"
