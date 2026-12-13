# Spike: AWS labs on aws-emulator (13/12/2026)

Option A, approved 13/12: each lab gives a task, the learner submits AWS CLI commands or Terraform, the code runner runs them against [aws-emulator](https://github.com/aws/aws-emulator) (CC0), and we grade by querying the emulator's state.

**Verdict: GO.** One slot (one emulator per run) fits on vinh-steelreed now. Plan for 2 slots, not 3: 3 parallel slots only fit when no CI build is running on the box.

## What was tested

- **Host:** vinh-steelreed (2 vCPU, 3.4 GB RAM, 4 GB swap). The SteelReed runner, sandbox-1 and Redis were running, and CI runners build-2/2b were often busy (a `next-build` job used up to 1 GB RSS during the tests).
- **Emulator:** `aws-emulator` **1.0.1216**, release date 2026-12-12, commit `3949f9f42b1322f254874c88ebdc478c8008b866`. AWS publishes **no prebuilt image**, only an RPM/DEB. The image was built from the official Dockerfile (amazonlinux:2023-minimal + `aws-emulator-x86_64.rpm`) in 2.5 min. There is no Rust build: a source build needs 100 GB of disk.
- **Run flags:** `--telemetry off` and `EMULATOR_TELEMETRY=off` (the startup notice confirms "disabled"), `--memory=512m --memory-swap=512m --cpus=1`.
- **Client:** amazonlinux + AWS CLI 2.43.7 + Terraform 1.9.8, with provider `hashicorp/aws` 5.100.0 baked in as a filesystem mirror. The client shares the emulator's network namespace (`--network container:<emu>`), and the emulator sits on a `--internal` Docker network.
- **Lab run:** 29 CLI calls: STS get-caller-identity; S3 create-bucket, put/get-bucket-versioning, put-object; IAM create-user, create-policy, attach-user-policy, list-attached, create-role; SQS create-queue, send, receive (body checked); DynamoDB create-table, wait table-exists, put-item, get-item (value checked); EC2 describe-images, run-instances, describe-instances; VPC create-vpc, create-subnet, create-security-group, authorize-ingress; Lambda create-function (python3.12 zip), wait active, invoke (result checked: `{"n":41}` → `{"n":42}`).
- **Terraform run:** S3 bucket + versioning, IAM user, policy and attachment, SQS, DynamoDB, VPC, subnet and SG, using custom `endpoints`, `skip_credentials_validation`, `skip_requesting_account_id` and `s3_use_path_style`.

## Measurements

| Metric | Value |
|---|---|
| Image size | 2.46 GB as built (an RPM `ADD` layer + 1.38 GB installed binary); ~1.4 GB with a multi-stage build. Client image 1.83 GB (CLI + Terraform + provider). |
| Cold start (`docker run` → `/__admin/health` 200) | 1.2–6.4 s, typically 2.5 s (n=12; slow end = CPU contention with CI). The process itself is ready ~0.9 s after start (log timestamps). |
| Idle RAM | 225–325 MiB cgroup usage; RSS ≈ 245 MiB right after start. |
| RAM after one lab run | anon **287–290 MiB** in every run (stable, no growth); cgroup usage reaches the 512 MiB cap only through reclaimable page cache from the 1.4 GB binary. **0 OOM kills.** |
| Emulator CPU | ~0% idle; short spikes during calls. Each CLI call costs the **client** 100–140% CPU (Python startup). |
| Emulator-side latency (signed curl, 50 calls each) | STS p50 **7.6 ms** / p95 83 ms; SQS p50 **5.9 ms** / p95 56 ms |
| CLI call latency | 1.0–2.0 s per call, almost all AWS CLI startup on a busy 2-vCPU box |
| Full lab run (29 calls), sequential | 34–68 s (median ~41 s); 8 of 8 runs and 232 of 232 calls OK (3 of them while a CI build was running) after fixing 2 script bugs (see API notes) |
| Terraform (3 runs) | init 3–11 s (offline mirror), apply 44–69 s, destroy 36–57 s, all OK. Client RAM ~250 MiB (provider plugin). |
| 3 parallel, one emulator each | 3 × ~280–360 MiB + 3 × ~80 MiB clients; host min available **483 MB**, swap-out 0, a few swap-ins; each run 96–98 s (CPU-bound on CLI startup); 0 failures |
| 3 parallel clients, one shared emulator | emulator peak 456 MiB, CPU peak 83%; min available 626 MB; runs 110–111 s; 0 failures (names namespaced per run) |
| With CI `next-build` running | swap grew from ~0.7 GB to ~2 GB and available RAM fell below 500 MB. Do not stack 3 emulators on top of a CI build. |

## API support (for the services we need)

All calls passed on 1.0.1216. The two failures in the first trial were mistakes in our test script, and the emulator answered both the way AWS does: DynamoDB `ResourceNotFound` before the table became ACTIVE (labs must use `aws dynamodb wait table-exists`), and a security group name starting with `sg-` was rejected.

| Service | Calls tested | Result | Official fidelity score (release 1.0.1216) |
|---|---|---|---|
| S3 | create-bucket, versioning, put-object | OK | 91% (S3 Control 28%: host-prefixed, unreachable) |
| IAM | user, policy, attach, role | OK, **policies are stored but not evaluated** | 88% |
| STS | get-caller-identity (account `000000000000`) | OK | 85% |
| SQS | create, send, receive | OK | 91% |
| DynamoDB | create-table (CREATING→ACTIVE), put, get | OK | 95% |
| EC2 / VPC | run/describe-instances (no real VM), VPC, subnet, SG, ingress | OK | 80% |
| Lambda | create-function, invoke python3.12 (the code really runs) | OK | 85% |
| Terraform AWS provider 5.100 | 9 resources apply + destroy | OK | n/a |

The emulator covers 360 services in total.

## How state reset works

There is **no reset API** (the docs say: "To start with empty state, restart the emulator"). All state is in memory. There is also no account or region isolation: it is one account (`000000000000`), and resources are not separated by region. Credentials and the CA are regenerated on every start and written to `~/.aws/emulator/<port>/`, with auth on by default.

That leaves two ways to give a run a clean state:

1. **One emulator per run (recommended):** fresh state, fresh keys, no cross-learner leaks. Cold start is ~1 s for the process and 2.5 s typical for a container.
2. **One shared emulator with per-run name prefixes:** cheaper in RAM, but a learner can list or delete other learners' resources, grading can be polluted, and `list-*` answers include others' resources. **Rejected.**

## Recommended architecture (option A)

This keeps the current runner model: long-lived slot containers, `restart: always`, and no Docker socket anywhere.

- **New slot type `aws-1`:** an `aws-emulator` container plus a sandbox container with `network_mode: "service:aws-emu-1"`. The emulator itself uses `network_mode: none`, so both share a loopback-only netns: `https://127.0.0.1:9297` works with the self-signed cert, and there is **zero egress** (tested: `registry.terraform.io` was unreachable from the client).
- **Reset per job without a Docker socket:** the slot's worker sends `SIGTERM` to the emulator and restarts it, either by running `aws-emulator` as a child process inside an AWS sandbox image (simplest: a fresh process per job, ~1 s), or by letting a `restart: always` emulator container exit with `--idle-timeout` after the job. The child-process variant is preferred: one container, and the job waits on `/__admin/health`.
- **Sandbox image `sob-sandbox-aws`:** AWS CLI v2 + Terraform 1.9.x + pinned `hashicorp/aws` in a filesystem mirror (`TF_CLI_CONFIG_FILE` with `filesystem_mirror`), plus the env from the docs (`AWS_ENDPOINT_URL`, `AWS_CA_BUNDLE`, `AWS_SHARED_CREDENTIALS_FILE`, `AWS_DISABLE_HOST_PREFIX_INJECTION=true`, `AWS_EC2_METADATA_DISABLED=true`). Terraform needs explicit provider `endpoints` (or `AWS_ENDPOINT_URL`) and `s3_use_path_style`.
- **Grading:** after the learner's script finishes, the worker runs checker calls itself against the same emulator, for example `get-bucket-versioning == Enabled`, `get-policy-version` document JSON contains only `s3:Get*`/`s3:List*`, `get-item` value. IAM is not enforced, so grade **what was declared, never what is allowed**.
- **Resource limits per AWS slot:** emulator `mem_limit 512m`, `memswap_limit 512m` (anon ~290 MiB plus page cache); learner side `mem_limit 384m` for CLI labs, 640m when Terraform is allowed; `cpus 1.0`, `cpu_shares 256`; pids 160. Job timeout: 120 s for CLI labs, 240 s for Terraform labs (apply+destroy took up to ~2 min under load). Cap a submission at ~30 CLI calls, or one Terraform apply.
- **Concurrency on vinh-steelreed: 1 AWS slot now, 2 at most.** The 3-slot test left only 483 MB available while idle; with a CI build on the same box that means swapping. Queue the rest (jobs already come from Postgres).
- **Pinning:** pin the RPM by version (`.../aws-emulator/1.0.1216/...` or a checksum), not `LTS/latest`. Releases come several times a day, so bump on purpose and re-run the lab checkers in CI on a non-prod runner.
- **Image size:** use a multi-stage build so the RPM layer is not kept (~1.4 GB instead of 2.46 GB). Disk on vinh-steelreed has 18 GB free.

## Risks

- **Fidelity drift:** daily AI-generated releases can change behavior. Pin the version and keep a checker smoke test per lab.
- **IAM not enforced:** "read-only policy" labs can only check the policy document, not effective access. Say so in the lab text.
- **Memory:** a 1.4 GB binary and ~290 MiB per instance; stacking with CI builds on the same 3.4 GB box causes swapping. Mitigation: 1–2 slots, `cpu_shares` low, and longer term move CI off vinh-steelreed or add RAM.
- **Latency is dominated by AWS CLI startup** (~1 s/call on 2 vCPU). A 25-call lab takes ~40 s. Keep labs small, or allow `aws ... --cli-input-json` batches.
- **Telemetry is on by default.** Set it off in three places: the flag, the env var and `config.toml` in the image.
- **Security:** the emulator says it is not a security boundary. Keep it in a netns with no egress, run as non-root with a read-only rootfs, and never put real AWS credentials in the sandbox env.
- **Single region per emulator:** multi-region labs would need N emulators. Avoid them.

## Go/no-go

**GO** for option A with one emulator per run, 1–2 AWS slots on vinh-steelreed, and grading by state queries. The first labs can cover S3, IAM (declarative checks only), SQS, DynamoDB, Lambda, EC2/VPC basics, and one Terraform lab.
