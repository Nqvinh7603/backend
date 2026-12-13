#!/bin/bash
# Runs every AWS lab's solution and starter through the sandbox image and keeps the raw results as grader fixtures:
# AwsLabFixturesTest then checks that each solution passes every check and each starter fails at least one, with the
# exact probe output of this emulator version. Re-run after bumping EMULATOR_VERSION. Build host only (x86_64).
#   apps/aws-sandbox/test/record-fixtures.sh <image> <apps/api/src/main/resources/aws-labs> <out-dir> [slug ...]
set -euo pipefail
image=$1 labs=$2 out=$3
shift 3
here=$(cd "$(dirname "$0")" && pwd)
slugs=("$@")
[ ${#slugs[@]} -eq 0 ] && mapfile -t slugs < <(ls "$labs")
for slug in "${slugs[@]}"; do
	dir=$labs/$slug
	mode=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["mode"].lower())' "$dir/lab.json")
	[ "$mode" = terraform ] && ext=tf || { mode=cli; ext=sh; }
	work=$(mktemp -d)
	python3 - "$dir/lab.json" "$work" <<'PY'
import json, sys
lab = json.load(open(sys.argv[1]))
for i, probe in enumerate(lab["probes"], 1):
    open(f"{sys.argv[2]}/p{i}.sh", "w").write(probe + "\n")
PY
	probes=$(ls "$work"/p*.sh | sort -V)
	for variant in solution starter; do
		echo "== $slug / $variant"
		# shellcheck disable=SC2086
		OUT="$out/$slug/$variant" bash "$here/run-job.sh" "$image" "$mode" "$dir/$variant.$ext" $probes \
			| grep -E '^(== result|script\.exit|script\.timeMs)' || true
	done
	rm -rf "$work"
done
