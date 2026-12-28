---
title: GitHub Actions
goal: On every push, another machine runs all your tests, and only a green result becomes an image.
minutes: 40
---

It is ten to six. You fix one error message, decide it is too small to bother with the tests, and push. The next morning `main` is broken, and the person who finds out is somebody else who has just pulled the code.

Everybody forgets sometimes, so teams let another machine run the tests automatically whenever there is new code. This is called CI (continuous integration), and GitHub has a service for it, GitHub Actions.

## Write a GitHub Actions workflow that runs the tests

Create a branch `add-ci`, then create the file below. The path matters, because GitHub looks only in `.github/workflows`:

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

The whole file is a workflow, an automated process that GitHub runs for you. `on` says when to run: for new commits on `main` and for pull requests. `permissions` lets the workflow only read the code.

Under `jobs` there is one job called `test`, which runs its steps in order. A `uses` line runs a ready-made step that somebody else wrote, called an action: `checkout` downloads your code, `setup-java` installs JDK 25 and keeps the Maven libraries for next time. A `run` line is a command of your own. `verify` compiles, runs every test and packs the jar, and `-B` tells Maven not to stop and ask questions.

Push the branch and open a pull request:

```bash
git add .github
git commit -m "Run the tests on every push"
git push -u origin add-ci
gh pr create --fill
gh pr checks --watch
```

The last command waits for the workflow to finish and reports the result: green means it passed, red means something failed. To read the log of each step, open the page of the pull request and click `test`.

If you work on Windows, the first run often fails with `./mvnw: Permission denied`. Linux only runs files that have the execute permission, and Windows has no such permission, so Git has not recorded it. Set it once, then commit:

```bash
git update-index --chmod=+x mvnw
```

## A runner is a fresh virtual machine that checks exit codes

The machine that runs a job is called a runner. Here it is a Linux virtual machine created for this job and deleted afterwards. It does not have your database, your `.env` or the file you forgot to commit. That is why tests that pass on the runner tell you more than tests that pass on your machine.

The runner does not read the log to learn that a test failed. It looks at the exit code: every command returns a number when it ends, and 0 means success. When a test fails, Maven returns a number other than 0, that step turns red, the later steps are skipped, and the job is red.

If a test sometimes passes and sometimes fails although the code has not changed, do not keep re-running it until it is green. Usually the test has a real fault, such as depending on the time of day or on the order in which tests run.

## Build a Docker image and push it to GHCR after tests pass

Add a second job that builds the image and sends it to GHCR, GitHub's registry (a store for images). YAML reads structure from indentation, so `image` must be indented exactly like `test`. If it is one space off, GitHub reports `Invalid workflow file` in the Actions tab.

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

The line that matters is `needs: test`: the `image` job runs only when the `test` job passes, so code with failing tests never becomes an image. The `if` adds another limit: only a push to `main` makes an image.

```mermaid
flowchart LR
    A["git push"] --> B["GitHub reads ci.yml"]
    B --> C["Runner 1: test"]
    C -->|"green"| D["Runner 2: image"]
    C -->|"red"| E["Stop and report"]
    D --> F["GHCR"]
```

Two jobs are two machines, so `image` has to `checkout` the code again. A new runner keeps nothing from last time, so `cache-from` and `cache-to` store the layers (the pieces an image is made of) to make the next build faster.

`GITHUB_TOKEN` is a temporary password that GitHub creates for each job and cancels when the job ends, so there is nothing for you to store. Every image gets two tags (version labels): `latest` and the id of the commit. `latest` always moves to the newest version, while the commit id tells you which code an image was built from.

Public repositories use GitHub's standard runners for free. Private ones get a number of free minutes each month, and once they are used up, jobs stop running unless you pay for more.

## Your turn

1. Create the workflow with only the `test` job, open a pull request, wait for green.
2. On that branch, break a validation check on purpose: in `rejectFutureDate`, change `isAfter` to `isBefore`. Commit and push. The pull request must turn red, and the log names the failing test.
3. Fix it, push, wait for green.
4. Add the `image` job, push, then merge the pull request.

You got it right when:

- In the pull request, `image` says Skipped. After the merge, the Actions tab shows `test` and then `image`, both green.
- Your GitHub page, under Packages, has an image with two tags: `latest` and an id of 40 characters. That id equals `git log -1 --format=%H` on the newest `main`.

## Check yourself

::::deep[Why should CI run on pull requests, not only on `main`?]
If CI runs only on `main`, the faulty code has already been merged by the time you find out. On a pull request you find out before merging.
::::

::::deep[The tests are green on your machine and red on CI. What comes to mind?]
First, things your machine has and the repository does not: a file you forgot to commit, an environment variable, a database that was already running. After that, differences in time zone and operating system.
::::

::::deep[Why tag an image with the commit id when there is already `latest`?]
`latest` always moves to the newest version. When that version is broken, you need the tag of an older one to run exactly that version again.
::::

## When an interviewer asks

:::interview[What does the CI of your project do?]{level=junior}
**On every pull request a fresh virtual machine compiles the code and runs all tests, including the ones against a real PostgreSQL. After a merge to `main`, CI runs the tests again, then builds the image and pushes it to the registry.**

The image job runs only when the test job passes, so code with failing tests never becomes an image. Every image is tagged with its commit id, so I know which version is running and can go back to an older one.
:::
