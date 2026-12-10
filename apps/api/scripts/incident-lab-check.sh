#!/usr/bin/env bash
# Chạy verify của một incident lab trên máy (giống sandbox: ghép file, cùng cờ JVM, mỗi check một JVM), không cần Maven.
#   apps/api/scripts/incident-lab-check.sh <slug> [starter|solution|<tên fake>|all]
# all (mặc định): starter phải trượt, solution phải qua, mọi fake trong src/test/resources/incident-lab-fakes/<slug>/ phải trượt.
# Cần JDK 25 (JAVA_HOME) và node.
set -euo pipefail
API="$(cd "$(dirname "$0")/.." && pwd)"
SLUG="${1:?slug}"
VARIANT="${2:-all}"
LAB="$API/src/main/resources/incident-labs/$SLUG"
FAKES="$API/src/test/resources/incident-lab-fakes"
JAVA_BIN="${JAVA_HOME:+$JAVA_HOME/bin/}"
OUT="$(mktemp -d)"
trap 'rm -rf "$OUT"' EXIT

"${JAVA_BIN}javac" -d "$OUT" \
  "$API/src/main/java/com/vinhnq/api/coderun/domain/RawRun.java" \
  "$API/src/main/java/com/vinhnq/api/incidentlab/domain/SourceAssembler.java" \
  "$API/src/main/java/com/vinhnq/api/incidentlab/domain/VerifyGrader.java" \
  "$API/src/test/java/com/vinhnq/api/incidentlab/LabCheck.java"

read -r MEM TIME CHECKS FILES < <(node -e '
const lab = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
console.log(lab.memoryMb, lab.timeLimitMs, lab.checks.map(c => c.id).join(","), lab.files.map(f => `${f.path}:${!!f.editable}`).join(";"));
' "$LAB/lab.json")

run() {
  echo "== $SLUG: $1"
  "${JAVA_BIN}java" -cp "$OUT" com.vinhnq.api.incidentlab.LabCheck "$LAB" "$1" "$MEM" "$TIME" "$CHECKS" "$FILES" "$FAKES"
}

if [ "$VARIANT" = "all" ]; then
  status=0
  run starter || status=1
  run solution || status=1
  if [ -d "$FAKES/$SLUG" ]; then
    for fake in "$FAKES/$SLUG"/*/; do run "$(basename "$fake")" || status=1; done
  fi
  exit $status
fi
run "$VARIANT"
