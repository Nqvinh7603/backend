#!/bin/bash
# PID 1 of the AWS lab sandbox: one job per container lifetime (Docker's restart gives the next job a new container, so a
# new emulator with empty state and new keys). Same file protocol as apps/sandbox (apps/runner/README.md):
#   boot       → start aws-emulator (uid emu), wait for /__admin/health → /io/ready (bootId, bootMs)
#   job/       ← job.properties (id, mode cli|terraform, timeoutMs, probes, outputBytes), main.sh|main.tf, p1.sh…pN.sh
#   run        → learner script as uid learner (nice 10, timeout, file-size cap, no capabilities), then every probe as uid
#                probe (read-only AWS CLI queries written by the API; the API grades their output, never the sandbox)
#   result/    → result.properties, script.out, pN.out, then exit (after >= 10 s of life, Docker's restart back-off)
# Nothing here trusts the learner: their processes are killed before the probes run, they cannot read /io (root:1500
# 2770, uid learner is not in group 1500) and cannot signal the emulator (another uid, no CAP_KILL).
set -u
umask 007

IO=/io
PORT=9297
EMU_UID=62000
LEARNER_UID=62001
PROBE_UID=62002
SHARED=/run/aws
START_NS=$(date +%s%N)
BOOT_ID=$(cat /proc/sys/kernel/random/uuid)
MIN_LIFE_S=10
PROBE_TIMEOUT_S=${PROBE_TIMEOUT_S:-25}
# A job never waits longer than this for the emulator; past it the container exits and Docker starts a fresh one.
BOOT_TIMEOUT_S=${BOOT_TIMEOUT_S:-60}

log() { printf '%s aws-sandbox %s\n' "$(date -u +%H:%M:%S)" "$*" >&2; }
ms_since() { echo $(( ($(date +%s%N) - $1) / 1000000 )); }
as_user() { local uid=$1; shift; setpriv --reuid "$uid" --regid "$uid" --clear-groups --no-new-privs --inh-caps=-all "$@"; }
# kill -0 succeeds on a zombie (PID 1 bash reaps late): read the state instead.
alive() {
	local state
	state=$(cut -d' ' -f3 "/proc/$1/stat" 2>/dev/null)
	[ -n "$state" ] && [ "$state" != Z ]
}
prop() { grep -m1 "^$1=" "$IO/job/job.properties" 2>/dev/null | cut -d= -f2- | tr -d '\r'; }
finish() {
	local life
	life=$(( ($(date +%s%N) - START_NS) / 1000000000 ))
	[ "$life" -lt "$MIN_LIFE_S" ] && sleep $(( MIN_LIFE_S - life ))
	exit "${1:-0}"
}

# Environment of every AWS client in the container: the emulator, its per-run keys and CA, nothing real.
client_env() {
	echo "PATH=/opt/bin:/usr/bin:/bin"
	echo "HOME=$1"
	echo "LANG=C.UTF-8"
	echo "AWS_ENDPOINT_URL=https://127.0.0.1:$PORT"
	echo "AWS_SHARED_CREDENTIALS_FILE=$SHARED/emulator_credentials"
	echo "AWS_CONFIG_FILE=$SHARED/config"
	echo "AWS_CA_BUNDLE=$SHARED/ca.pem"
	echo "AWS_EC2_METADATA_DISABLED=true"
	echo "AWS_DISABLE_HOST_PREFIX_INJECTION=true"
	echo "AWS_REGION=us-east-1"
	echo "AWS_DEFAULT_REGION=us-east-1"
	echo "AWS_PAGER="
	echo "AWS_CLI_AUTO_PROMPT=off"
	echo "TF_CLI_CONFIG_FILE=/opt/tf/terraformrc"
	echo "TF_IN_AUTOMATION=1"
	echo "TF_INPUT=0"
	echo "CHECKPOINT_DISABLE=1"
}

# ---- boot: clean the I/O directory, start the emulator, publish its keys read-only for the other uids
find "$IO" -mindepth 1 -delete 2>/dev/null
as_user "$EMU_UID" env -i PATH=/usr/bin:/bin HOME=/run/emu EMULATOR_TELEMETRY=off \
	EMULATOR_CONFIG=/etc/aws-emulator/config.toml aws-emulator --telemetry off -p "$PORT" >/tmp/emulator.log 2>&1 &
EMU_PID=$!
EMU_DIR=/run/emu/.aws/emulator/$PORT
ready=false
for _ in $(seq 1 $(( BOOT_TIMEOUT_S * 10 ))); do
	alive "$EMU_PID" || break
	# Copy as uid emu (root has no CAP_DAC_OVERRIDE here): the per-run keys are useless outside this container.
	if as_user "$EMU_UID" sh -c "test -s $EMU_DIR/ca.pem && test -s $EMU_DIR/emulator_credentials \
		&& curl -sf -o /dev/null --max-time 2 --cacert $EMU_DIR/ca.pem https://127.0.0.1:$PORT/__admin/health \
		&& install -m 0644 $EMU_DIR/ca.pem $EMU_DIR/emulator_credentials $EMU_DIR/config $SHARED/" 2>/dev/null; then
		ready=true
		break
	fi
	sleep 0.1
done
if [ "$ready" != true ]; then
	log "emulator did not become healthy in ${BOOT_TIMEOUT_S}s"
	tail -n 20 /tmp/emulator.log >&2 2>/dev/null
	finish 1
fi
BOOT_MS=$(ms_since "$START_NS")
printf 'bootId=%s\nbootMs=%s\nemulator=%s\n' "$BOOT_ID" "$BOOT_MS" "${EMULATOR_VERSION:-unknown}" >"$IO/ready.tmp"
mv -f "$IO/ready.tmp" "$IO/ready"
log "ready in ${BOOT_MS} ms (boot $BOOT_ID)"

# ---- wait for one job (the runner moves job.tmp → job atomically)
until [ -f "$IO/job/job.properties" ]; do
	if ! alive "$EMU_PID"; then
		log "emulator exited while idle"
		finish 1
	fi
	sleep 0.05
done
JOB_ID=$(prop id)
MODE=$(prop mode)
TIMEOUT_MS=$(prop timeoutMs)
PROBES=$(prop probes)
OUT_BYTES=$(prop outputBytes)
case "$MODE" in cli | terraform) ;; *) MODE=cli ;; esac
[[ "$TIMEOUT_MS" =~ ^[0-9]+$ ]] || TIMEOUT_MS=120000
[[ "$PROBES" =~ ^[0-9]+$ ]] || PROBES=0
[[ "$OUT_BYTES" =~ ^[0-9]+$ ]] || OUT_BYTES=65536
[ "$PROBES" -gt 40 ] && PROBES=40
RES="$IO/result.tmp"
mkdir -p "$RES"
mapfile -t LEARNER_ENV < <(client_env /work)
mapfile -t PROBE_ENV < <(client_env /run/probe)

# ---- learner: script (or Terraform files) copied into /work by uid learner itself, then run with a wall-clock limit
if [ "$MODE" = terraform ]; then
	as_user "$LEARNER_UID" sh -c 'mkdir -p /work/tf && cat > /work/tf/main.tf && cp /opt/tf/provider.tf /opt/tf/.terraform.lock.hcl /work/tf/' <"$IO/job/main.tf"
	RUN=(bash -c 'cd /work/tf && terraform init -input=false -no-color \
		&& terraform plan -input=false -no-color -out=tfplan && terraform apply -input=false -no-color -auto-approve tfplan')
else
	as_user "$LEARNER_UID" sh -c 'cat > /work/main.sh' <"$IO/job/main.sh"
	RUN=(bash -c 'cd /work && exec bash /work/main.sh')
fi
SCRIPT_NS=$(date +%s%N)
# ulimit -f: 16 MB per file (KB blocks); output goes to a file opened here, so a background child cannot hold a pipe.
(
	ulimit -f 16384 -c 0
	# The learner goes first when the container runs out of memory (the emulator keeps the default score).
	echo 1000 >/proc/self/oom_score_adj 2>/dev/null
	exec timeout -k 3 "$(( (TIMEOUT_MS + 999) / 1000 ))" nice -n 10 \
		setpriv --reuid "$LEARNER_UID" --regid "$LEARNER_UID" --clear-groups --no-new-privs --inh-caps=-all \
		env -i "${LEARNER_ENV[@]}" "${RUN[@]}"
) </dev/null >"$RES/script.full" 2>&1 &
LEARNER_PID=$!
wait "$LEARNER_PID"
SCRIPT_EXIT=$?
SCRIPT_MS=$(ms_since "$SCRIPT_NS")
TIMED_OUT=false
[ "$SCRIPT_EXIT" -eq 124 ] || [ "$SCRIPT_EXIT" -eq 137 ] && TIMED_OUT=true
# Whatever the learner left running (background loops, sleeps) dies before the probes read the state.
pkill -KILL -u "$LEARNER_UID" 2>/dev/null
FULL=$(stat -c %s "$RES/script.full" 2>/dev/null || echo 0)
head -c "$OUT_BYTES" "$RES/script.full" >"$RES/script.out"
rm -f "$RES/script.full"
EXCEEDED=false
[ "$FULL" -gt "$OUT_BYTES" ] && EXCEEDED=true

# ---- probes: the API's read-only queries, each as uid probe with its own short limit
{
	printf 'id=%s\nbootId=%s\nbootMs=%s\nmode=%s\n' "$JOB_ID" "$BOOT_ID" "$BOOT_MS" "$MODE"
	printf 'script.exit=%s\nscript.timeMs=%s\nscript.timedOut=%s\nscript.outputExceeded=%s\n' \
		"$SCRIPT_EXIT" "$SCRIPT_MS" "$TIMED_OUT" "$EXCEEDED"
} >"$RES/result.part"
ran=0
for i in $(seq 1 "$PROBES"); do
	[ -f "$IO/job/p$i.sh" ] || break
	P_NS=$(date +%s%N)
	(
		ulimit -f 1024 -c 0
		exec timeout -k 2 "$PROBE_TIMEOUT_S" setpriv --reuid "$PROBE_UID" --regid "$PROBE_UID" --clear-groups \
			--no-new-privs --inh-caps=-all env -i "${PROBE_ENV[@]}" bash -s
	) <"$IO/job/p$i.sh" >"$RES/p$i.full" 2>"$RES/p$i.err"
	P_EXIT=$?
	pkill -KILL -u "$PROBE_UID" 2>/dev/null
	head -c 262144 "$RES/p$i.full" >"$RES/p$i.out"
	head -c 4096 "$RES/p$i.err" >"$RES/p$i.errout"
	rm -f "$RES/p$i.full" "$RES/p$i.err"
	mv -f "$RES/p$i.errout" "$RES/p$i.err"
	printf 'p%s.exit=%s\np%s.timeMs=%s\n' "$i" "$P_EXIT" "$i" "$(ms_since "$P_NS")" >>"$RES/result.part"
	ran=$i
done
printf 'probes=%s\n' "$ran" >>"$RES/result.part"
mv -f "$RES/result.part" "$RES/result.properties"
mv -f "$RES" "$IO/result"
log "job $JOB_ID done: mode=$MODE exit=$SCRIPT_EXIT script=${SCRIPT_MS}ms probes=$ran total=$(ms_since "$START_NS")ms"
finish 0
