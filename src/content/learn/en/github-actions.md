---
title: GitHub Actions
goal: On every push, another machine runs all your tests, and only a green result becomes an image.
minutes: 40
---

You have tests, but you have to remember to run them. One busy day you push without doing so, and `main` is broken without anyone knowing. Sometimes the tests are green on your machine only because it has something that the repository lacks.

## In plain words

**CI** (continuous integration) means that another machine builds and tests your code every time it changes. **GitHub Actions** is a service that does this. It reads a YAML file kept in your repository.

| Word | What it is |
| --- | --- |
| **Workflow** | The whole file: when to run and what to do |
| **Job** | A group of steps that runs on its own machine |
| **Step** | One thing to do; the steps of a job run in order |
| **Runner** | The machine that runs a job. GitHub lends it and throws it away afterwards |
| **Action** | A step that somebody else wrote, called with `uses` |

## Try it

**Step 1.** Create a branch `add-ci`, then create this file. The path matters: GitHub looks only in `.github/workflows`:

```yaml file=".github/workflows/ci.yml"
name: CI

on:
  push:
    branches: [main]
  pull_request:

permissions:
  contents: read

jobs:
  test:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-java@v6
        with:
          distribution: temurin
          java-version: 25
          cache: maven
      # The runner has Docker, so Testcontainers can start a real PostgreSQL.
      - run: ./mvnw -B verify
```

- `on`: run for new commits on `main`, and for pull requests.
- `permissions`: the workflow may only read the code. A job that needs more has to ask for it.
- `checkout` downloads your code to the runner, which starts out empty.
- `setup-java` installs JDK 25. `cache: maven` keeps the downloaded libraries for next time.
- `verify` compiles, runs every test and packs the jar. `-B` turns off questions, because nobody is there to answer.

**Step 2.** Push the branch and open a pull request:

```bash
git add .github
git commit -m "Run the tests on every push"
git push -u origin add-ci
gh pr create --fill
gh pr checks --watch
```

The last command waits and reports the result. On the page of the pull request, click `test` to read the log of each step.

**Step 3.** Add a second job. It builds the image and sends it to **GHCR**, GitHub's registry. It sits at the same level as `test`:

```yaml file=".github/workflows/ci.yml"
  image:
    needs: test
    if: github.event_name == 'push'
    runs-on: ubuntu-latest
    timeout-minutes: 15
    permissions:
      contents: read
      packages: write
    steps:
      - uses: actions/checkout@v7
      - uses: docker/setup-buildx-action@v4
      - uses: docker/login-action@v4
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}
      # Makes the tags, and turns the repository name into lower case, which an image name must be.
      - uses: docker/metadata-action@v6
        id: meta
        with:
          images: ghcr.io/${{ github.repository }}
          tags: |
            type=raw,value=latest
            type=sha,format=long,prefix=
      - uses: docker/build-push-action@v7
        with:
          context: .
          push: true
          tags: ${{ steps.meta.outputs.tags }}
          labels: ${{ steps.meta.outputs.labels }}
          cache-from: type=gha
          cache-to: type=gha,mode=max
```

- `needs: test`: if the tests are red, this job does not run.
- `if`: only for a push to `main`. A pull request makes no image.
- `GITHUB_TOKEN`: GitHub creates one for each job and cancels it when the job ends. There is nothing for you to store.
- Every image gets two names: `latest` and the id of the commit. The id tells you which code an image came from.
- `cache-from`, `cache-to`: keep the layers for next time, since every runner starts empty.

## Inside the machine

```mermaid
flowchart LR
    A["git push"] --> B["GitHub reads ci.yml"]
    B --> C["Runner 1: test"]
    C -->|"green"| D["Runner 2: image"]
    C -->|"red"| E["Stop and report"]
    D --> F["GHCR"]
```

A runner is a Linux virtual machine created just for this job. It does not have your database, your `.env` or the JDK you installed. Whatever is in neither the repository nor the workflow does not exist. That is why a green CI says more than "it works on my machine".

Two jobs are two machines, so the `image` job has to `checkout` the code again.

The machine tells red from green by the **exit code**: every command returns a number when it ends, and 0 means fine. Maven returns something else when a test fails. The step turns red, the later steps are skipped, and the job is red.

## Common mistakes

**`./mvnw: Permission denied`.** Linux wants the file to be marked as "may be executed", and Windows has no such mark to record in Git. Set it once, then commit:

```bash
git update-index --chmod=+x mvnw
```

**One space off.** YAML reads structure from indentation. The `image` job must be indented exactly like `test`. Otherwise GitHub reports `Invalid workflow file` in the **Actions** tab.

**Rerunning a red test until it turns green.** A test that is sometimes red has a real fault, often about time or the order of tests. Find the cause instead of pressing the button again.

Public repositories use GitHub's standard runners for free. Private ones get a number of free minutes each month.

## Your turn

1. Do steps 1 and 2 and wait until `test` is green.
2. On that branch, break a rule: in `rejectFutureDate`, change `isAfter` to `isBefore`. Commit and push. The pull request must turn **red**, and the log names the failing test.
3. Fix it, push, wait for green.
4. Add the `image` job, push, then merge the pull request.

You got it right when:

- In the pull request, `image` says **Skipped**. After the merge, the **Actions** tab shows `test` and then `image`, both green.
- Your GitHub page, under **Packages**, has an image with two tags: `latest` and an id of 40 characters. That id equals `git log -1 --format=%H` on the newest `main`.

## Check yourself

::::deep[Why should CI run on pull requests, not only on `main`?]
On `main` it is too late, the mistake is already in. On a pull request you find out before merging.
::::

::::deep[The tests are green on your machine and red on CI. What comes to mind?]
Things your machine has and the repository does not: a file you forgot to commit, an environment variable, a database that was already running. After that, differences in time zone and operating system.
::::

::::deep[Why tag an image with the commit id when there is already `latest`?]
`latest` is overwritten by every new version. When the new one is broken, you need the exact name of an old one to go back to.
::::

## When an interviewer asks

:::interview[What does the CI of your project do?]{level=junior}
**On every pull request a clean machine compiles the code and runs all tests, including the ones against a real PostgreSQL. After a merge to `main` it runs them again, then builds the image and sends it to the registry.**

The image job needs a green test job, so broken code never becomes an image. Every image carries its commit id, so I know which version is running and can go back.
:::
