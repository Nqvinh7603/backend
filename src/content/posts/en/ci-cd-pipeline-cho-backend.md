---
title: "CI/CD for a Spring Boot backend: a GitHub Actions pipeline from commit to production"
description: "How CI, continuous delivery and continuous deployment differ; a GitHub Actions workflow for a Spring Boot 4 service on Java 25 (build, Testcontainers, static analysis, image build and scan, deploy); build once and promote, secrets and OIDC, pinning actions to a SHA, Flyway in the pipeline, rollback; Dependabot, Renovate and AI review as extra gates while a human still approves."
date: 2026-11-18
area: devops-tooling
level: mid
kind: practice
series: backend-advanced
tags: [ci-cd, github-actions, testcontainers, flyway, docker, devops]
---

:::summary
```mermaid
flowchart LR
  PR["PR: developer or bot"] --> G["Machine gates: tests, scans, AI review"]
  G --> H{"Human approval"}
  H --> IMG["Image sha-commit, built once"]
  IMG --> ENV["Staging then production, same digest"]
```

- **Build once, promote many times**: staging and production run the exact digest built from `main`; a release only adds a label.
- Cheap, failure-prone steps first: compile, unit tests, Testcontainers, static analysis, image, scan, deploy.
- Secrets: OIDC over long-lived keys, minimal `permissions`, pin third-party actions to a commit SHA.
- Migrations run before the rollout, backward compatible (expand → contract); rolling back code doesn't roll back the database.
- Dependabot, Renovate and AI review are extra gates: they open PRs and write comments; approving and merging stay with a human.

**Read on if:** you're about to build a GitHub Actions workflow for a Spring Boot service, or about to turn on dependency bots and AI review.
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

## 1. The real problem

On tag `v1.4.0` the production job rebuilt the image and picked up a new SNAPSHOT: 30% of requests returned 500, though staging was green. Rolling back to the old digest took 20 minutes and still failed, because a migration had just renamed a column.

## 2. Why pipelines break

**Key idea:** a pipeline breaks when what reaches production differs from what was checked, or when an automated step has nobody responsible for it.

The pipeline is the only road from commit to production; each station answers one question. Bots and AI add stations; they don't replace the human at the last one.

```mermaid
flowchart LR
  BOT["Dependabot, Renovate"] --> PR["Pull request"]
  DEV["Developer"] --> PR
  PR --> CI["build-test, dependency scan"]
  CI --> AI["AI review: comments only"]
  AI --> H{"Human approval"}
  H --> IMG["main: image sha-commit, scan, push"]
  IMG --> STG["staging"]
  STG --> TAG["tag v1.4.0: label the digest"]
  TAG --> PROD{"Production approval"}
```

GitLab CI, Jenkins, and Go or Node.js services break in exactly the same places.

| Where it breaks | Symptom | Root cause |
| --- | --- | --- |
| Rebuilding per environment | staging green, production broken | production runs an image never tested |
| Drifting actions, dependencies | secrets leak into logs | pinned by tag, updates nobody reads |
| Incompatible migration | still broken after rollback | the database doesn't roll back with the code |
| PRs wait 25 minutes | developers batch big PRs to wait less | no cache, duplicated tests, image built on PRs |

## 3. Mental model

**Key idea:** an artifact moves like goods through inspection stations. Reject defects as early and cheaply as possible; what passes gets stamped and shipped, nobody builds a fresh one at the shop.

"Build once" is factor V of [12-factor](/en/posts/twelve-factor-app): the image from `main` carries `sha-<commit>`, a release only adds a `1.4.0` label to the same digest. Every gate needs an owner: who fixes it when it's red, who may bypass it.

| Option | Use when | Don't use when |
| --- | --- | --- |
| Continuous delivery (approval button) | you need to pick the moment; banking, payments | the approval has become a formality |
| Continuous deployment | tests, monitoring, automatic rollback you trust; feature flags in place | you can't yet measure failure rate and time to restore |
| Blocking gate (required status check) | tests, new findings on new code, serious CVEs with a fix | taste rules, CVEs with no fix yet |
| AI review | a first pass: obvious bugs, missing tests, leaked secrets | replacing a human approval |
| Bot auto-merge | patch releases, test-only dependencies, all checks passed | major versions, Spring Boot, the JDK, base images |

::::deep[CI, delivery, deployment: the full table, trade-off, DORA and feature flags]
CI asks "does this code break anything", delivery asks "is it ready to release", deployment removes the click altogether.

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

- Measure the pipeline with the four DORA metrics: deployment frequency, lead time, change failure rate, time to restore.
- Lead time runs from commit to production. CI also means frequent merges to trunk.
- Common in practice: automatic to staging, production behind an approval, then fewer approvals as DORA metrics improve.
- Delivery lets a person pick the moment to avoid peak hours; fits regulated domains.
- Deployment needs tests and monitoring strong enough to let the machine decide; feature flags separate "deploy" from "turn the feature on".
::::

## 4. In GitHub Actions and Spring Boot

**Key idea:** one workflow with three paths (PR, `main`, tag), minimal permissions, actions pinned to a SHA; with Spring Boot 4 on Java 25, `./mvnw verify` runs both unit tests and Testcontainers.

```yaml
# .github/workflows/ci-cd.yml, trimmed
on:
  pull_request:
  push: { branches: [main], tags: ['v*.*.*'] }
permissions:
  contents: read                # jobs that need more ask for it
concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}
jobs:
  build-test:
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    steps:
      # pinned to a SHA, version kept in a comment so bots can update it
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
      - uses: actions/setup-java@v6
        with: { distribution: temurin, java-version: '25', cache: maven }
      - run: ./mvnw -B -ntp verify   # Surefire, Failsafe, Checkstyle, SpotBugs, JaCoCo
  # image (main only): build, Trivy scan, push sha-<commit>
  # promote (tag): label the existing digest 1.4.0, no rebuild
  # deploy-*: reusable workflow, environment staging or production
```

Other platforms: GitLab CI has `environment` and `id_tokens` for OIDC; Jenkins uses a declarative pipeline; Go or Node.js only swap `./mvnw verify` for `go test ./...` or `npm ci && npm test`.

::::deep[ci-cd.yml, deploy.yml and Dockerfile.ci]
`ci-cd.yml` handles build, image and promotion; `deploy.yml` is a reusable workflow for both environments. Passes `actionlint`, not run for real.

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
          java-version: '25'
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
        # this action's tags were moved in March 2026: pin a SHA
        uses: aquasecurity/trivy-action@ed142fd0673e97e23eac54620cfb913e5ce36c25 # v0.36.0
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
FROM eclipse-temurin:25-jre AS extract
WORKDIR /x
COPY target/*.jar app.jar
RUN java -Djarmode=tools -jar app.jar extract --layers --destination out

FROM eclipse-temurin:25-jre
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

Assumptions: the POM binds Checkstyle, SpotBugs and JaCoCo (with a coverage threshold) to the `verify` phase. The Kubernetes Deployment is `orders-service` with a container named `app`. GitHub environments `staging` and `production` exist; `production` has a required reviewer and only allows `v*` tags.

I checked `extract --layers` with the jar renamed to `app.jar` (the `application` layer contains exactly `app.jar`); the Spring Boot 4.2 docs still use the same command and the four layers `dependencies`, `spring-boot-loader`, `snapshot-dependencies`, `application`.

Action versions are the latest GitHub releases as of 27 Nov 2026 (`actions/checkout` v7.0.1, `actions/setup-java` v6.3.0, `docker/build-push-action` v7.4.0, Flyway 13.13). The workflow uses tags for readability; only Trivy is pinned to a SHA because of the March 2026 incident.
::::

::::deep[Worth noticing, and how the workflow was checked]
| Worth noticing | Why |
| --- | --- |
| `permissions: contents: read` | Only the image-pushing job adds `packages: write` |
| `concurrency` | PRs: cancel the old run; deploys: queue, never cancelled midway |
| Scan **before** push | A badly vulnerable image never gets a `sha-<commit>` tag to promote |
| `promote` | No rebuild: looks up the digest by the tag's commit |
| Rollback | Only runs if the rollout ran |

- `actionlint` runs with shellcheck. Not run for real, since that needs a repo, a registry and a cluster.
- `permissions: contents: read` is set for the whole workflow.
- A new push to a PR cancels the old run; deploys to the same environment queue up.
- `promote` doesn't retest; a tag on a commit that never passed the `main` pipeline fails, which is exactly what we want.
::::

::::deep[Build and test: Maven cache, unit tests, Testcontainers]
`./mvnw verify` runs both unit and integration tests; GitHub's Ubuntu runners have Docker for Testcontainers.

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

- Testcontainers works with no setup; Flyway runs migrations against the container on every test run. Slow tests stay separate in Failsafe. `-ntp` hides download progress; the cache avoids downloading dependencies every time.
- Maven only checks SNAPSHOTs per `updatePolicy`, so CI can be green while a laptop is red. The cache also grows over time.
- Test jobs must not depend on secrets; Testcontainers fits well because everything runs on the runner.
- `pull_request_target` is dangerous when you check out and build the PR's code: foreign code runs alongside the secrets.
::::

::::deep[Static analysis and quality gates]
No pass, no merge; wire the gate into **required status checks** in branch protection.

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

A quality gate covers: green tests, no new static analysis findings, enough coverage on new code, no serious vulnerabilities. Block on new code so nobody has to fix the whole legacy codebase; wire it into required status checks so nobody can skip it. Overly strict rules also get teams blocked by CVEs with no fix yet; whatever isn't blocked gets scheduled.
::::

::::deep[Dependency bots and AI review: configuration and who owns them]
Bots open PRs, AI writes comments, a human approves. Both go through exactly the same required status checks as a human's PR.

`.github/dependabot.yml` updates actions, Maven and base images; `cooldown` waits a few days after a new version ships before opening a PR, so a yanked or poisoned release has time to surface:

```yaml
version: 2
updates:
  - package-ecosystem: github-actions
    directory: /
    schedule: { interval: weekly }
    cooldown: { default-days: 7 }
    groups:
      actions: { patterns: ['*'] }
  - package-ecosystem: maven
    directory: /
    schedule: { interval: weekly }
    cooldown: { default-days: 7, semver-major-days: 30 }
    groups:
      spring-boot: { patterns: ['org.springframework.boot:*'] }
  - package-ecosystem: docker
    directory: /
    schedule: { interval: weekly }
```

| | Dependabot | Renovate |
| --- | --- | --- |
| Availability | built into GitHub, one config file | app or self-hosted, also runs on GitLab, Bitbucket |
| SHA-pinned actions | updates both the SHA and the version comment | preset `helpers:pinGitHubActionDigests` |
| Let new releases "cool" | `cooldown` | `minimumReleaseAge` |
| Auto-merge | via a separate workflow calling `gh pr merge --auto` | `automerge` rules |

AI review (for example Copilot code review) is turned on with a ruleset so every PR gets reviewed. Per GitHub's docs, Copilot's reviews **don't count** toward required approvals by default. There is an option to let Copilot approve; don't enable it for `main`.

Copilot skips some files, including dependency management files such as `package.json`, so a version-bump PR still needs a human reading the changelog. GitHub also states plainly that Copilot isn't guaranteed to find every problem.

If you run a model review in your own workflow, treat PR content as untrusted data: the PR description or code comments can carry injected instructions (prompt injection). That job needs only `contents: read` and `pull-requests: write`, no deploy secrets, and must not run under `pull_request_target` on fork code.

Rules that keep a human in charge:

- Branch protection requires at least one human approval; CODEOWNERS for auth, migrations, workflows.
- Bots only auto-merge patch releases that passed every check.
- Spring Boot, the JDK and base images always get a human reviewer.
::::

::::deep[Images: tags, versions and promotion across environments]
An immutable `sha-<commit>` tag, a SemVer `1.4.0` for releases, deploys always by **digest**; promotion only adds a label, no rebuild.

- SemVer tags match the Git tag `v1.4.0`; never deploy `latest` ([Docker post](/en/posts/docker-cho-spring-boot)), enable tag immutability in the registry.
- Config lives outside the image: same image, different config.

:::pitfall[Rebuilding the image for each environment]{level=mid}
`build-dev`, `build-staging`, `build-prod` produce three different images: production runs something never tested. Fix: build once, deploy by digest.
:::

- Each job runs `./mvnw package` and `docker build` again; they differ because of SNAPSHOTs, version ranges, a drifting base image tag.
- Per-environment config: environment variables, Secrets, ConfigMaps. Environments differ only in config.
- Tag immutability: enable it if the registry has it.
- Rebuilding also leaves rollback with nothing to hold on to.
::::

::::deep[Secrets in CI: OIDC, command-line arguments and pinning]
Environment secrets, minimal permissions; for the cloud use **OIDC** instead of long-lived keys.

| How | What it does |
| --- | --- |
| **Environment secrets** | Readable only by jobs with `environment: production`, after approval |
| **OIDC** | `permissions: id-token: write`; the cloud trusts tokens for the right repo, environment |
| Logs | Base64 or substring values aren't masked: don't `echo` |
| Passing to commands | `FLYWAY_*` environment variables, not arguments; kubeconfig `chmod 600` |

:::pitfall[Using third-party actions by a tag that can move]{level=senior}
Tags can move: in March 2025, the tags of `tj-actions/changed-files` were moved to a malicious commit that printed secrets into the logs of a great many repos. In March 2026, an attacker with leaked credentials moved 76 of 77 tags of `aquasecurity/trivy-action` to secret-stealing code for about 12 hours. Pin to a **full commit SHA** and let Dependabot update it.
:::

- OIDC: GitHub issues a short-lived token, the cloud (AWS, GCP, Azure) exchanges it for temporary credentials; no more access keys living for years in settings.
- GitHub masks secrets in logs, but not transformed values. Command-line arguments are visible in the process list.
- `production` secrets are readable only after a reviewer approves; tokens must have claims matching the repo and environment.
- `uses: some-org/some-action@v3` points at a tag the owner (or whoever takes over the account) can move. More defences: restrict `permissions`, allow only approved actions. The workflow in this post uses tags for readability; a real repo should pin SHAs.
- If a repo ran a hijacked action during the attack window, treat every secret the runner could read as leaked and rotate them all.
::::

::::deep[Database migrations in the pipeline (Flyway)]
Checked in CI, run as a separate step **before** the rollout with a DDL account, always backward compatible.

- Old code runs on the new schema (rolling update, rollback): renaming or dropping a column takes several releases (exercise 3).
- A separate step rather than at app startup ([12-factor](/en/posts/twelve-factor-app)); the app account only reads and writes data.
- Big tables: `CREATE INDEX CONCURRENTLY` (PostgreSQL), [online DDL](/en/posts/json-ddl-online-kieu-du-lieu-va-view) (MySQL).

:::pitfall[Editing a migration that already ran elsewhere]{level=mid}
Edit `V7__add_status.sql` after it ran on staging and Flyway (checksums in `flyway_schema_history`) reports `Migration checksum mismatch` and stops. To change it, write `V8__...`.
:::

- Testcontainers runs Flyway against a real database in CI.
- Old and new pods run on the new schema together during a rolling update; on rollback, old code runs on the new schema.
- Database only reachable from the internal network: a self-hosted runner in the VPC, or Flyway as a Kubernetes Job. Only the migration account has DDL rights.
- Editing a migration that ran is even worse: new environments end up with a different schema from old ones. Rule: a merged migration is immutable.
- An index on a big table is a long migration.
::::

::::deep[Branching and releases]
This pipeline suits trunk-based development: small PRs living hours to a day, a merge goes to staging, releases are tags.

- Trunk-based needs **feature flags**: deploying isn't releasing a feature.
- Branch protection on `main`: PRs required, required status check `build-test`, at least one review.
- Hotfix: fix on `main`, tag `v1.4.1`.
- Git Flow needs extra pipelines for `develop` and `release/*`, and feedback is slower. The models are compared in the [branching post](/en/posts/git-branching-merge-rebase).
- Feature flags let unfinished code merge, switched off by a flag.
- If an old version must be patched, cut a release branch from its tag.
::::

::::deep[Deploy and rollback]
Deploy means changing the digest and waiting for the rollout; rollback reruns the old digest, and the database doesn't roll back with it.

| Situation | What to do |
| --- | --- |
| Rollout or smoke test fails | Automatic `rollout undo` |
| Go back to an old version | Rerun `deploy.yml` with the old digest; with GitOps (Argo CD, Flux), `git revert` |
| Logic bug in production | Turn off the feature flag, faster than rolling back |
| Broken migration | Forward fix; Flyway Community has no undo |

The workflow just calls `kubectl set image` and `rollout status`; rolling and canary are in [deployment strategies](/en/posts/chien-luoc-deploy-rolling-blue-green-canary).

- Manual rollback: rerun `deploy.yml` with the old digest; with GitOps, revert the config commit.
- The schema must work with both code versions because the database doesn't roll back.
- Rolling, blue-green, canary and readiness probes belong to the deployment strategies post.
::::

::::deep[A faster pipeline]
PR feedback in ~10 minutes; measure each step, cut the biggest part.

| How | Concretely |
| --- | --- |
| Caching | `~/.m2` via `setup-java`, image layers via `type=gha` |
| Fail fast | Unit tests before Testcontainers; `concurrency` cancels stale runs |
| Parallelism | Static analysis as a separate job; Surefire `forkCount` |
| Testcontainers | One container for the whole suite, keep the context cached, avoid `@DirtiesContext` |
| Drop waste | Don't run tests twice (Maven, then the Dockerfile); `paths` filters |
| Timeouts | `timeout-minutes` on every job |

- Testcontainers: keep the Spring context cached across test classes.
- `paths` filters for docs-only changes.
- `timeout-minutes` so a hung job doesn't hold a runner for hours.
::::

## 5. Working with AI

**Key idea:** AI-written YAML looks right and passes `actionlint`; you check the permissions, where actions come from, whether the image gets rebuilt, and whether migrations stay backward compatible.

**Hand to AI:** drafting the workflow and `dependabot.yml`, reading a red job's log, summarizing the changelog in a bot's PR. A first-pass review on every PR: obvious bugs, missing tests, secrets slipped into code.

**Check yourself in AI-written code:**

- [ ] Workflow-level `permissions:` is `contents: read`; any job asking for more has a reason.
- [ ] Every third-party `uses:` is pinned to a 40-character SHA: `grep -nE 'uses: [^.][^@]*@[^[:space:]]{1,39}([[:space:]]|$)' .github/workflows/*.yml` lists only actions you deliberately accept.
- [ ] No `pull_request_target` combined with checking out the PR's code.
- [ ] Deploy jobs never call `docker build` or `mvnw package`; they only take a digest.
- [ ] Secrets go through `env:`, never in command arguments or an `echo`.
- [ ] New migrations only add (expand); no `RENAME` or `DROP` of a column the previous release still uses.
- [ ] Branch protection still requires a human approval; AI review and bots don't count as reviewers.

**Sample prompt:**

```text
Here are .github/workflows/ci-cd.yml and deploy.yml for a Spring Boot 4, Java 25 service.
1. List each job's permissions and the secrets it can read.
2. Point out every action not pinned to a commit SHA, with the SHA of its current version.
3. Does any job rebuild the image or jar after it was tested?
4. Is there any path for code from a fork PR to run alongside secrets?
Report only; don't edit files until I agree with the list above.
```

## 6. Exercises for the AI era

**Key idea:** practise judgement, not typing: review an AI-written workflow, choose among AI proposals, review a migration.

### Exercise 1: Review a "faster" workflow written by AI

AI rewrote the production job with the note: "faster, no waiting for the promote job, still safe thanks to the cache". Find the bugs and say how to fix them.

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

::::deep[Solution to Exercise 1]
- **Rebuilding in production**: this image isn't the digest tested on staging; the cache only makes the build fast, not identical. Fix: keep the `promote` job that looks up the digest by `sha-<commit>` and deploy by digest.
- **Deploying `latest`**: the tag drifts, rollback has nowhere to go, and new and old pods may pull two different images.
- **Scanning after the push**: Trivy runs once the image is already in the registry; and the scan step has no `image-ref` or `exit-code: '1'`, so it blocks nothing.
- **Action by tag**: `trivy-action@0.35.0` is exactly the kind of tag that was moved in March 2026. Pin a SHA.
- This job reads production secrets without its own `permissions`; it inherits the workflow-level ones. Set minimal permissions explicitly.

Test that proves it: compare the digest running in production (`kubectl get deploy orders-service -o jsonpath='{..image}'`) with the digest deployed to staging from the same commit; if they differ, that's the bug.
::::

### Exercise 2: Choose among three AI speed-up proposals

A PR pipeline takes 25 minutes:

- 4 minutes downloading dependencies;
- 3 minutes compile and unit tests;
- 12 minutes integration tests (40 classes, each starting its own PostgreSQL and Kafka);
- 6 minutes `docker build` (the Dockerfile runs `mvn package` with tests).

AI offers three proposals:

- **A.** Drop integration tests from PRs and run them only after merging to `main`.
- **B.** Cache Maven, share Testcontainers across the suite, don't build the image on PRs.
- **C.** Switch to a 16-core runner and keep everything else.

Choose, reject with reasons, and estimate the new time.

::::deep[Solution to Exercise 2: the changes and the estimate]
Choose **B**. Reject A: SQL bugs and broken migrations only show up after the merge, and a red `main` blocks the whole team. Reject C: most of the time is waiting on downloads and container startup, not CPU; it costs money without fixing the root cause.

The numbers below are order-of-magnitude estimates; measure again after each change.

1. **Maven cache** (`setup-java` `cache: maven`): 4 minutes of downloads become a few dozen seconds of cache restore when the POM is unchanged.
2. **Shared Testcontainers**: 40 starts of PostgreSQL + Kafka become one for the whole suite (an abstract base class holding `static` containers, or `@ServiceConnection` with shared beans), and the Spring context is not recreated. Most of the 12 minutes is container and context startup, so this could drop to 3–4 minutes.
3. **No image build on PRs**: the image is only needed after merging to `main`. PRs save the full 6 minutes. On `main`, the Dockerfile only copies the tested jar instead of rerunning `mvn package`, plus `type=gha` layer cache: about 1 minute.
4. **Parallelism**: static analysis runs as a separate job alongside tests.
5. **Cancel stale runs**: `concurrency` with `cancel-in-progress` when pushing repeatedly to a PR.

Estimated PR result: ~0.5 + 3 + 3.5 ≈ 7 minutes. Verify by comparing per-step times before and after in the Actions tab, tracking median and p90 over a few dozen runs, not a single one.
::::

### Exercise 3: Review an AI-written column rename migration

Table `orders` has a column `customer_name` that should become `full_name`. The service runs 3 pods, uses rolling updates, and must be able to roll back one version. AI wrote a single `V12__rename_customer_name.sql` with `ALTER TABLE orders RENAME COLUMN customer_name TO full_name;` and the note "zero downtime because the statement is instant". Find the bug, then write the sequence of migrations and releases.

::::deep[Solution to Exercise 3: expand, migrate, contract over three releases]
The statement really is instant, but with `ALTER TABLE orders RENAME COLUMN` in one release, old pods still running (and the old version after a rollback) fail immediately because `customer_name` is gone. Split it into three releases:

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

::::deep[References]
- Action releases (checked 27 Nov 2026): [actions/checkout](https://github.com/actions/checkout/releases), [actions/setup-java](https://github.com/actions/setup-java/releases), [docker/build-push-action](https://github.com/docker/build-push-action/releases), [aquasecurity/trivy-action](https://github.com/aquasecurity/trivy-action/releases).
- Spring Boot 4.2, Dockerfiles and `extract --layers`: [docs.spring.io](https://docs.spring.io/spring-boot/reference/packaging/container-images/dockerfiles.html).
- The March 2026 `trivy-action` incident: [GHSA-69fq-xp46-6x23](https://github.com/aquasecurity/trivy/security/advisories/GHSA-69fq-xp46-6x23), [Aqua Security](https://www.aquasec.com/blog/trivy-supply-chain-attack-what-you-need-to-know/).
- Copilot code review and required approvals: [docs.github.com](https://docs.github.com/en/copilot/concepts/agents/code-review).
- Dependabot `cooldown` and `groups`: [docs.github.com](https://docs.github.com/en/code-security/dependabot/working-with-dependabot/dependabot-options-reference); updating the version comment next to a SHA: [dependabot-core](https://github.com/dependabot/dependabot-core/blob/main/github_actions/lib/dependabot/github_actions/file_updater.rb).
- Renovate: [`minimumReleaseAge`](https://docs.renovatebot.com/configuration-options/#minimumreleaseage), [`helpers:pinGitHubActionDigests`](https://docs.renovatebot.com/presets-helpers/#helperspingithubactiondigests).
::::

## Remember

- [ ] How CI, delivery and deployment differ; when you need an approval button.
- [ ] The pipeline: PR, `main`, tag; the image is built once, deployed by digest.
- [ ] Secrets: environment secrets, OIDC, minimal `permissions`, actions pinned to a SHA.
- [ ] Migrations before rollout, expand → contract; rollback doesn't undo the database.
- [ ] Quality gates block on new code, wired into required status checks.
- [ ] Measure before optimizing; five ways to make the pipeline faster.
- [ ] Configure Dependabot or Renovate with a cooldown, grouped PRs, and auto-merge only for patch releases.
- [ ] Review AI-written workflows with the checklist in section 5; AI review is an extra gate, a human still approves.


Further reading for the AI era: [An AI-agent-friendly codebase](/en/posts/codebase-than-thien-voi-ai-agent), fast pipelines and machine-checked conventions so coding agents fix things correctly.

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
