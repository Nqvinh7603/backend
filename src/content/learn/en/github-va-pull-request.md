---
title: GitHub and pull requests
goal: Put your code on GitHub, merge changes through pull requests, and keep passwords out of it.
minutes: 35
---

One afternoon a cup of coffee tips over a laptop, and it never turns on again. The expense tracker was on it, all thirty commits. Git keeps history carefully, but it kept it on the very machine that just died.

GitHub is a website that holds another copy of your repo. Once it is there, other people can read the code and comment on it, employers included.

## Put the repo online

Create an account at [github.com](https://github.com), then install `gh`, GitHub's command-line tool. Windows: `winget install --id GitHub.cli`. macOS and Linux: see [cli.github.com](https://cli.github.com). Open a new window and log in:

```bash skip
gh auth login
```

Choose `GitHub.com`, then `HTTPS`, answer `Y` when it asks to use this account for Git, then pick `Login with a web browser`.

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

Now create the repo on GitHub. With `--private` only you can see it; with `--public` everybody can:

```bash skip
gh repo create github-practice --private --source=. --remote=origin
```

This command also tells the repo on your machine that there is a copy elsewhere, called a remote, and names it `origin`. Sending commits there is called pushing. Below, `tenban` stands for your account name:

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

`-u` remembers that `main` goes with `origin/main`, so next time `git push` is enough. Git also prints a few counting lines, which you can ignore.

## Open a pull request

You want the README to say how to run the program. Do it on a branch:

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

The branch is on GitHub now, but `main` has not changed. A pull request (PR) is a proposal to merge this branch into `main`, with a place where others can see every changed line and comment. `--fill` takes the title and description from the commit:

```bash skip
gh pr create --fill
```

Open the link it prints, go to Files changed, and read every line as if somebody else had written it. This is called a review. If all is well, click Merge pull request, Confirm merge, then Delete branch.

People read a small PR properly, so keep each one to a single job. A commit message should say what changed, too: "Reject negative amounts" helps the reader more than "fix code".

## Get what is new

The PR was merged on GitHub, and `main` on your machine is still the old one:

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

The second line looks odd: Git says `up to date with 'origin/main'` although GitHub already has a newer commit. `origin/main` is only a note on your machine about the last time the two talked. It is `git pull` that asks GitHub, downloads the missing commits and merges them into `main`. The full circle looks like this:

```mermaid
flowchart LR
    A["main on your machine"] -->|"switch -c"| B["Branch on your machine"]
    B -->|"push"| C["Branch on GitHub"]
    C -->|"PR: read, comment, merge"| D["main on GitHub"]
    D -->|"pull"| A
```

Sometimes it is the push that gets refused, with the words `rejected` and `fetch first`. GitHub accepts your commit only if it follows on from the newest one there, so that you do not wipe out someone else's work by accident. Run `git pull --no-rebase --no-edit` to merge their part, then push again. Do not add `--force`: it drops those commits from the branch on GitHub.

On a new computer, copy the whole repo, history included, with `git clone`:

```bash
cd ..
git clone https://github.com/tenban/github-practice.git my-copy
```

```output
Cloning into 'my-copy'...
```

## Once pushed, a password is public

Never push passwords, API keys (secret strings used to call a service in your name), `.env` files or anybody's private data. Deleting the file and committing does not help, because the old commit still has it. If it does happen, change the password or cancel the key right away and tidy the history later.

This is easy to run into when AI writes code for you, because it edits files and runs commands on your behalf. Let it work on its own branch. Before you merge, check `git status` for files you do not recognise and read every line of `git diff main`. If there is a line you do not understand, do not merge yet.

## Your turn

Put your real expense tracker on GitHub.

1. Write `README.md`: what the program does, how to run it, one example of what you type and what comes out.
2. Run `git log --oneline -- "*.env" "*.csv"`. It should print nothing. If it prints something, delete the `.git` folder, fix `.gitignore`, then run `git init` and commit again.
3. Create a repo `so-chi-tieu` with `--public` and push `main`.
4. Start a branch, change one small thing, and open a PR that says what changed and how you tried it.
5. Read Files changed, merge, then pull.

Open the repo's link in a private window: you should see the README and no `.idea` or `.csv` file. On your machine, `git log --oneline --graph` has `Merge pull request #1` at the top.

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
