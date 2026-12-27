#!/usr/bin/env bash
# Builds the complete project as it stands at the end of one lesson.
# Each folder in steps/ holds only the files that lesson adds or changes. REMOVED lists the files it deletes.
#   steps/assemble.sh ba-lop /tmp/ba-lop
#   steps/assemble.sh transactional /tmp/crash 1-crash-without-transactional     (a wrong version to try out)
set -euo pipefail

LESSON="${1:?Usage: steps/assemble.sh LESSON TARGET_FOLDER [VARIANT]}"
TARGET="${2:?Usage: steps/assemble.sh LESSON TARGET_FOLDER [VARIANT]}"
VARIANT="${3:-}"
STEPS="$(cd "$(dirname "$0")" && pwd)"

[ -d "$STEPS/$LESSON" ] || { echo "There is no lesson $LESSON in steps/" >&2; exit 1; }
[ ! -e "$TARGET" ] || { echo "$TARGET already exists" >&2; exit 1; }
mkdir -p "$TARGET"
cp -R "$STEPS/../mvnw" "$STEPS/../mvnw.cmd" "$STEPS/../.mvn" "$TARGET/"

add() {
  if [ -f "$1/REMOVED" ]; then
    while read -r file; do
      rm "${TARGET:?}/${file:?}"
    done < "$1/REMOVED"
  fi
  tar -C "$1" --exclude ./REMOVED --exclude ./variants -cf - . | tar -C "$TARGET" -xf -
}

if [ "$LESSON" = maven ]; then
  add "$STEPS/maven"
else
  while read -r step; do
    add "$STEPS/$step"
    [ "$step" != "$LESSON" ] || break
  done < "$STEPS/order.txt"
fi
[ -z "$VARIANT" ] || cp -R "$STEPS/$LESSON/variants/$VARIANT/." "$TARGET/"
