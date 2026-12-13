#!/bin/bash
# Runs ONE job through the AWS lab sandbox image with the same flags as infra/compose.runner-host.yml (aws-1), playing
# the runner's side of the file protocol (uid 1501, group 1500) through a tmpfs volume and small helper containers, so it
# works for any user with Docker access. For a build host or a laptop with Docker (x86_64), never a prod box.
#   apps/aws-sandbox/test/run-job.sh <image> <cli|terraform> <script> [probe-file ...]
# WORKER=<path> mounts another worker.sh over the baked one (trying a change without a rebuild).
# OUT=<dir> keeps the raw result (grader fixtures: apps/api/src/test/resources/aws-lab-fixtures).
# Prints the ready file, result.properties, the script output and each probe's output.
set -euo pipefail
image=$1 mode=$2 script=$3
shift 3
name=aws-sbx-test-$$
vol=aws-sbx-io-$$
job=$(mktemp -d)
cleanup() {
	docker rm -f "$name" "$name-io" >/dev/null 2>&1 || true
	docker volume rm -f "$vol" >/dev/null 2>&1 || true
	rm -rf "$job"
}
trap cleanup EXIT
# The runner's view of the slot directory: a long-lived holder keeps the tmpfs volume mounted (as the runner container
# does in compose). Without it the volume is unmounted, and the result lost, as soon as the one-job sandbox exits.
io() { docker exec -i --user 1501:1500 "$name-io" sh -c "umask 007; $1"; }
elapsed() { echo $(( ($(date +%s%N) - $1) / 1000000 )); }

docker volume create --driver local --opt type=tmpfs --opt device=tmpfs --opt o=size=8m,uid=0,gid=1500,mode=2770 "$vol" >/dev/null
docker run -d --name "$name-io" --network none -v "$vol:/io" alpine:3.24 sleep 3600 >/dev/null
docker run -d --name "$name" --network none --read-only --user 0:1500 --cap-drop ALL \
	--cap-add SETUID --cap-add SETGID --cap-add KILL --security-opt no-new-privileges:true --ipc private \
	--pids-limit 256 --memory 1152m --memory-swap 1152m --cpus 1 --cpu-shares 256 --ulimit core=0 \
	--ulimit nofile=1024:1024 \
	--tmpfs /work:size=64m,uid=62001,gid=62001,mode=0700 --tmpfs /run/emu:size=32m,uid=62000,gid=62000,mode=0700 \
	--tmpfs /run/aws:size=1m,uid=62000,gid=62000,mode=0755 --tmpfs /run/probe:size=8m,uid=62002,gid=62002,mode=0700 \
	--tmpfs /tmp:size=64m,mode=1777 -v "$vol:/io" ${WORKER:+-v "$WORKER:/opt/worker.sh:ro"} "$image" >/dev/null
start=$(date +%s%N)
until io 'test -f /io/ready'; do
	[ "$(elapsed "$start")" -gt 90000 ] && { docker logs "$name"; exit 1; }
	sleep 0.2
done
echo "== ready after $(elapsed "$start") ms"
io 'cat /io/ready'

id=$(cat /proc/sys/kernel/random/uuid 2>/dev/null || uuidgen | tr 'A-Z' 'a-z')
if [ "$mode" = terraform ]; then cp "$script" "$job/main.tf"; else cp "$script" "$job/main.sh"; fi
n=0
for p in "$@"; do n=$((n + 1)); cp "$p" "$job/p$n.sh"; done
timeout_ms=120000
[ "$mode" = terraform ] && timeout_ms=240000
printf 'id=%s\nmode=%s\ntimeoutMs=%s\nprobes=%s\noutputBytes=65536\n' "$id" "$mode" "$timeout_ms" "$n" >"$job/job.properties"
tar -C "$job" -cf - . | io 'mkdir /io/job.tmp && tar -xf - -C /io/job.tmp && chmod -R g+rwX /io/job.tmp && mv /io/job.tmp /io/job'
t0=$(date +%s%N)
until io 'test -f /io/result/result.properties'; do
	[ "$(elapsed "$t0")" -gt 400000 ] && { docker logs "$name"; exit 1; }
	sleep 0.5
done
echo "== result after $(elapsed "$t0") ms"
io 'cat /io/result/result.properties'
if [ -n "${OUT:-}" ]; then
	mkdir -p "$OUT"
	io 'cd /io/result && tar -cf - result.properties *.out' | tar -xf - -C "$OUT"
fi
echo "== script.out"
io 'cat /io/result/script.out'
for i in $(seq 1 "$n"); do
	echo "== p$i.out"
	io "cat /io/result/p$i.out 2>/dev/null; if [ -s /io/result/p$i.err ]; then echo '-- p$i.err'; cat /io/result/p$i.err; fi" || true
done
echo "== container"
timeout 5 docker stats --no-stream --format '{{.MemUsage}} {{.CPUPerc}}' "$name" || true
docker logs "$name" 2>&1 | tail -3
