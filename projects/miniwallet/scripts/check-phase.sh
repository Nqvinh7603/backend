#!/usr/bin/env bash
# Kiểm một chặng như CI: solution phải qua hết test nghiệm thu; starter phải biên dịch được nhưng có test nghiệm thu đỏ.
# Checks one phase the way CI does: solution must pass every acceptance test; starter must compile but fail some.
#   scripts/check-phase.sh <phase-number> <solution|starter>
set -euo pipefail

phase="${1:?phase number, e.g. 2}"
variant="${2:?solution or starter}"
dir="$(cd "$(dirname "$0")/.." && pwd)/phase-${phase}/${variant}"
[ -d "$dir" ] || { echo "no such folder: $dir" >&2; exit 2; }
cd "$dir"

case "$variant" in
  solution)
    ./mvnw -B -ntp verify
    ;;
  starter)
    # Starter hỏng biên dịch là lỗi của starter, không phải "test đỏ như mong đợi".
    ./mvnw -B -ntp test-compile
    if ./mvnw -B -ntp verify > target/acceptance.log 2>&1; then
      tail -n 40 target/acceptance.log
      echo "phase-${phase}/starter: every acceptance test passed, but the starter must fail them" >&2
      exit 1
    fi
    reports=(target/surefire-reports/*.txt)
    [ -e "${reports[0]}" ] || { tail -n 80 target/acceptance.log; echo "phase-${phase}/starter: build failed before any test ran" >&2; exit 1; }
    grep -h "Tests run:" "${reports[@]}"
    if ! grep -qE "FAILURE" "${reports[@]}"; then
      tail -n 80 target/acceptance.log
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
