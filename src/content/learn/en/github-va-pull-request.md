---
title: GitHub and pull requests
goal: Put your code on GitHub, merge changes through pull requests, and keep passwords out of it.
minutes: 35
---

All your commits sit on one computer. If it breaks, they are gone. Employers cannot see your code, and nobody can comment on it.

## In plain words

Git is a program on your machine. **GitHub** is a website that keeps another copy of your repo and lets other people look at it. A copy kept somewhere else is called a **remote**, and it is usually named `origin`.

| Word | Meaning |
| --- | --- |
| **push** | Send commits from your machine to the remote |
| **pull** | Fetch commits from the remote and merge them into the branch you are on |
| **clone** | Copy a whole repo, history included, to a machine |
| **pull request** (PR) | A proposal to merge a branch, with a place to read the diff and comment |

## Try it

**Step 1: log in.** Create an account at [github.com](https://github.com), then install `gh`, GitHub's command-line tool. Windows: `winget install --id GitHub.cli`. macOS and Linux: see [cli.github.com](https://cli.github.com). Open a new window:

```bash skip
gh auth login
```

Choose `GitHub.com`, then `HTTPS`, answer `Y` when it asks to use this account for Git, then pick `Login with a web browser`.

**Step 2: create a repo and push.** This practice repo holds only `README.md`, the introduction GitHub shows on the repo's front page:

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

This also sets up `origin` in the repo on your machine. Below, `tenban` stands for your account name:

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

`-u` remembers that `main` goes with `origin/main`, so `git push` is enough from now on. Git also prints a few counting lines; ignore them.

**Step 3: work on a branch, open a PR.**

```bash
git switch -c how-to-run
```

```output
Switched to a new branch 'how-to-run'
```

Edit `README.md`. `#` marks a heading, `##` a smaller one:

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

`--fill` takes the PR's title and description from the commit:

```bash skip
gh pr create --fill
```

Open the link it prints, go to **Files changed**, and read every line as if somebody else had written it. This is called a **review**. If all is well, click **Merge pull request**, **Confirm merge**, then **Delete branch**.

**Step 4: bring it back to your machine.**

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

On another computer, clone it:

```bash
cd ..
git clone https://github.com/tenban/github-practice.git my-copy
```

```output
Cloning into 'my-copy'...
```

## Inside the machine

```mermaid
flowchart LR
    A["main on your machine"] -->|"switch -c"| B["Branch on your machine"]
    B -->|"push"| C["Branch on GitHub"]
    C -->|"PR: read, comment, merge"| D["main on GitHub"]
    D -->|"pull"| A
```

In step 4, Git says `up to date with 'origin/main'` although GitHub already has a newer commit. That is because `origin/main` is a note **on your machine** about the last time the two talked. Only `git pull` asks GitHub: it downloads the missing commits, moves `origin/main`, then merges it into `main`.

When you push, Git sends the commits GitHub does not have, then asks it to move the branch name there. GitHub agrees only if the new commit follows on from the old one. That keeps you from wiping out someone else's work by accident.

## Common mistakes

**Pushing a password.** Never push passwords, API keys (secret strings used to call a service in your name), `.env` files or anybody's private data. Deleting the file and committing does not help, because the old commit still has it. Once pushed, treat it as leaked: **change the password or cancel the key right away**, and clean up afterwards.

**The push is refused** (`rejected`, `fetch first`). GitHub has commits that your machine does not. Run `git pull --no-rebase --no-edit` to merge them, then push again. Do not add `--force`: it drops those commits from the branch on GitHub.

**The PR is too big.** Keep one PR to one job, so that a reader can get through it in one go. A commit message says what changed: "Reject negative amounts", not "fix code".

### When AI writes the code

An AI agent edits files and runs commands for you. Let it work on its own branch. Before you merge, check `git status` for files you do not recognise, and read every changed line with `git diff main`. If there is a line you do not understand, do not merge yet.

## Your turn

Put your real expense tracker on GitHub.

1. Write `README.md`: what the program does, how to run it, one example of what you type and what comes out.
2. Run `git log --oneline -- "*.env" "*.csv"`. It should print nothing. If it prints something, delete the `.git` folder, fix `.gitignore`, then run `git init` and commit again.
3. Create a repo `so-chi-tieu` with `--public` and push `main`.
4. Start a branch, change one small thing, and open a PR that says what changed and how you tried it.
5. Read **Files changed**, merge, then pull.

**You have it right when**:

- `git status` says `up to date with 'origin/main'` and `working tree clean`.
- `git log --oneline --graph` has `Merge pull request #1` at the top.
- The repo's link, opened in a private window, shows the README and no `.idea` or `.csv` file.

## Check yourself

::::deep[You commit three times, and your computer dies before you push. What does GitHub have?]
Only what you pushed last. A commit is written to the repo on your machine and nowhere else.
::::

::::deep[The repo is private. Is it fine to commit a password?]
No. Everyone you invite can read it, and the repo may become public one day. Secrets belong outside Git.
::::

::::deep[Why open a PR when you work alone?]
It makes you read the whole change before it reaches `main`, and it keeps the reason for that change.
::::

## When an interviewer asks

:::interview[You pushed a database password to GitHub by mistake. What do you do first?]{level=junior}
**Change the password right away, because anything pushed counts as leaked.**

Deleting the file, or even the history, does not take back copies that others have downloaded. After changing it, tell your team, check whether anyone used the old password, and move it out of the code.
:::
