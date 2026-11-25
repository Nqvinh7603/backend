---
title: "CI/CD for a Spring Boot backend: a GitHub Actions pipeline from commit to production"
description: "How CI, continuous delivery and continuous deployment differ; a complete GitHub Actions workflow for a Spring Boot service (build, unit tests, Testcontainers, static analysis, image build and scan, deploy); Maven caching, branching, image tags, secrets and OIDC, quality gates, Flyway in the pipeline, promoting artifacts across environments, faster pipelines and rollback."
date: 2026-11-18
area: devops-tooling
level: mid
kind: practice
series: backend-advanced
tags: [ci-cd, github-actions, testcontainers, flyway, docker, devops]
---

The CI/CD pipeline is the only road from commit to production; if it's slow, under-tested or leaks secrets, the whole team pays. This post builds a GitHub Actions workflow for a Spring Boot service and explains each decision: where tests run, how images are tagged, when migrations run, and how to roll back. Read [Docker for Spring Boot](/en/posts/docker-cho-spring-boot) and [the 12-Factor App](/en/posts/twelve-factor-app) first.

:::summary
- CI builds and tests every commit; delivery is one click to production; deployment needs no click.
- **Build once, promote many times**: staging and production run the exact digest built from `main`.
- Cheap, failure-prone steps first: compile, unit tests, Testcontainers, static analysis, image, scan, deploy.
- Secrets: OIDC over long-lived keys, minimal `permissions`, pin third-party actions to a commit SHA.
- Migrations run before the rollout and stay backward compatible (expand → contract).
- Trap #1: rolling back code (redeploying the previous digest) doesn't roll back the database; schema only moves forward.

**Picture it:** a factory inspection line: reject defects as early and cheaply as possible; what passes gets stamped and shipped, nobody builds a fresh one at the shop.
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
### Interview points
- Why build once and promote? → Production runs exactly what was tested.
- How do you handle secrets? → Environment secrets, OIDC, minimal `permissions`.
- Deploy fails after a migration? → Redeploy the old digest; fix schema forward.
### Common mistakes
- Using third-party actions by tag: a tag can be moved to malicious code.
- Editing a migration that already ran: Flyway reports a checksum mismatch.
- Using `pull_request_target` to build fork code with secrets.
::::

## 1. CI, continuous delivery and continuous deployment

**Key idea:** CI asks "does this code break anything", delivery asks "is it ready to release", deployment removes the click altogether.

| | Continuous integration | Continuous delivery | Continuous deployment |
| --- | --- | --- | --- |
| Automated up to | build + test on every commit | staging; production waits for approval | production |
| Requires | trustworthy automated tests | repeatable deploys, a production-like environment | tests, monitoring, automatic rollback; feature flags |
| Fits | every team | most backend teams | web products deploying many times a day |

:::tradeoff[Continuous delivery or continuous deployment]{level=senior}
| | Delivery (approval button) | Deployment (no button) |
| --- | --- | --- |
| Gain | Pick the moment; fits banking, payments | Small changes, easy to bisect |
| Cost | Changes pile up into bigger, riskier releases | Needs strong tests, monitoring, feature flags |
:::

::::deep[DORA and feature flags]
- Measure the pipeline with the four DORA metrics: deployment frequency, lead time, change failure rate, time to restore.
- Lead time runs from commit to production. CI also means frequent merges to trunk.
- Common in practice: automatic to staging, production behind an approval, then fewer approvals as DORA metrics improve.
- Delivery lets a person pick the moment to avoid peak hours; fits regulated domains.
- Deployment needs tests and monitoring strong enough to let the machine decide; feature flags separate "deploy" from "turn the feature on".
::::

## 2. The shape of a pipeline

**Key idea:** a PR only builds and tests; a merge to `main` adds the image and staging; a `v1.4.0` tag promotes that same image to production.

```mermaid
flowchart LR
  PR[Pull request] --> BT["build-test: compile, unit, Testcontainers, static analysis"]
  M[Push main] --> BT --> IMG["image: build, scan, push sha-commit"] --> STG["deploy staging"]
  TAG["Tag v1.4.0"] --> PRO["promote: tag the existing digest as 1.4.0"] --> APP{"Production approval"} --> PROD["deploy production"]
```

"Build once" is factor V of [12-factor](/en/posts/twelve-factor-app): the image from `main` carries `sha-<commit>`, a release only adds a `1.4.0` label to the same digest.

## 3. The complete workflow

**Key idea:** `ci-cd.yml` handles build, image and promotion; `deploy.yml` is a reusable workflow for both environments. Passes `actionlint`, not run for real.

::::deep[ci-cd.yml, deploy.yml and Dockerfile.ci]
`.github/workflows/ci-cd.yml`:

```yaml
name: ci-cd

on:
  pull_request:
  push:
    branches: [main]
    tags: ['v*.*.*']

concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}

permissions:
  contents: read

env:
  IMAGE: ghcr.io/acme/orders-service

jobs:
  build-test:
    if: github.ref_type != 'tag'
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-java@v6

        with:
          distribution: temurin
          java-version: '21'
          cache: maven
      # unit test (Surefire), Testcontainers IT (Failsafe), Checkstyle, SpotBugs, JaCoCo
      - run: ./mvnw -B -ntp verify
      - if: failure()
        uses: actions/upload-artifact@v7
        with:
          name: test-reports
          path: target/*-reports/
      - if: github.event_name == 'push'
        uses: actions/upload-artifact@v7
        with:
          name: app-jar
          path: target/*.jar
          retention-days: 7

  image:
    needs: build-test
    if: github.event_name == 'push' && github.ref == 'refs/heads/main'
    runs-on: ubuntu-24.04
    permissions:
      contents: read
      packages: write
    outputs:
      digest: ${{ steps.push.outputs.digest }}
    steps:
      - uses: actions/checkout@v7
      - uses: actions/download-artifact@v8
        with:
          name: app-jar
          path: target
      - uses: docker/setup-buildx-action@v4
      - uses: docker/login-action@v4
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}
      - id: meta
        uses: docker/metadata-action@v6
        with:
          images: ${{ env.IMAGE }}
          tags: type=sha,format=long
      - name: Build locally for scanning
        uses: docker/build-push-action@v7
        with:
          context: .
          file: Dockerfile.ci
          load: true
          tags: orders-service:scan
          cache-from: type=gha
      - name: Scan before anything is pushed
        uses: aquasecurity/trivy-action@v0.36.0
        with:
          image-ref: orders-service:scan
          severity: CRITICAL,HIGH
          ignore-unfixed: true
          exit-code: '1'
      - id: push
        uses: docker/build-push-action@v7
        with:
          context: .
          file: Dockerfile.ci
          push: true
          tags: ${{ steps.meta.outputs.tags }}
          labels: ${{ steps.meta.outputs.labels }}
          cache-from: type=gha
          cache-to: type=gha,mode=max
          sbom: true

  deploy-staging:
    needs: image
    uses: ./.github/workflows/deploy.yml
    with:
      environment: staging
      image: ghcr.io/acme/orders-service@${{ needs.image.outputs.digest }}
    secrets: inherit

  promote:
    if: github.ref_type == 'tag'
    runs-on: ubuntu-24.04
    permissions:
      contents: read
      packages: write
    outputs:
      digest: ${{ steps.resolve.outputs.digest }}
    steps:
      - uses: docker/setup-buildx-action@v4
      - uses: docker/login-action@v4
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}
      - id: resolve
        name: Find the image already built and tested from this commit
        run: |
          DIGEST=$(docker buildx imagetools inspect "$IMAGE:sha-$GITHUB_SHA" \
            --format '{{json .Manifest}}' | jq -r .digest)
          docker buildx imagetools create --tag "$IMAGE:${GITHUB_REF_NAME#v}" "$IMAGE@$DIGEST"
          echo "digest=$DIGEST" >> "$GITHUB_OUTPUT"

  deploy-production:
    needs: promote
    uses: ./.github/workflows/deploy.yml
    with:
      environment: production
      image: ghcr.io/acme/orders-service@${{ needs.promote.outputs.digest }}
    secrets: inherit
```

`.github/workflows/deploy.yml`:

```yaml
name: deploy

on:
  workflow_call:
    inputs:
      environment:
        type: string
        required: true
      image:
        type: string
        required: true

jobs:
  deploy:
    runs-on: ubuntu-24.04
    environment: ${{ inputs.environment }}
    concurrency:
      group: deploy-${{ inputs.environment }}
      cancel-in-progress: false
    timeout-minutes: 30
    steps:
      - uses: actions/checkout@v7
      - name: Flyway migrate (expand-only migrations)
        env:
          FLYWAY_URL: ${{ secrets.DB_URL }}
          FLYWAY_USER: ${{ secrets.DB_MIGRATION_USER }}
          FLYWAY_PASSWORD: ${{ secrets.DB_MIGRATION_PASSWORD }}
        run: |
          docker run --rm -e FLYWAY_URL -e FLYWAY_USER -e FLYWAY_PASSWORD \
            -v "$PWD/src/main/resources/db/migration:/flyway/sql:ro" \
            flyway/flyway:13 -validateMigrationNaming=true migrate
      - name: Configure kubectl
        env:
          KUBECONFIG_DATA: ${{ secrets.KUBECONFIG }}
        run: |
          mkdir -p ~/.kube
          printf '%s' "$KUBECONFIG_DATA" > ~/.kube/config
          chmod 600 ~/.kube/config
      - id: rollout
        name: Roll out
        env:
          IMAGE: ${{ inputs.image }}
        run: |
          kubectl -n orders set image deployment/orders-service app="$IMAGE"
          kubectl -n orders rollout status deployment/orders-service --timeout=5m
      - name: Smoke test
        env:
          BASE_URL: ${{ vars.BASE_URL }}
        run: curl -fsS --retry 5 --retry-all-errors "$BASE_URL/actuator/health/readiness"
      - name: Roll back on failure
        if: failure() && steps.rollout.outcome != 'skipped'
        run: kubectl -n orders rollout undo deployment/orders-service
```

`Dockerfile.ci` only packages the tested jar (the full version with a build stage is in the [Docker post](/en/posts/docker-cho-spring-boot)):

```dockerfile
FROM eclipse-temurin:21-jre AS extract
WORKDIR /x
COPY target/*.jar app.jar
RUN java -Djarmode=tools -jar app.jar extract --layers --destination out

FROM eclipse-temurin:21-jre
RUN groupadd --system app && useradd --system --gid app --no-create-home app
WORKDIR /app
COPY --from=extract /x/out/dependencies/ ./
COPY --from=extract /x/out/spring-boot-loader/ ./
COPY --from=extract /x/out/snapshot-dependencies/ ./
COPY --from=extract /x/out/application/ ./
USER app
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError"
ENTRYPOINT ["java", "-jar", "app.jar"]
```

Assumptions: the POM binds Checkstyle, SpotBugs and JaCoCo (with a coverage threshold) to the `verify` phase. The Kubernetes Deployment is `orders-service` with a container named `app`. GitHub environments `staging` and `production` exist; `production` has a required reviewer and only allows `v*` tags. I checked `extract --layers` with the jar renamed to `app.jar` (the `application` layer contains exactly `app.jar`). Action versions are the latest GitHub releases as of 18 Nov 2026.
::::

| Worth noticing | Why |
| --- | --- |
| `permissions: contents: read` | Only the image-pushing job adds `packages: write` |
| `concurrency` | PRs: cancel the old run; deploys: queue, never cancelled midway |
| Scan **before** push | A badly vulnerable image never gets a `sha-<commit>` tag to promote |
| `promote` | No rebuild: looks up the digest by the tag's commit |
| Rollback | Only runs if the rollout ran |

::::deep[How the workflow was checked]
- `actionlint` runs with shellcheck. Not run for real, since that needs a repo, a registry and a cluster.
- `permissions: contents: read` is set for the whole workflow.
- A new push to a PR cancels the old run; deploys to the same environment queue up.
- `promote` doesn't retest; a tag on a commit that never passed the `main` pipeline fails, which is exactly what we want.
::::

## 4. Build and test: Maven cache, unit tests, Testcontainers

**Key idea:** `./mvnw verify` runs both unit and integration tests; GitHub's Ubuntu runners have Docker for Testcontainers.

| Piece | What it does |
| --- | --- |
| **Surefire** | `*Test` in the `test` phase, fails early |
| **Failsafe** | `*IT` in `integration-test`, fails the build in `verify` |
| Testcontainers + Flyway | A broken migration turns CI red ([how to write them](/en/posts/test-spring-boot-slice-va-testcontainers)) |
| `cache: maven` | Stores `~/.m2/repository` keyed by `pom.xml` hash; `-B -ntp` keeps logs clean |

:::pitfall[A Maven cache with stale SNAPSHOTs that grows forever]{level=mid}
The cache key only changes when a POM changes, so another team's new `-SNAPSHOT` never reaches CI. Mitigate: avoid SNAPSHOTs, `-U` when needed, only `main` writes the cache (`cache-read-only` on PRs).
:::

:::til[Workflows on pull_request from forks get no secrets]{level=junior}
`GITHUB_TOKEN` is read-only. Don't "fix" it with `pull_request_target`: it runs with the repo's secrets.
:::

::::deep[Maven cache and fork PRs]
- Testcontainers works with no setup; Flyway runs migrations against the container on every test run. Slow tests stay separate in Failsafe. `-ntp` hides download progress; the cache avoids downloading dependencies every time.
- Maven only checks SNAPSHOTs per `updatePolicy`, so CI can be green while a laptop is red. The cache also grows over time.
- Test jobs must not depend on secrets; Testcontainers fits well because everything runs on the runner.
- `pull_request_target` is dangerous when you check out and build the PR's code: foreign code runs alongside the secrets.
::::

## 5. Static analysis and quality gates

**Key idea:** no pass, no merge; wire the gate into **required status checks** in branch protection.

| Check | Common tools | Runs where |
| --- | --- | --- |
| Formatting, bug patterns, coverage | Spotless, Checkstyle, SpotBugs, Error Prone, JaCoCo | `verify` |
| Overall quality | SonarQube/SonarCloud quality gate on new code | separate job |
| Dependency vulnerabilities | OWASP Dependency-Check, Dependabot, Renovate | daily schedule + PRs |
| Image vulnerabilities | Trivy, Grype | before pushing the image |

:::tradeoff[Should a quality gate block or only warn]{level=mid}
| | Block (red build) | Warn |
| --- | --- | --- |
| Gain | Quality doesn't drift | Doesn't slow anyone down |
| Cost | Strict rules make teams disable the gate | Quickly ignored |

The balance: block on **new code** and on `CRITICAL`/`HIGH` **that have a fix** (`ignore-unfixed`).
:::

::::deep[What a quality gate covers]
Green tests, no new static analysis findings, enough coverage on new code, no serious vulnerabilities. Block on new code so nobody has to fix the whole legacy codebase; wire it into required status checks so nobody can skip it. Overly strict rules also get teams blocked by CVEs with no fix yet; whatever isn't blocked gets scheduled.
::::

## 6. Images: tags, versions and promotion across environments

**Key idea:** an immutable `sha-<commit>` tag, a SemVer `1.4.0` for releases, deploys always by **digest**; promotion only adds a label, no rebuild.

- SemVer tags match the Git tag `v1.4.0`; never deploy `latest` ([Docker post](/en/posts/docker-cho-spring-boot)), enable tag immutability in the registry.
- Config lives outside the image: same image, different config.

:::pitfall[Rebuilding the image for each environment]{level=mid}
`build-dev`, `build-staging`, `build-prod` produce three different images: production runs something never tested. Fix: build once, deploy by digest.
:::

::::deep[Why rebuilding gives a different image]
- Each job runs `./mvnw package` and `docker build` again; they differ because of SNAPSHOTs, version ranges, a drifting base image tag.
- Per-environment config: environment variables, Secrets, ConfigMaps. Environments differ only in config.
- Tag immutability: enable it if the registry has it.
- Rebuilding also leaves rollback with nothing to hold on to.
::::

## 7. Secrets in CI

**Key idea:** environment secrets, minimal permissions; for the cloud use **OIDC** instead of long-lived keys.

| How | What it does |
| --- | --- |
| **Environment secrets** | Readable only by jobs with `environment: production`, after approval |
| **OIDC** | `permissions: id-token: write`; the cloud trusts tokens for the right repo, environment |
| Logs | Base64 or substring values aren't masked: don't `echo` |
| Passing to commands | `FLYWAY_*` environment variables, not arguments; kubeconfig `chmod 600` |

:::pitfall[Using third-party actions by a tag that can move]{level=senior}
Tags can move: in March 2025, the tags of `tj-actions/changed-files` were moved to a malicious commit that printed secrets into the logs of a great many repos. Pin to a **full commit SHA** and let Dependabot update it.
:::

::::deep[OIDC, command-line arguments and pinning]
- OIDC: GitHub issues a short-lived token, the cloud (AWS, GCP, Azure) exchanges it for temporary credentials; no more access keys living for years in settings.
- GitHub masks secrets in logs, but not transformed values. Command-line arguments are visible in the process list.
- `production` secrets are readable only after a reviewer approves; tokens must have claims matching the repo and environment.
- `uses: some-org/some-action@v3` points at a tag the owner (or whoever takes over the account) can move. More defences: restrict `permissions`, allow only approved actions. The workflow in this post uses tags for readability; a real repo should pin SHAs.
::::

## 8. Database migrations in the pipeline (Flyway)

**Key idea:** checked in CI, run as a separate step **before** the rollout with a DDL account, always backward compatible.

- Old code runs on the new schema (rolling update, rollback): renaming or dropping a column takes several releases (exercise 2).
- A separate step rather than at app startup ([12-factor](/en/posts/twelve-factor-app)); the app account only reads and writes data.
- Big tables: `CREATE INDEX CONCURRENTLY` (PostgreSQL), [online DDL](/en/posts/json-ddl-online-kieu-du-lieu-va-view) (MySQL).

:::pitfall[Editing a migration that already ran elsewhere]{level=mid}
Edit `V7__add_status.sql` after it ran on staging and Flyway (checksums in `flyway_schema_history`) reports `Migration checksum mismatch` and stops. To change it, write `V8__...`.
:::

::::deep[Where Flyway runs]
- Testcontainers runs Flyway against a real database in CI.
- Old and new pods run on the new schema together during a rolling update; on rollback, old code runs on the new schema.
- Database only reachable from the internal network: a self-hosted runner in the VPC, or Flyway as a Kubernetes Job. Only the migration account has DDL rights.
- Editing a migration that ran is even worse: new environments end up with a different schema from old ones. Rule: a merged migration is immutable.
- An index on a big table is a long migration.
::::

## 9. Branching and releases

**Key idea:** this pipeline suits trunk-based development: small PRs living hours to a day, a merge goes to staging, releases are tags.

- Trunk-based needs **feature flags**: deploying isn't releasing a feature.
- Branch protection on `main`: PRs required, required status check `build-test`, at least one review.
- Hotfix: fix on `main`, tag `v1.4.1`.

::::deep[Git Flow and patching old versions]
- Git Flow needs extra pipelines for `develop` and `release/*`, and feedback is slower. The models are compared in the [branching post](/en/posts/git-branching-merge-rebase).
- Feature flags let unfinished code merge, switched off by a flag.
- If an old version must be patched, cut a release branch from its tag.
::::

## 10. Deploy and rollback

**Key idea:** deploy means changing the digest and waiting for the rollout; rollback reruns the old digest, and the database doesn't roll back with it.

| Situation | What to do |
| --- | --- |
| Rollout or smoke test fails | Automatic `rollout undo` |
| Go back to an old version | Rerun `deploy.yml` with the old digest; with GitOps (Argo CD, Flux), `git revert` |
| Logic bug in production | Turn off the feature flag, faster than rolling back |
| Broken migration | Forward fix; Flyway Community has no undo |

The workflow just calls `kubectl set image` and `rollout status`; rolling and canary are in [deployment strategies](/en/posts/chien-luoc-deploy-rolling-blue-green-canary).

::::deep[Rollback and deployment strategies]
- Manual rollback: rerun `deploy.yml` with the old digest; with GitOps, revert the config commit.
- The schema must work with both code versions because the database doesn't roll back.
- Rolling, blue-green, canary and readiness probes belong to the deployment strategies post.
::::

## 11. A faster pipeline

**Key idea:** PR feedback in ~10 minutes; measure each step, cut the biggest part.

| How | Concretely |
| --- | --- |
| Caching | `~/.m2` via `setup-java`, image layers via `type=gha` |
| Fail fast | Unit tests before Testcontainers; `concurrency` cancels stale runs |
| Parallelism | Static analysis as a separate job; Surefire `forkCount` |
| Testcontainers | One container for the whole suite, keep the context cached, avoid `@DirtiesContext` |
| Drop waste | Don't run tests twice (Maven, then the Dockerfile); `paths` filters |
| Timeouts | `timeout-minutes` on every job |

::::deep[More speed-up details]
- Testcontainers: keep the Spring context cached across test classes.
- `paths` filters for docs-only changes.
- `timeout-minutes` so a hung job doesn't hold a runner for hours.
::::

## Exercises

### Exercise 1: Speed up a 25-minute pipeline

**Task.** A PR pipeline takes 25 minutes:

- 4 minutes downloading dependencies;
- 3 minutes compile and unit tests;
- 12 minutes integration tests (40 classes, each starting its own PostgreSQL and Kafka);
- 6 minutes `docker build` (the Dockerfile runs `mvn package` with tests).

Propose changes and estimate the new time.

::::deep[Solution to Exercise 1: the changes and the estimate]
The numbers below are order-of-magnitude estimates; measure again after each change.

1. **Maven cache** (`setup-java` `cache: maven`): 4 minutes of downloads become a few dozen seconds of cache restore when the POM is unchanged.
2. **Shared Testcontainers**: 40 starts of PostgreSQL + Kafka become one for the whole suite (an abstract base class holding `static` containers, or `@ServiceConnection` with shared beans), and the Spring context is not recreated. Most of the 12 minutes is container and context startup, so this could drop to 3–4 minutes.
3. **No image build on PRs**: the image is only needed after merging to `main`. PRs save the full 6 minutes. On `main`, the Dockerfile only copies the tested jar instead of rerunning `mvn package`, plus `type=gha` layer cache: about 1 minute.
4. **Parallelism**: static analysis runs as a separate job alongside tests.
5. **Cancel stale runs**: `concurrency` with `cancel-in-progress` when pushing repeatedly to a PR.

Estimated PR result: ~0.5 + 3 + 3.5 ≈ 7 minutes. Verify by comparing per-step times before and after in the Actions tab, tracking median and p90 over a few dozen runs, not a single one.
::::

### Exercise 2: Rename a column with zero downtime through the pipeline

**Task.** Table `orders` has a column `customer_name` that should become `full_name`. The service runs 3 pods, uses rolling updates, and must be able to roll back one version. Write the sequence of migrations and releases.

::::deep[Solution to Exercise 2: expand, migrate, contract over three releases]
With `ALTER TABLE orders RENAME COLUMN` in one release, old pods still running (and the old version after a rollback) fail immediately because `customer_name` is gone. Split it into three releases:

**Release 1 (expand).**

```sql
-- V12__add_full_name.sql
ALTER TABLE orders ADD COLUMN full_name varchar(200);
```

Code writes both columns and reads `COALESCE(full_name, customer_name)`. Rolling back to the old version is still safe: it doesn't know about `full_name`, and the new column allows NULL.

**Release 2 (migrate).**

```sql
-- V13__backfill_full_name.sql  (big table: run in batches outside the migration)
UPDATE orders SET full_name = customer_name WHERE full_name IS NULL;
```

Code reads only `full_name` but still writes both columns so release 1 (the rollback target) reads correctly. For a big table, backfill in batches as in [deleting old data safely](/en/posts/xoa-du-lieu-cu-an-toan) to avoid long locks.

**Release 3 (contract)**, once you're sure you won't roll back to release 1:

```sql
-- V14__drop_customer_name.sql
ALTER TABLE orders ALTER COLUMN full_name SET NOT NULL;
ALTER TABLE orders DROP COLUMN customer_name;
```

Code stops writing `customer_name` from release 3; that's safe because the rollback target is now release 2, which already reads only `full_name`. Each migration goes through the pipeline like any other change: run on Testcontainers in CI, then the Flyway step before the rollout on staging and production.

Not run: my machine has no PostgreSQL and Docker isn't running, so the SQL was only checked by re-reading the syntax.
::::

## Remember

- [ ] How CI, delivery and deployment differ; when you need an approval button.
- [ ] The pipeline: PR, `main`, tag; the image is built once, deployed by digest.
- [ ] Secrets: environment secrets, OIDC, minimal `permissions`, actions pinned to a SHA.
- [ ] Migrations before rollout, expand → contract; rollback doesn't undo the database.
- [ ] Quality gates block on new code, wired into required status checks.
- [ ] Measure before optimizing; five ways to make the pipeline faster.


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

---

Self-compiled notes from official documentation and hands-on practice.
