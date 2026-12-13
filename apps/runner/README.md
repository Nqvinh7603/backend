# runner + sandbox: running members' Java code safely

Members write Java in the exercise page, press **Run** (visible examples) or **Submit** (examples + hidden tests). Each submission runs in a **throwaway container** on the VPS that also hosts the unrelated `game-mamnon` stack, so the design goal is: a hostile submission can neither escape, nor see anyone else's data, nor slow the box down.

```
browser ──▶ web (Next) ──▶ api (Spring Boot) ──INSERT + NOTIFY──▶ Postgres: code_job ◀──FOR UPDATE SKIP LOCKED── runner (any host)
                              │  grades raw output against                                                  │ tmpfs volume per slot
                              │  expected outputs (never in the DB)                                         ▼  (no network at all)
                              └──◀── poll GET /api/code/runs/{id} ── result jsonb ◀── result/ ◀── sandbox-1 [, sandbox-2] (one job, then exit)
```

* **api** (`coderun` feature): exercises (`src/main/resources/exercises/<slug>/`), per-user and global limits (all in Postgres, so they hold across API replicas), queue insert, grading. It has **no Docker access** and no volume shared with sandboxes.
* **runner** (`apps/runner`, plain Java + JDBC, ~50 MB): one thread per sandbox slot. A slot claims a job only when its sandbox has freshly booted, so capacity = number of sandbox containers. It never executes submitted code; it copies files between Postgres and the slot directory. Heartbeat in `code_runner`.
* **sandbox** (`apps/sandbox`, 42 MB image: Alpine + jlinked JRE with `java.base` and `jdk.compiler` + a 400-line worker): PID 1 waits for one job, compiles it, runs every test as an unprivileged uid, writes the result and **exits**. `restart: always` brings up a brand-new container (fresh tmpfs, PID and IPC namespaces) for the next job.

## Options considered

| | A. Runner with Docker access (socket proxy / DinD / rootless Podman in a container) | B. gVisor (`runsc`) or nsjail/bubblewrap inside a runner container | **C. Pre-started, locked-down, single-use sandbox containers; no Docker access anywhere (chosen)** |
|---|---|---|---|
| Container per submission | yes, created on demand | gVisor: yes; nsjail: namespaces per process | yes: one container lifetime per job (Docker restarts it) |
| What has root-equivalent power | the runner (socket = root on the host; DinD needs `--privileged`; Podman-in-Docker needs seccomp/AppArmor relaxed) | nothing extra, but nsjail/bwrap need `CAP_SYS_ADMIN` or unprivileged user namespaces (blocked by Ubuntu 24.04's AppArmor userns restriction and Docker's default seccomp), so the outer container gets weaker | **nothing**: sandboxes run with 3 capabilities on PID 1 and 0 for user code; the runner has none |
| Host changes | none (A1) / privileged container (A2) | gVisor must be installed on the host | **none** |
| Startup latency | create + start ≈ 0.5–1 s per run | similar | **0**: the container is already up and waiting; restart happens after the result is written |
| Escape impact | a runner bug = root on the VPS | small (gVisor) | kernel exploit from an unprivileged, seccomp-filtered, no-network process; optional gVisor on top (`SANDBOX_RUNTIME=runsc`) |

C keeps the strongest property — *nothing in the stack can create containers* — needs nothing on the host, and still gives a fresh container per submission. Its cost is that throughput is bounded by restarts (a sandbox lives ≥ 10 s so Docker's restart back-off stays at 100 ms; with 2 slots that is ≤ 12 jobs/min, far above what the per-user limits allow from one person and fine for this site). A warm JVM per sandbox with a fresh class loader per run was rejected: user code would share a JVM with the harness and with the previous submission's static state.

## Threat model and what stops it

Every row is exercised by `SandboxSecurityIT` (real image, the same flags as `infra/compose.yml`):

| Threat | Mitigation | Observed in the test |
|---|---|---|
| Container escape / privilege escalation | user code runs as uid 61001/61002 (`setpriv --clear-groups --no-new-privs --inh-caps=-all`), zero capabilities, Docker default seccomp, `no-new-privileges`, read-only rootfs, tmpfs `noexec,nosuid,nodev`, no Docker socket anywhere; optional gVisor | `CapEff/CapPrm/CapAmb 0`, `NoNewPrivs 1`, `Seccomp 2`, no groups; `kill -9 1` fails; `/var/run/docker.sock` absent |
| Infinite loop / sleep | per-test wall-clock limit (exercise `timeLimitMs`), SIGKILL; `RLIMIT_CPU`; worker watchdog halts PID 1 at the job deadline | killed at 3000 ms → `TIME_LIMIT` |
| Fork bomb / thread bomb | `RLIMIT_NPROC=64` for the job uid (threads count), container `pids_limit: 160` | stopped at 17 processes / 35 threads; worker unaffected, next test runs |
| Memory bomb (2 GB) | `-Xmx` per exercise, `MaxDirectMemorySize=8m`, `sun.misc.Unsafe` not in the image, container `mem_limit 320m` with no swap, job processes get `oom_score_adj 1000` | heap and direct buffers → `OutOfMemoryError`; FFM 2 GB → OOM-killed (137); a 400 MB shell string → OOM-killed; the sandbox goes on |
| Disk fill (1 GB) | rootfs read-only; `/scratch` 16 MB, `/tmp` 2 MB, `/work` 8 MB tmpfs (RAM, counted in the 320 MB); `RLIMIT_FSIZE 8 MB` | stopped at 8 MB (`File too large`); `/`, `/opt`, `/etc`, `/work` not writable |
| Output flood | stdout capped (64 KB), process killed at the cap; stderr 8 KB | `OUTPUT_LIMIT` |
| Network exfiltration / attacking the DB or host | `network_mode: none` (loopback only); the job channel is a file directory | 1.1.1.1, 8.8.8.8, Docker host 172.17.0.1, DNS 127.0.0.11, `db:5432` all unreachable |
| Reading other submissions / hidden tests | one job per container lifetime; I/O dir is `root:1500 2770`, the job uid is not in group 1500; expected outputs never leave the API (not in the job, not in the DB); hidden tests' stdout/stderr/input are never returned to the client (a submission could print its own hidden input) | `/io`, `/io/job/Main.java`, `/proc/1/environ`, `/proc/1/mem`, `/proc/1/root` denied; files and a background process planted by one job are gone in the next (new boot id) |
| Host files (`/etc/passwd`) | it is the image's own file; no bind mounts | only Alpine's users + `job1`/`job2` |
| `System.exit`, crashes | each test is its own JVM; exit code recorded | `exit 42` → `RUNTIME_ERROR`, other tests unaffected |
| Forged results | the sandbox only reports raw stdout; the API compares with expected output it never sent | — (by construction; `GraderTest`) |
| DoS on the shared VPS | one sandbox by default, two at most on this VPS (hard cap on concurrency), each `cpus 0.5`, `cpu_shares 256` (lower weight than every other container, incl. game-mamnon), 320 MB, 160 pids; runner 0.25 CPU / 128 MB / 64 pids; per user 10 runs/min, 200/day, 1 in flight; global queue cap 20 → 429 + `Retry-After`; jobs not picked up in 3 min fail; logs capped at 2 × 1 MB | `CodeRunTest` (limits), compose |
| Runner compromise | the runner never runs user code; it always connects as the least-privilege role `sob_runner` (`runner-role.sql`: no access to users, sessions, progress, grading; compose refuses to start without its credentials, never falls back to the app user) | `JobQueueIT.the_least_privilege_role_…` |
| Compiler bombs | javac runs as the job uid with its own time/memory limits, `-proc:none` (no annotation processors) | compile time-out → reported as compile error |

Residual risk: a Linux kernel bug reachable from an unprivileged seccomp-filtered process. If that ever matters, install gVisor once (below) and set `SANDBOX_RUNTIME=runsc`.

## Resource caps (infra/compose.yml)

| Service | CPU | RAM (no swap) | pids | Other |
|---|---|---|---|---|
| sandbox-1 (sandbox-2 opt-in) | 0.5 each, `cpu_shares 256` | 320 MB each (worker ~35 MB idle) | 160 | network none, read-only, tmpfs 8 + 16 + 2 MB, I/O volume 8 MB tmpfs |
| runner | 0.25 | 128 MB (`-Xmx48m`, ~50 MB RSS) | 64 | read-only, no capabilities |
| per test (in the sandbox) | wall `timeLimitMs`, `RLIMIT_CPU` | `-Xmx memoryMb` (≤ 256) | `RLIMIT_NPROC 64` | `RLIMIT_FSIZE 8 MB`, 64 open files, no core dumps |

Idle cost (default, one slot): ~70 MB RAM (runner 36 MB + sandbox 35 MB measured), ~0 CPU. Worst case with one run in flight: 0.5 + 0.25 CPU of the 1 vCPU (lowest priority under contention), 448 MB RAM.

**One slot by default** (the VPS has 1 vCPU / 2 GB shared with game-mamnon). To enable the second slot once there is headroom, add to `~/sob/.env` and redeploy:

```bash
COMPOSE_PROFILES=runner-slot-2
RUNNER_SLOTS=/sandbox/1,/sandbox/2
```

`sandbox-2` only exists under that profile; the runner only uses the slots listed in `RUNNER_SLOTS` (default `/sandbox/1`).

## Host prerequisites

None. Docker with cgroup v2 (Ubuntu 24.04 default) is all it needs. Nothing on the VPS was changed.

**Database role, automatic.** The deploy job (`platform.yml`, "Pull and start"): if `~/sob/.env` has no `RUNNER_DB_PASSWORD`, it generates one (`openssl rand -hex 24`) and appends `RUNNER_DB_USER=sob_runner` + the password (never printed); it starts everything except the runner, waits for the API (Flyway creates `code_job`), applies `apps/runner/runner-role.sql` (idempotent: create role if missing, grants) plus `alter role … password` through `psql` on stdin with all output discarded, then starts the runner.

Optional hardening, one time, by the owner (gVisor as an extra kernel boundary):

```bash
# as root on the VPS (https://gvisor.dev/docs/user_guide/install/)
curl -fsSL https://gvisor.dev/archive.key | gpg --dearmor -o /usr/share/keyrings/gvisor-archive-keyring.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/gvisor-archive-keyring.gpg] https://storage.googleapis.com/gvisor/releases release main" > /etc/apt/sources.list.d/gvisor.list
apt-get update && apt-get install -y runsc
runsc install && systemctl reload docker      # registers the "runsc" runtime; running containers are not touched
echo SANDBOX_RUNTIME=runsc >> ~/sob/.env       # then re-run the deploy (or docker compose up -d sandbox-1 sandbox-2)
```

## Scaling: a second runner host

The queue is the `code_job` table; any number of runners on any number of hosts share it (`FOR UPDATE SKIP LOCKED`: a job goes to exactly one runner, no runner waits on another; a lease lets the API fail jobs of a runner that died). Capacity is the sum of sandbox slots of runners whose heartbeat is fresh.

1. Give the new host a private path to Postgres (WireGuard/Tailscale; then publish the port only on that interface, e.g. `ports: ["10.8.0.1:5432:5432"]` on `db`). Do not expose Postgres to the Internet.
2. The role already exists on the main VPS (created by the deploy). Use the same `RUNNER_DB_PASSWORD` from `~/sob/.env`, or give the host its own role by running `runner-role.sql` with another name.
3. On the new host: `docker compose -p sob-runner --env-file runner.env -f infra/compose.runner-host.yml up -d` with `RUNNER_ID=<unique>`, `DB_URL=jdbc:postgresql://10.8.0.1:5432/backend`, `RUNNER_DB_USER=sob_runner`, `RUNNER_DB_PASSWORD=…`, `SANDBOX_TAG`/`RUNNER_TAG`.
4. Slots per host: one by default; for two set `COMPOSE_PROFILES=runner-slot-2` and `RUNNER_SLOTS=/sandbox/1,/sandbox/2`. More: add `sandbox-N` + its volume for each (the runner image already has `/sandbox/1..4`).

Production (since 07/12/2026): the web box runs without the `coderunner` profile; the runner host is vinh-vps, brought up by the `runner-host` job of `platform.yml` (on every runner build, or `workflow_dispatch`) from `~/sob-runner/runner.env`.

Limits are config, not code: `CODE_RUNS_PER_MINUTE`, `CODE_RUNS_PER_DAY`, `CODE_MAX_QUEUED` (API), `RUNNER_SLOTS` (compose) / `SLOT_DIRS` (runner), `COMPILE_TIMEOUT_MS`, `POLL_INTERVAL_MS`, `HEARTBEAT_MS` (runner), per-exercise `timeLimitMs` / `memoryMb`.

## Protocol between runner and sandbox

One tmpfs directory per slot (`/sandbox/N` in the runner, `/io` in the sandbox), every write is write-to-temp + atomic rename:

1. sandbox boots → cleans the directory → `ready` (`bootId=<uuid>`);
2. runner sees a boot id it has not used → claims a job → `job/` (`job.properties`, `Main.java`, `t1.in…tN.in`);
3. sandbox runs it → `result/` (`result.properties`, `compile.txt`, `tN.out`, `tN.err`) → exits after ≥ 10 s of life;
4. runner checks job id + boot id, stores the raw result (`code_job.result`), deletes both directories, waits for the next boot id. A new boot id while waiting means the sandbox died mid-job (e.g. OOM-killed worker) and the job fails.

## Adding an exercise

1. `apps/api/src/main/resources/exercises/<lab-slug>/` (the slug of the lab post, so the editor appears on `/project/<lab-slug>/`):
   `exercise.properties` (`title.vi`, `title.en`, `timeLimitMs`, `memoryMb`), `statement.vi.md`, `statement.en.md` (paragraphs, `-` lists, `|` tables, `` `code` ``, `**bold**`), `Main.java` (starter, `public class Main`, reads stdin, writes stdout), `examples/1.in` + `1.out` …, `hidden/1.in` + `1.out` … (≤ 20 tests, ≤ 1 MB per input, ≤ 3 MB in all).
2. A reference solution in `apps/api/src/test/resources/exercise-solutions/<slug>/Main.java`; generate the `.out` files with it. `ExerciseCatalogTest` fails unless the reference passes every test and the starter compiles but does not.
3. Outputs are compared line by line, ignoring trailing spaces and trailing blank lines.

## Incident labs use the same queue

The API's `incidentlab` module (simulated production incidents, owner-only until launch) queues its verifications through `CodeRunService.enqueue` (`code_job.exercise = incident:<slug>`): same runners, sandboxes, per-user and global limits, nothing changes here. A lab's multi-file service is assembled into the one `Main.java` the sandbox compiles, with a hidden harness that runs one check per test and prints a verdict authenticated by a per-run nonce (`incidentlab/domain/SourceAssembler`, `VerifyGrader`). Lab content and its local check script: `apps/api/src/main/resources/incident-labs/`, `apps/api/scripts/incident-lab-check.sh`.

## AWS labs: a second slot pool

AWS lab jobs (`code_job.kind` = `AWS_CLI` / `AWS_TF`, V75) go through the same queue but only AWS slots claim them (`AWS_SLOT_DIRS`, at most `AWS_MAX_SLOTS` = 2), and Java slots only claim `JAVA`. An AWS slot is an `apps/aws-sandbox` container (aws-emulator + AWS CLI + Terraform) behind `/aws/N`, same ready/job/result protocol (`AwsSlot`); the lease covers the learner's limit plus 28 s per probe plus 60 s. The heartbeat reports both pools (`code_runner.aws_slots`, `aws_busy`); the API checks AWS capacity with `aws_slots`. Details, limits and how to check it on prod: `apps/aws-sandbox/README.md`.

## Running the tests

`./mvnw -B verify` (needs Docker). `SandboxSecurityIT` builds `apps/sandbox` and the runner image from `target/`, then submits the malicious samples; `JobQueueIT` runs four concurrent runners against one queue and checks the least-privilege role. On a non-default Docker socket set `DOCKER_HOST` and `TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE=/var/run/docker.sock`.
