#!/usr/bin/env bash
# Kiểm một chặng như CI: solution phải qua hết test nghiệm thu; starter phải biên dịch được nhưng có test nghiệm thu đỏ.
# Checks one phase the way CI does: solution must pass every acceptance test; starter must compile but fail some.
# Container (Testcontainers) không khởi động được thì chạy lại đúng một lần; test đỏ thì không chạy lại.
# A container that fails to start gets exactly one retry; failing tests never do.
#   scripts/check-phase.sh <phase-number> <solution|starter>
set -euo pipefail

phase="${1:?phase number, e.g. 2}"
variant="${2:?solution or starter}"
dir="$(cd "$(dirname "$0")/.." && pwd)/phase-${phase}/${variant}"
[ -d "$dir" ] || { echo "no such folder: $dir" >&2; exit 2; }
cd "$dir"

# Dấu hiệu container hỏng lúc khởi động, không phải test sai.
STARTUP_FAILURE='Container startup failed|Could not start container|ContainerLaunchException|Timed out waiting for (log output|container port)|Could not find a valid Docker environment'

log=target/acceptance.log

# verify một lần, ghi log; trả mã thoát của Maven.
verify_once() {
  mkdir -p target
  set +e
  ./mvnw -B -ntp verify > "$log" 2>&1
  local code=$?
  set -e
  return $code
}

startup_failed() {
  grep -qE "$STARTUP_FAILURE" "$log" target/surefire-reports/*.txt 2>/dev/null
}

# verify, chạy lại một lần nếu container không khởi động được. Trả mã thoát của lần chạy cuối.
verify() {
  local code=0
  verify_once || code=$?
  if [ "$code" -ne 0 ] && startup_failed; then
    echo "phase-${phase}/${variant}: a container failed to start, retrying once" >&2
    grep -hE "$STARTUP_FAILURE" "$log" | head -n 3 >&2 || true
    rm -rf target/surefire-reports
    code=0
    verify_once || code=$?
  fi
  return $code
}

case "$variant" in
  solution)
    if verify; then
      grep -h "Tests run:" target/surefire-reports/*.txt
      echo "phase-${phase}/solution: acceptance tests pass"
    else
      tail -n 120 "$log"
      echo "phase-${phase}/solution: acceptance tests must pass" >&2
      exit 1
    fi
    ;;
  starter)
    # Starter hỏng biên dịch là lỗi của starter, không phải "test đỏ như mong đợi".
    ./mvnw -B -ntp test-compile
    if verify; then
      tail -n 40 "$log"
      echo "phase-${phase}/starter: every acceptance test passed, but the starter must fail them" >&2
      exit 1
    fi
    if startup_failed; then
      tail -n 80 "$log"
      echo "phase-${phase}/starter: containers failed to start twice; that is not a failing acceptance test" >&2
      exit 1
    fi
    reports=(target/surefire-reports/*.txt)
    [ -e "${reports[0]}" ] || { tail -n 80 "$log"; echo "phase-${phase}/starter: build failed before any test ran" >&2; exit 1; }
    grep -h "Tests run:" "${reports[@]}"
    if ! grep -qE "FAILURE" "${reports[@]}"; then
      tail -n 80 "$log"
      echo "phase-${phase}/starter: build failed, but not because of a failing acceptance test" >&2
      exit 1
    fi
    echo "phase-${phase}/starter: acceptance tests fail as expected"
    ;;
  *)
    echo "variant must be solution or starter" >&2
    exit 2
    ;;
esac
