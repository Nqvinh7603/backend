---
title: GitHub and pull requests
goal: Put your code on GitHub, merge changes through pull requests, and keep passwords out of it.
minutes: 35
---

A cup of coffee tips over a laptop and kills it, and the expense tracker, all thirty commits of it, was only on that laptop. GitHub is a website that stores another copy of your repo online, so the code survives and other people can read it.

## Put a repo on GitHub with gh and git push

**`git push` sends commits from your machine to a remote, a copy of the repo somewhere else, here GitHub.**

Create an account at [github.com](https://github.com), then install `gh`, GitHub's command-line tool. Windows: `winget install --id GitHub.cli`. macOS and Linux: see [cli.github.com](https://cli.github.com). Open a new terminal window and log in:

```bash skip
gh auth login
```

Choose `GitHub.com`, then `HTTPS`, answer `Y` when it asks to use this account for Git, and pick `Login with a web browser`.

Practise with a repo that holds only `README.md`, the introduction GitHub shows on the front page:

```bash
mkdir github-practice
cd github-practice
git init
```

```output
Initialized empty Git repository in /Users/lan/github-practice/.git/
```

```text file="README.md"
# Expense tracker

Records daily expenses and reports them by month.
```

```bash
git add README.md
git commit -m "Add a README"
```

```output
[main (root-commit) 1da3832] Add a README
 1 file changed, 3 insertions(+)
 create mode 100644 README.md
```

Create the repo on GitHub. With `--private` only you can see it; with `--public` everybody can:

```bash skip
gh repo create github-practice --private --source=. --remote=origin
```

This command also names the remote `origin`. Now push; `tenban` stands for your account name:

```bash
git remote -v
git push -u origin main
```

```output
origin	https://github.com/tenban/github-practice.git (fetch)
origin	https://github.com/tenban/github-practice.git (push)
To https://github.com/tenban/github-practice.git
 * [new branch]      main -> main
branch 'main' set up to track 'origin/main'.
```

`-u` remembers that `main` on your machine matches `main` on `origin`, so next time `git push` is enough.

## Create a pull request with gh pr create

**A pull request (PR) is a proposal to merge a branch into `main`, so that others can see every changed line and comment.**

Add running instructions to the README, on a branch:

```bash
git switch -c how-to-run
```

```output
Switched to a new branch 'how-to-run'
```

```text file="README.md"
# Expense tracker

Records daily expenses and reports them by month.

## How to run

You need JDK 25. Run: java Main.java
```

```bash
git add README.md
git commit -m "Explain how to run it"
git push -u origin how-to-run
```

```output
[how-to-run 2bc2a5b] Explain how to run it
 1 file changed, 4 insertions(+)
To https://github.com/tenban/github-practice.git
 * [new branch]      how-to-run -> how-to-run
branch 'how-to-run' set up to track 'origin/how-to-run'.
```

`main` has not changed yet. Create the PR; `--fill` takes the title and description from the commit:

```bash skip
gh pr create --fill
```

1. Open the link it prints and go to Files changed.
2. Read every line as if somebody else had written it. This is called a review.
3. If you find no problems, click Merge pull request, Confirm merge, then Delete branch.

Keep each PR to a single job, because reviewers can only read a small one carefully. Commit messages should be specific too: "Reject negative amounts" is clearer than "fix code".

## Update main on your machine with git pull

**The PR was merged on GitHub, but `main` on your machine is still the old version until you run `git pull`.**

```bash
git switch main
git pull
git branch -d how-to-run
```

```output
Switched to branch 'main'
Your branch is up to date with 'origin/main'.
From https://github.com/tenban/github-practice
   1da3832..6ecd7ab  main       -> origin/main
Updating 1da3832..6ecd7ab
Fast-forward
 README.md | 4 ++++
 1 file changed, 4 insertions(+)
Deleted branch how-to-run (was 2bc2a5b).
```

The second line says you are up to date with `origin/main` although GitHub has a newer commit, because `origin/main` only records what GitHub looked like at the last connection. `git pull` asks GitHub, downloads the missing commits and merges them. The whole process:

```mermaid
flowchart LR
    A["main on your machine"] -->|"switch -c"| B["Branch on your machine"]
    B -->|"push"| C["Branch on GitHub"]
    C -->|"PR: read, comment, merge"| D["main on GitHub"]
    D -->|"pull"| A
```

If a push is refused with the words `rejected` and `fetch first`, GitHub has commits that your machine does not have:

1. Run `git pull --no-rebase --no-edit` to merge them.
2. Push again. Do not add `--force`: it removes other people's commits from the branch on GitHub.

On a new computer, download the whole repo, history included, with `git clone`:

```bash
cd ..
git clone https://github.com/tenban/github-practice.git my-copy
```

```output
Cloning into 'my-copy'...
```

## Keep passwords and API keys out of GitHub

**Treat a password you have pushed as leaked. Deleting the file and committing again does not help, because the old commit still has it.**

Never push passwords, API keys (secret strings used to call a service in your name), `.env` files or anybody's private data. If it does happen, change the password or cancel the key right away, and only then remove it from the Git history.

This is also easy to do when AI writes code for you, because it edits files and runs commands on your behalf. Let it work on its own branch. Before you merge, check `git status` for files you do not recognise, and read and understand every line of `git diff main`.

## Your turn

Put your real expense tracker on GitHub.

1. Write `README.md`: what the program does, how to run it, one example of what you type and what comes out.
2. Run `git log --oneline -- "*.env" "*.csv"`. It should print nothing. If it prints something, delete the `.git` folder (this also removes the old commit history), fix `.gitignore`, then run `git init` and commit again.
3. Create a repo `so-chi-tieu` with `--public` and push `main`.
4. Start a branch, change one small thing, and open a PR that says what changed and how you tried it.
5. Read Files changed, merge, then pull.

Open the repo's link in a private window: you should see the README and no `.idea` or `.csv` file. On your machine, `git log --oneline --graph` has `Merge pull request #1` at the top.

## Check yourself

::::deep[You commit three times, and your computer dies before you push. What does GitHub have?]
Only the commits you pushed before that. A commit is written only to the repo on your machine.
::::

::::deep[The repo is private. Is it fine to commit a password?]
No. Everyone you invite can read it, and the repo may be made public later. Keep passwords and keys outside Git.
::::

::::deep[Why open a PR when you work alone?]
It makes you read the whole change before it reaches `main`, and it keeps the reason for that change.
::::

## When an interviewer asks

:::interview[You pushed a database password to GitHub by mistake. What do you do first?]{level=junior}
**Change the password right away, because a password that has been pushed must be treated as leaked.**

Deleting the file, or even the history, does not take back copies that others have downloaded. After changing it, tell your team, check whether anyone used the old password, and move it out of the code.
:::
