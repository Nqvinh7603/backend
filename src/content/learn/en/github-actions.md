---
title: GitHub Actions
goal: On every push, another machine runs all your tests, and only a green result becomes an image.
minutes: 40
---

It is ten to six. You fix one error message, decide it is too small to bother with the tests, and push. The next morning `main` is broken, and the person who finds out is somebody else who has just pulled the code.

Everybody forgets. So hand the job to another machine that runs the tests whenever there is new code. That is called CI (continuous integration), and GitHub has a service for it, GitHub Actions.

## Let another machine run the tests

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

The whole file is a workflow. `on` says when to run: for new commits on `main` and for pull requests. `permissions` lets it do no more than read the code.

Under `jobs` there is one job called `test`, which works through its steps in order. A `uses` line calls a step that somebody else wrote, an action: `checkout` downloads your code, `setup-java` installs JDK 25 and keeps the Maven libraries for next time. A `run` line is a command of your own. `verify` compiles, runs every test and packs the jar, and `-B` turns off questions, because nobody is there to answer.

Push the branch and open a pull request:

```bash
git add .github
git commit -m "Run the tests on every push"
git push -u origin add-ci
gh pr create --fill
gh pr checks --watch
```

The last command waits and reports the result. To read the log of each step, open the page of the pull request and click `test`.

If you work on Windows, the first run often fails with `./mvnw: Permission denied`. Linux wants the file to be marked as "may be executed", and Windows has no such mark to record in Git. Set it once, then commit:

```bash
git update-index --chmod=+x mvnw
```

## A machine that knows nothing about you

The machine that runs a job is called a runner. It is a Linux virtual machine created just for this job and thrown away afterwards. It does not have your database, your `.env` or the file you forgot to commit. That is why green over there is worth more than green on your machine.

The runner does not read the log to learn that a test failed. It looks at the exit code: every command returns a number when it ends, and 0 means fine. When a test fails, Maven returns something else, that step turns red, the later steps are skipped, and the job is red.

If a test is sometimes green and sometimes red, do not press the button again until it passes. Usually it has a real fault, to do with time or with the order of tests.

## An image only after green

Add a second job that builds the image and sends it to GHCR, GitHub's registry. YAML reads structure from indentation, so `image` must be indented exactly like `test`. One space off, and GitHub reports `Invalid workflow file` in the Actions tab.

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

The line that matters is `needs: test`: if the tests are red this job does not run, and broken code never becomes an image. The `if` narrows it down further. Only a push to `main` makes an image, a pull request does not.

```mermaid
flowchart LR
    A["git push"] --> B["GitHub reads ci.yml"]
    B --> C["Runner 1: test"]
    C -->|"green"| D["Runner 2: image"]
    C -->|"red"| E["Stop and report"]
    D --> F["GHCR"]
```

Two jobs are two machines, so `image` has to `checkout` the code again. And since every runner starts empty, `cache-from` and `cache-to` keep the layers for next time.

`GITHUB_TOKEN` is a password that GitHub creates for each job and cancels when the job ends, so there is nothing for you to store. Every image gets two names, `latest` and the id of the commit. `latest` is overwritten by each new version, while the id tells you which code an image came from.

Public repositories use GitHub's standard runners for free. Private ones get a number of free minutes each month, and once they are used up, jobs stop running unless you pay for more.

## Your turn

1. Create the workflow with only the `test` job, open a pull request, wait for green.
2. On that branch, break a rule: in `rejectFutureDate`, change `isAfter` to `isBefore`. Commit and push. The pull request must turn red, and the log names the failing test.
3. Fix it, push, wait for green.
4. Add the `image` job, push, then merge the pull request.

You got it right when:

- In the pull request, `image` says Skipped. After the merge, the Actions tab shows `test` and then `image`, both green.
- Your GitHub page, under Packages, has an image with two tags: `latest` and an id of 40 characters. That id equals `git log -1 --format=%H` on the newest `main`.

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
