# aws-sandbox: AWS labs on aws-emulator

Members write AWS CLI commands or a Terraform file in an AWS lab (`/project/?tab=aws-labs`, flag `aws_labs`), press **Run**, and get a result per check. Decision and measurements: `docs/spikes/aws-emulator-2026-12-13.md`.

```
web ──POST /api/aws-labs/{slug}/runs──▶ api (awslab) ──code_job kind=AWS_CLI|AWS_TF──▶ Postgres ◀──claim (AWS pool only)── runner
                                         │ grades probe output (AwsGrader)                                     │ /aws/1 tmpfs
                                         └◀── poll GET /api/aws-labs/runs/{id} ◀── code_job.result ◀── aws-1 (one job, then exit)
```

- **One emulator per run.** aws-emulator has no reset API and one shared account, so the container starts a fresh emulator at boot (~1 s, warm before the job arrives), runs one job and exits; `restart: always` gives the next job an empty emulator with new keys.
- **No Docker socket, no network.** `network_mode: none` (loopback only), read-only rootfs, caps SETUID/SETGID/KILL for PID 1 only. The emulator runs as uid 62000, the learner's script as 62001 (nice 10, wall-clock limit, 16 MB file cap, `oom_score_adj 1000`, no capabilities, cannot read `/io` or signal the emulator), the probes as 62002.
- **Grading is declarative.** After the script, the sandbox runs the lab's probes (read-only AWS CLI queries that live only in the API: `apps/api/src/main/resources/aws-labs/<slug>/lab.json`) and returns their raw output. The API grades with JSON-path checks. IAM is stored but not enforced by the emulator, so IAM labs check the policy document.
- **Pinned.** `aws-emulator` 1.0.1216 (commit `3949f9f`), AWS CLI 2.43.7, Terraform 1.9.8, provider `hashicorp/aws` 5.100.0, all by sha256. Telemetry is off by flag, env and `config.toml`. Multi-stage build: the RPM layer is dropped (~2.7 GB instead of ~5 GB).

## Limits

| | Value | Where |
|---|---|---|
| AWS slots | 1 by default, at most 2 (`AWS_MAX_SLOTS`) | `RUNNER_AWS_SLOTS` + profile `aws-labs` / `aws-labs-2` in `~/sob-runner/runner.env` |
| Container | 1152 MB RAM, no swap (emulator 512 + learner 640), 1 CPU, `cpu_shares 256`, 256 pids | `infra/compose.runner-host.yml` |
| Idle cost | ~260–290 MB per slot (the emulator waits for a job) | measured on vinh-steelreed |
| Learner time | CLI 120 s, Terraform 240 s (init + plan + apply) | `app.aws-labs.*` (API) |
| Probe time | 25 s each | `worker.sh` |
| Per member | 1 run in flight, 10/min, 200/day shared with code runs; 40 AWS runs/day | `CODE_RUNS_*`, `AWS_LABS_PER_DAY` |
| Queue | 8 AWS jobs waiting (`CODE_AWS_MAX_QUEUED`), failed after 10 min | API |

Measured (build host, 13/12): boot 0.5–2 s; CLI labs 3–9 s end to end; Terraform labs 35–40 s; peak container RAM ~680 MB during `terraform apply`.

## Files

- `Dockerfile`, `worker.sh` (PID 1, file protocol shared with `apps/sandbox`), `tf/` (preconfigured provider + offline mirror config), `config.toml`.
- `test/run-job.sh <image> <cli|terraform> <script> [probes…]`: one job with the compose flags, as the runner would (any user with Docker).
- `test/record-fixtures.sh <image> <labs-dir> <out>`: runs every lab's solution and starter; the output goes to `apps/api/src/test/resources/aws-lab-fixtures`, where `AwsLabContentTest` checks that each solution passes and each starter fails.

## Build and deploy

CI job `aws-sandbox-image` (main only, self-hosted build runner, never a straffico server) tags the image `src-<content key of the files above>`, builds only when that tag is missing on GHCR, smoke-tests it (`test/run-job.sh`) and pushes. `runner-host` writes `AWS_SANDBOX_TAG` to `~/sob-runner/runner.env` and, the first time, turns on one slot (`RUNNER_AWS_SLOTS=/aws/1`, profile `aws-labs`).

**Bumping the emulator:** change `EMULATOR_VERSION` + `EMULATOR_SHA256` (`sha256sum` of `https://downloads.aws.com/aws-emulator/packages/aws-emulator/LTS/aws-emulator-<version>-1-x86_64.rpm`), build on the build host, re-run `test/record-fixtures.sh` and commit the new fixtures. A red `AwsLabContentTest` means the new version answers differently.

## Check it on prod

1. Owner (flag `aws_labs` = OWNER): open `https://steelreed.com/project/?tab=aws-labs`, lab 1, paste the model answer below, **Run**: queued → starting → running → 3/3 checks.
2. `docker ps --filter name=sob-runner-aws` on the runner host: `aws-1` restarts after each job (new container, new emulator).
3. Admin → Activity shows the AWS lab block (runs, pass rate, average run and wait).

```bash
aws s3api create-bucket --bucket sr-lab-assets
aws s3api put-bucket-versioning --bucket sr-lab-assets --versioning-configuration Status=Enabled
aws s3api put-public-access-block --bucket sr-lab-assets --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
```
