---
title: "CI/CD for a Spring Boot backend: a GitHub Actions pipeline from commit to production"
description: "Staging is green, production returns 500s, and the rollback doesn't help. Trace that incident to build a GitHub Actions pipeline for a Spring Boot service: build the image once, write migrations you can back out of, keep secrets away from other people's actions, and know where a person still has to approve."
date: 2026-11-18
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [ci-cd, github-actions, testcontainers, flyway, docker, devops]
---

:::summary
Production has to run the exact image that passed the tests, so build it once from `main` and move the same digest through each environment. A rollback brings back the code but leaves the database where it is, which is why every migration must work with the previous version too. Bots and AI can open PRs and read them first; someone on the team still approves.
:::

::::sheet
### CI, continuous delivery and continuous deployment
CI builds and tests every commit. Continuous delivery keeps `main` ready to release after an approval, while continuous deployment releases automatically.

| | Automated up to | Fits |
| --- | --- | --- |
| CI | build + test each commit | every team |
| Delivery | staging, prod awaits approval | most backend teams |
| Deployment | production | web apps deploying daily |

### The order of steps in a pipeline
Steps that are fast and fail often go first. PRs only build and test, `main` also builds the image and deploys staging, and tag `v1.4.0` promotes that exact image.

```mermaid
flowchart TD
  PR["Pull request"] --> BT["Compile, unit, Testcontainers, static analysis"]
  M["Push main"] --> BT
  BT --> IMG["Build image, scan, push sha-commit"]
  IMG --> STG["Deploy staging"]
  TAG["Tag v1.4.0"] --> PRO["Tag existing digest as 1.4.0"]
  PRO --> PROD["Approve, deploy production"]
```

### Build the image once, promote the same digest
The image is built once from `main`, then staging and production run that **digest**. Environments differ only in configuration.

- The image is tagged `sha-<commit>`, and a release adds `1.4.0`
- Never deploy the `latest` tag
- Scan for vulnerabilities before pushing the image
- Rebuilding per environment puts an untested image in production

### Protecting CI secrets with OIDC
With **OIDC**, the job swaps a short-lived GitHub token for temporary cloud access, so the repo stores no long-lived key.

```yaml
permissions:
  contents: read
  id-token: write   # for OIDC
jobs:
  deploy:
    environment: production
```

### Flyway migrations and rollback
Flyway runs before the new pods start, so old and new pods share the new schema. Migrations must be **backward compatible**, and column renames follow **expand and contract**.

| Situation | What to do |
| --- | --- |
| Buggy code | Redeploy the previous digest |
| Wrong logic in a new feature | Turn off its feature flag first |
| Bad migration | Write a new migration that fixes it |
| Renaming a column | Split across several releases |

### Remember
- Rolling back code does not restore the old schema.
- Make the test job a required status check.
- DORA tracks deploy frequency, lead time, change failure rate and recovery time.
- A PR should get results in about 10 minutes.
- Bots open PRs, AI comments, and someone on the team approves.
### Interview points
- Why build once and promote? → So production runs the image that was tested.
- How do you handle CI secrets? → Use environment secrets, OIDC and minimal `permissions`.
- What if a deploy fails after a migration? → Redeploy the old digest and write a new migration.
### Common mistakes
- Calling third-party actions by tag, which can be moved to malicious code.
- Editing a migration that already ran, which causes a Flyway checksum mismatch.
- Using `pull_request_target` to build fork code in a job that has secrets.
::::

The team tags `v1.4.0`, the pipeline runs, and 30% of production requests return 500. Yesterday staging was green from start to finish, on the same commit. Everyone rolls back to the old version, which takes 20 minutes, and it still fails.

This incident has two separate causes. Fix both and you have most of a pipeline you can trust.

## Build the image once and deploy the same digest everywhere

The first cause is that the production job rebuilt the image from scratch. Same commit, but a SNAPSHOT dependency had been republished the evening before, and Maven pulled the new one. The image running in production had never been tested.

The fix is to build the image once, when the code lands on `main`, and to tag it by commit: `sha-<commit>`. Staging runs that image. To release, a promote job finds that same digest, adds the label `1.4.0`, and deploys by digest. The two environments differ only in configuration.

```mermaid
flowchart LR
  PR["PR: dev or bot"] --> G["Machine gates: tests, scans, AI review"]
  G --> H{"Human approval"}
  H --> IMG["Image sha-commit, built once"]
  IMG --> ENV["Staging then production, same digest"]
```

For the same reason, don't deploy the `latest` tag. Today it points at one version, tomorrow at another, and when you need to roll back you no longer know which image was the previous one.

## Rolling back code does not undo a migration

The second cause is in the database. `v1.4.0` came with a migration that renamed a column. The old code came back, looked for the old column name, and it was gone. Rolling back the code doesn't restore the old schema.

Flyway runs before the new pods start, while the old ones are still serving. So ask one thing of every migration: can the version running right now work with this new schema? Adding a column is fine. Renaming or dropping one has to be spread over several releases, with the new thing added first and the old one removed last. This is called expand and contract, and exercise 2 below walks through it. If a bad migration gets out, write a new one that fixes it. Don't edit a file that has already run, or Flyway will report a checksum mismatch.

## PR pipelines run only tests and static analysis

On a PR I only want to know whether the code is right, and to know soon. The fast steps that fail often go first: compile, unit tests, then Testcontainers and static analysis. The image, the vulnerability scan and the deploy wait for `main`.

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

Put `build-test` in the required status checks for `main`; a red job you can still merge past doesn't stop any bug. Block on things that are clearly right or wrong, such as tests, new issues in new code, or a severe CVE that already has a fix. Don't block on naming preferences, because people will look for ways around the rules that matter as well.

If a PR waits 25 minutes, people put more into each PR so they wait less often, and nobody reads a big PR carefully. Try to stay around 10 minutes.

::::deep[Bringing a PR down from 25 minutes]
First find out which step is slowest. Most of the time usually goes to the following places.

For dependency downloads, turn on `cache: maven`, and minutes become seconds. If every test class starts its own PostgreSQL, share one container across the suite (`static` in a base class, same Spring context) and 40 startups become one. Move static analysis to its own job so it runs in parallel. Set `concurrency` with `cancel-in-progress` so a new push cancels the previous run. On `main`, let the Dockerfile copy the jar that was already tested instead of running `mvn package` again.

Don't take integration tests off the PR to gain speed. SQL bugs then show up only after the merge, and a red `main` leaves the whole team waiting.
::::

## Pin GitHub Actions to a commit SHA to protect secrets

Every `uses:` line is someone else's code running in your job, able to read whatever the job can read. And whoever controls the action can move a tag such as `@v4` to another commit. In March 2025 most tags of `tj-actions/changed-files` were pointed at a commit that printed secrets to the log, and every repo that referred to it by tag was exposed.

Pin outside actions to the full 40-character commit SHA, and keep the version in a comment so a bot can still update it. Start the workflow with `permissions: contents: read` and let a job ask for more when it needs it. Log in to the cloud with OIDC: GitHub issues a token that lives a few minutes and is swapped for temporary rights, so there is no long-lived access key to leak. Stay away from `pull_request_target` combined with checking out the PR's code, because a stranger's code then runs in a job that can read your secrets.

## Dependabot and AI review don't replace a human approver

Dependabot or Renovate opens PRs that bump versions, and AI reads each PR first to point out obvious bugs, missing tests and leaked secrets. Both are worth turning on. Small patch releases that pass every check can merge themselves. A major version, Spring Boot, the JDK or a base image needs someone to read the changelog, and a comment from the AI doesn't count as an approval.

The approval button before production is similar. Keep it if the team really needs to choose the release time, as banks and payment teams do. If everyone clicks it without looking, start measuring how often deploys fail and how long recovery takes, then consider removing the approval and deploying automatically.

## Exercises

### Exercise 1: Review a production deploy workflow edited by AI

An AI changed the production job and wrote: "faster, no waiting for the promote job, still safe thanks to caching". Find the problems and fix them.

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
This job rebuilds the image in production, the very mistake from the start of this post. Caching makes the build faster, but the result can still differ from what was tested. Keep the `promote` job, find the digest by `sha-<commit>`, and deploy that digest.

It deploys `latest`, so when you need a rollback you can't tell which image was the previous one. The scan runs after the image has been pushed and has no `exit-code: '1'`, so the job carries on even when it finds a vulnerability. The actions are called by tag inside a job that can read production secrets, and the job declares no `permissions` of its own.

To check the fix, read the running digest with `kubectl -n orders get deploy orders-service -o jsonpath='{..image}'` and compare it with the one that went to staging from the same commit.
::::

### Exercise 2: Review a column-rename migration

The `orders` table has a `customer_name` column that should become `full_name`. The service runs 3 pods with rolling updates and must be able to roll back one version. The AI writes `ALTER TABLE orders RENAME COLUMN customer_name TO full_name;` and says "no downtime, the statement is instant". Find the problem and rewrite the plan.

::::deep[Solution 2]
The statement really is instant. Right after it, though, the old pods that are still running fail because `customer_name` is gone, and so does the old version if you roll back. Split it into three releases:

1. Add the column: `ADD COLUMN full_name varchar(200)`. The code writes both columns and reads `COALESCE(full_name, customer_name)`.
2. Copy the data: `UPDATE orders SET full_name = customer_name WHERE full_name IS NULL`, in batches. The code reads `full_name` and stops writing the old column. Rolling back one version is still fine, since that version reads `full_name` first.
3. Drop the column: once no version reads `customer_name`, run `DROP COLUMN`.
::::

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
