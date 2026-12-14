---
title: "CI/CD for a Spring Boot backend: a GitHub Actions pipeline from commit to production"
description: "How CI, continuous delivery and continuous deployment differ; a GitHub Actions workflow for a Spring Boot 4 service on Java 25 (build, Testcontainers, static analysis, image build and scan, deploy); build once and promote, secrets and OIDC, pinning actions to a SHA, Flyway in the pipeline, rollback; Dependabot, Renovate and AI review as extra gates while a human still approves."
date: 2026-11-18
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [ci-cd, github-actions, testcontainers, flyway, docker, devops]
---

:::summary
```mermaid
flowchart LR
  PR["PR: dev or bot"] --> G["Machine gates: tests, scans, AI review"]
  G --> H{"Human approval"}
  H --> IMG["Image sha-commit, built once"]
  IMG --> ENV["Staging then production, same digest"]
```

- **Build once, promote many times**: staging and production run the exact digest built from `main`; a release only adds a label.
- Cheap, often-failing steps first: compile, unit tests, Testcontainers, static analysis, image, scan, deploy.
- Secrets: OIDC instead of long-lived keys, minimal `permissions`, third-party actions pinned to a commit SHA.
- Migrations run before rollout and stay backward compatible (expand → contract); rolling back code doesn't roll back the database.
- Dependabot, Renovate and AI review are secondary gates: they open PRs and comment; approving and merging stay with humans.

**Read on if:** you're setting up GitHub Actions for a Spring Boot service, or about to turn on dependency bots and AI review.
:::

::::sheet
### CI, delivery and deployment
Three steps in a row: **CI** builds and tests every commit, **continuous delivery** always has a build one click from production, **continuous deployment** drops the click.

| | Automated up to | Fits |
| --- | --- | --- |
| CI | build + test each commit | every team |
| Delivery | staging, prod awaits approval | most backend teams |
| Deployment | production | web apps deploying daily |

### The shape of a pipeline
**Cheap, likely-to-fail steps go first**. PRs only build and test; `main` adds the image and staging; tag `v1.4.0` promotes that exact image.

```mermaid
flowchart TD
  PR["Pull request"] --> BT["Compile, unit, Testcontainers, static analysis"]
  M["Push main"] --> BT
  BT --> IMG["Build image, scan, push sha-commit"]
  IMG --> STG["Deploy staging"]
  TAG["Tag v1.4.0"] --> PRO["Tag existing digest as 1.4.0"]
  PRO --> PROD["Approve, deploy production"]
```

### Build once, promote many times
The image is built from `main` **once**; staging and production run that exact **digest**. Environments differ only in config.

- Immutable tag `sha-<commit>`, releases add SemVer `1.4.0`
- Never deploy `latest`
- Scan for vulnerabilities before pushing the image
- Rebuilding per environment: production runs something never tested

### Keeping secrets in CI
Prefer **OIDC**: GitHub issues a short-lived token, the cloud swaps it for temporary credentials, no long-lived key to leak.

```yaml
permissions:
  contents: read
  id-token: write   # for OIDC
jobs:
  deploy:
    environment: production
```

### Migrations and rollback
Flyway runs **before** the rollout and must stay backward compatible (**expand → contract**), since old and new pods share the new schema.

| Situation | What to do |
| --- | --- |
| Buggy code | Redeploy the previous digest |
| Logic bug | Turn off the feature flag first |
| Bad migration | Write a new forward fix |
| Renaming a column | Split across several releases |

### Remember
- Rolling back code doesn't roll back the database; schema only moves forward.
- Wire the quality gate into `main`'s required status checks.
- Track DORA: deploy frequency, lead time, failure rate, recovery time.
- A PR should get results in about 10 minutes.
- Dependency bots and AI review only open PRs and comment; a human approves.
### Interview points
- Why build once and promote? → Production runs exactly what was tested.
- How do you handle secrets? → Environment secrets, OIDC, minimal `permissions`.
- Deploy fails after a migration? → Redeploy the old digest; fix schema forward.
### Common mistakes
- Using third-party actions by tag: a tag can be moved to malicious code.
- Editing a migration that already ran: Flyway reports a checksum mismatch.
- Using `pull_request_target` to build fork code with secrets.
::::

## 1. The problem

Tag `v1.4.0`, and the production job rebuilds the image, pulling in a new SNAPSHOT: 30% of requests return 500 although staging was green. Rolling back to the old digest takes 20 minutes and still fails, because a migration just renamed a column.

## 2. Key idea

The pipeline is the only road from commit to production. It breaks when **what reaches production differs from what was tested**, or when an automated step has no owner. The image from `main` is tagged `sha-<commit>`; a release only adds the label `1.4.0` to the same digest.

| Failure point | Symptom | Root cause |
| --- | --- | --- |
| Rebuilding per environment | staging green, production broken | production runs an image that was never tested |
| Drifting actions, dependencies | a secret leaks into logs | pinned by tag, updates nobody reads |
| Incompatible migration | still broken after rollback | the database doesn't roll back with the code |
| 25-minute PR wait | developers batch huge PRs | no cache, repeated test setup, images built on PRs |

### 2.1 Which gates block, which only advise?

| Choice | Use when | Don't use when |
| --- | --- | --- |
| Continuous delivery (approval button) | you need to pick the moment: banking, payments | the button is just ritual |
| Continuous deployment | tests, monitoring, automatic rollback are trusted | you can't yet measure failure rate and recovery time |
| Blocking gate (required status check) | tests, new issues in new code, fixable severe CVEs | style preferences, CVEs with no fix |
| AI review | a first pass: obvious bugs, missing tests, leaked secrets | replacing human approval |
| Bot auto-merge | patch releases that passed every check | majors, Spring Boot, the JDK, base images |

## 3. In GitHub Actions

```yaml
on:
  pull_request:
  push: { branches: [main], tags: ['v*.*.*'] }
permissions:
  contents: read                # jobs that need more ask for it
jobs:
  build-test:
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    steps:
      # pin the SHA, keep the version in a comment so bots can update it
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
      - uses: actions/setup-java@v6
        with: { distribution: temurin, java-version: '25', cache: maven }
      - run: ./mvnw -B -ntp verify   # unit tests, Testcontainers, static analysis
  # image (main only): build, scan, push sha-<commit>
  # promote (tag): label the existing digest 1.4.0, no rebuild
  # deploy-*: staging or production environment, cloud login via OIDC
```

Other platforms: GitLab CI has `environment` and `id_tokens` for OIDC; Go or Node.js services just swap `./mvnw verify` for `go test ./...` or `npm ci && npm test`.

::::deep[Making the PR pipeline faster]
Measure before optimizing. Five changes usually cut the most:

- **Maven cache** (`cache: maven`): minutes of downloads become seconds.
- **Shared Testcontainers** for the whole suite (`static` containers in a base class, Spring context reused): 40 PostgreSQL startups become one.
- **No image builds on PRs**; on `main`, the Dockerfile copies the tested jar instead of running `mvn package` again.
- **Static analysis in a parallel job**.
- `concurrency` with `cancel-in-progress` to cancel stale runs on repeated pushes.

Dropping integration tests from PRs means SQL bugs only surface after merge, and a red `main` blocks the whole team. Bigger runners help little when most time is spent downloading and starting containers.
::::

## 4. Working with AI

**Hand to AI:** drafting workflows and `dependabot.yml`, reading red job logs, summarizing changelogs in bot PRs, first-pass review of each PR.

**Check yourself in AI-written code:**

- [ ] Workflow-level `permissions:` is `contents: read`; jobs that ask for more have a reason.
- [ ] Every third-party `uses:` is pinned to a 40-character SHA; no `pull_request_target` checks out PR code.
- [ ] Deploy jobs don't run `docker build` or `mvnw package`; they take a digest.
- [ ] Secrets go through `env:`, never command arguments or `echo`.
- [ ] Branch protection still requires a human approval; bots and AI don't count as reviewers.

## 5. Exercises

### Exercise 1: Review a "faster" workflow

The AI changed the production job: "faster, no waiting for the promote job, still safe thanks to caching". Find the problems and fix them.

```yaml
deploy-production:
  if: github.ref_type == 'tag'
  environment: production
  steps:
    - uses: actions/checkout@v7
    - uses: docker/build-push-action@v7
      with: { push: true, tags: "ghcr.io/acme/orders-service:latest", cache-from: type=gha }
    - uses: aquasecurity/trivy-action@0.35.0
    - run: kubectl -n orders set image deployment/orders-service app=ghcr.io/acme/orders-service:latest
```

::::deep[Solution 1]
- **Rebuilding in production**: this isn't the digest tested on staging; caching makes builds faster, not identical. Keep the `promote` job that finds the digest by `sha-<commit>` and deploys by digest.
- **Deploying `latest`**: a moving tag; rollback has nothing to return to.
- **Scanning after pushing**, with no `exit-code: '1'`: it blocks nothing.
- **Actions by tag**: tags can be moved to other code; pin SHAs.
- The job reads production secrets without its own `permissions`.

Check: compare the digest running in production (`kubectl -n orders get deploy orders-service -o jsonpath='{..image}'`) with the one deployed to staging from the same commit.
::::

### Exercise 2: Review a column-rename migration

`orders` has `customer_name`, to be renamed `full_name`. 3 pods, rolling updates, one-version rollback. The AI writes `ALTER TABLE orders RENAME COLUMN customer_name TO full_name;` and says "no downtime, the statement is instant". Find the problem and rewrite the plan.

::::deep[Solution 2]
The statement is instant, but old pods still running (and the old version on rollback) break immediately because `customer_name` is gone. Split into three releases:

1. **Expand**: `ADD COLUMN full_name varchar(200)`; code writes both, reads `COALESCE(full_name, customer_name)`. Rollback is safe.
2. **Migrate**: backfill `UPDATE orders SET full_name = customer_name WHERE full_name IS NULL` in batches; code reads `full_name` and stops writing the old column.
3. **Contract**: once no version reads `customer_name`, `DROP COLUMN`.
::::

## Summary

- Build once, deploy by digest; a release only adds a label.
- Secrets: OIDC, minimal `permissions`, actions pinned by SHA.
- Migrations before rollout, expand → contract; rollback doesn't rewind the database.
- Blocking gates for tests and new issues; bots and AI are secondary gates.
- Measure before optimizing the pipeline.

Further reading: [An AI-agent-friendly codebase](/en/posts/codebase-than-thien-voi-ai-agent).

## Useful phrases for interviews

- "Every merge to main goes through the same pipeline."
- "We build the artifact once and promote the same digest through every environment."
- "Promoting a release just adds a tag to an existing digest."
- "Cheap, failure-prone steps run first so developers get feedback early."
- "The quality gate only applies to new code."
- "OIDC gives us short-lived credentials instead of static keys."
- "We pin third-party actions to a full commit SHA."
- "Every migration must be backward compatible with the previous release."
- "We rename columns with expand and contract over three releases."
- "Rolling back means redeploying the previous digest; the schema only moves forward."
- "Dependabot waits a seven-day cooldown before proposing a new release."
- "AI review leaves comments; a human on the team still owns the approval."

---

Self-compiled notes from official documentation and hands-on practice.
