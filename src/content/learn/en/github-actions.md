---
title: GitHub Actions
goal: On every push, another machine runs all your tests, and only a green result becomes an image.
minutes: 40
---

It is ten to six. You fix one error message and push without running the tests. The next morning `main` is broken, and somebody else finds out. GitHub Actions runs the tests for you whenever there is new code, which is called CI (continuous integration).

## Write a GitHub Actions workflow that runs the tests

**With this YAML file in `.github/workflows`, GitHub runs all your tests on every pull request.**

Create a branch `add-ci`, then create the file at exactly this path, because GitHub looks only there:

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

| In the file | Meaning |
| --- | --- |
| The whole file | A workflow, an automated process |
| `on` | Run for new commits on `main` and for pull requests |
| `permissions` | The workflow may only read the code |
| `jobs` | One job called `test`, made of steps that run in order |
| `uses` | A ready-made step, called an action: download the code, install JDK 25, keep the Maven libraries for next time |
| `run` | Your own command. `verify` compiles, runs every test, packs the jar, and `-B` tells Maven not to stop and ask questions |

Push the branch and open a pull request:

```bash
git add .github
git commit -m "Run the tests on every push"
git push -u origin add-ci
gh pr create --fill
gh pr checks --watch
```

The last command waits and reports the result: green means it passed, red means something failed. To read the log, open the pull request and click `test`.

On Windows you often get `./mvnw: Permission denied`. Linux only runs files that have the execute permission, and Windows has no such permission, so Git has not recorded it. Set it once, then commit:

```bash
git update-index --chmod=+x mvnw
```

## A runner is a fresh virtual machine that checks exit codes

**Every job runs on a new virtual machine, so a pass there tells you more than a pass on your own machine.**

That machine is called a runner, and it is deleted when the job ends. It does not have your database, your `.env` or the file you forgot to commit.

Every command returns a number when it ends, the exit code, and 0 means success. When a test fails, Maven returns another number, that step turns red, the later steps are skipped, and the job is red.

If a test sometimes passes and sometimes fails although the code has not changed, do not re-run it until it is green. Usually it has a real fault, such as depending on the time of day or on the order of the tests.

## Build a Docker image and push it to GHCR after tests pass

**With `needs: test`, the `image` job runs only after the tests pass, so code with failing tests never becomes an image.**

The second job sends the image to GHCR, GitHub's registry (a store for images). Indent `image` exactly like `test`; one space off, and GitHub reports `Invalid workflow file` in the Actions tab.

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

```mermaid
flowchart LR
    A["git push"] --> B["GitHub reads ci.yml"]
    B --> C["Runner 1: test"]
    C -->|"green"| D["Runner 2: image"]
    C -->|"red"| E["Stop and report"]
    D --> F["GHCR"]
```

| In the `image` job | Meaning |
| --- | --- |
| `if` | Only a push to `main` makes an image |
| `checkout` | Two jobs are two machines, so download the code again |
| `cache-from`, `cache-to` | Store the layers (the pieces an image is made of) to make the next build faster |
| `GITHUB_TOKEN` | A temporary password GitHub creates for each job and cancels when it ends |
| `tags` | Two tags (version labels): `latest` always moves to the newest version, the commit id tells you which code the image came from |

Public repositories use the standard runners for free. Private ones get a number of free minutes each month, and once they are used up, jobs stop running unless you pay for more.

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
