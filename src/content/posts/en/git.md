---
title: "Git: commits are snapshots, the staging area and the object model"
description: "A 3-line bug fix goes into a commit with 300 lines of formatting and the .env file. We go back and do it cleanly: choosing what goes into a commit, writing the message, looking inside a commit, and undoing a slip."
date: 2026-11-17
area: devops-tooling
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [staging-area, object-model, conventional-commits, commit-hygiene, git-amend]
---

> **Git** series: **1. Commits and the object model** · [2. Branching, merge, rebase and PRs](/en/posts/git-branching-merge-rebase)

:::summary
Git can undo one commit at a time, so each commit should hold one idea. Choose the changes with `git add -p`, read them back with `git diff --staged`, then commit. A commit you haven't pushed can be edited freely, one you have pushed gets a new commit on top, and if you ever push a password or a key, replace the key before you clean up the history.
:::

::::sheet
### Git is a distributed version control system
A version control system (VCS) tracks how files change. Git is a distributed one, because every clone has the full history.

| | Centralized (SVN) | Distributed (Git) |
| --- | --- | --- |
| History lives | Only on the server | On every machine |
| Without a network | Almost nothing works | Committing still works |
| Branches | Slow to create, rarely used | Quick to create, used daily |

### Working directory, staging area and repository
You edit files in the working directory. `git add` puts changes into the **staging area**, the draft of the next commit. `git commit` saves that draft into the repository.

```mermaid
flowchart TD
  W["Working directory"] -->|git add| S["Staging area"]
  S -->|git commit| R["Repository (.git)"]
  S -->|"git restore --staged"| W
```

### The Git object model: blob, tree and commit
Git stores each object under the hash of its content. A commit is a **snapshot** of the whole folder, and unchanged files reuse the old blob.

- blob: one file's content, without its name
- tree: a directory, listing `name → blob/tree`
- commit: root tree, parent commits, author, message
- branch: a file holding a commit's hash; HEAD points to the current branch

### Writing commit messages with Conventional Commits
Messages have the form `type(scope): description`, which lets tools work out the next version and the changelog. Each commit holds one idea, builds and passes the tests.

```text
feat(search): filter hotels by price
fix(booking): reject end date before start
style: reformat with google-java-format
feat(api)!: drop v1 endpoints
```

### Undoing with git restore and git commit --amend
Commits can't change, so amend creates a new one with a new hash. Amend freely before you push, and add a follow-up commit after that.

- `git restore file`: drop unstaged changes, gone for good
- `git restore --staged file`: unstage, keep the changes
- `git commit --amend`: replace the last commit
- Pushed a key: revoke it first

### Remember
- Every clone has the full history.
- Files with the same content share one blob.
- A branch is just a file holding a commit's hash.
- Only amend commits you haven't pushed.
### Interview points
- Does a commit store a snapshot or a diff? → It stores a snapshot, and unchanged files reuse the old blob.
- What's the staging area for? → It lets you choose exactly which changes go in.
- What if you push an API key? → Revoke it now and clean the history later.
### Common mistakes
- Running `git add .` and committing junk files or files with keys.
- Labelling a formatting-only commit `refactor` instead of `style`.
- Amending a commit already pushed to a branch others use.
::::

The bug in the delivery fee takes 3 lines to fix, but the formatter also rearranges 300 lines in 14 files. The AI agent types `git add .`, which picks up the `.env` file with the payment gateway key, and commits it all as "fix stuff". Three days later those 3 lines have to be undone, but `git revert` undoes a whole commit.

## Choosing changes for each commit with git add -p

**Keep each commit to one idea: pick changes with `git add -p` and read them again with `git diff --staged` before saving.**

```bash
git status                     # what's modified, staged, untracked
git add -p                     # pick hunks: just the fee fix
git diff --staged              # read exactly what goes into the commit
git commit -m "fix(fee): apply member discount before express surcharge"
git add -p && git commit -m "style: reformat with google-java-format"
git restore --staged .env      # staged by mistake: unstage, file stays
git commit --amend --no-edit   # fold staged changes into the last commit (not pushed)
git log --oneline --graph --decorate
```

1. `git add -p` asks about each changed piece, and you answer `y` or `n`. Accepted pieces go to the staging area, a draft of the commit.
2. `git diff --staged` shows the draft. This is where `.env` turns up.
3. `git commit` turns the draft into a saved point.

The fee fix and the formatting become two commits, so you only `git revert` the first.

Reading the draft matters even more when an agent commits, because agents tend to take every changed file. With `.env` in `.gitignore`, `git add .` skips it too.

## Writing commit messages with Conventional Commits

**A message in the form `type(scope): description` tells later readers what the commit changed.**

| Type | Use it when |
| --- | --- |
| `feat` | Adding a feature |
| `fix` | Fixing a bug |
| `style` | Only the layout of the code changed |
| `refactor` | The code was rewritten but the program behaves as before |
| `!` before the colon | The change breaks code that others already use |

Keep the first line to about 72 characters, starting with a verb such as "add". Leave a blank line and write the reason; the diff only shows what changed.

## Looking at the blobs, tree and hash inside a commit

**A commit is a snapshot of the whole folder. For unchanged files Git reuses the copy it already has, with no extra space.**

Make a repo with two files and commit twice, changing only `b.txt` the second time:

```bash
git init -b main lab && cd lab
echo "hello" > a.txt && echo "world" > b.txt
git add . && git commit -qm "first"
echo "world v2" > b.txt && git commit -qam "second"
git ls-tree HEAD~1               # first commit:   a.txt ce01362…  b.txt cc628cc…
git ls-tree HEAD                 # second commit:  a.txt ce01362…  b.txt bfb3e77…
cat .git/refs/heads/main         # a branch is one line holding a hash
```

`ce01362` is a hash, a code calculated from the file's content. `a.txt` didn't change, so its hash is the same.

```mermaid
flowchart TD
  W["Working directory"] -->|"git add"| S["Staging area"]
  S -->|"git commit"| C["Commit = snapshot"]
  C --> T["tree, blob by hash"]
  B["Branch = file holding a hash"] --> C
```

| Name | What it is |
| --- | --- |
| blob | The content of one file |
| tree | The list of file names in one folder |
| commit | Tree, previous commit, author, message. Change any of them and you get a different commit |
| branch | A name pointing to a commit, so creating one costs almost nothing |

## Undoing with git commit --amend and git restore

**Change a commit freely before you push. Once it is on a branch others work on, add a follow-up commit instead.**

| Command | What it does |
| --- | --- |
| `git commit --amend` | Makes a new commit in place of the last one; anyone who has the old one no longer matches |
| `git restore <file>` | Throws away edits you haven't run `git add` on; they are gone for good |
| `git restore --staged <file>` | Only takes the file out of the draft, edits stay |

A pushed key counts as leaked. Revoke it and get a new one, and only then think about removing it from the history.

To work with other people you also need [branches, merge and rebase](https://steelreed.com/en/posts/git-branching-merge-rebase/).

## Exercises

### Exercise 1: Review a commit labelled refactor

The agent reports: "Refactored the fee code, no behaviour change." The commit hasn't been pushed. In `FeeCalculator.java`, the line `- if (subtotal >= 500_000)` became `+ if (subtotal > 500_000)`. What is wrong, how do you prove it, and how do you redo this commit?

```text
refactor(fee): clean up FeeCalculator

 .env                                     |   2 +
 src/main/java/fee/FeeCalculator.java     |  41 ++---
 src/main/java/fee/MemberDiscount.java    | 212 ++++++------
 src/test/java/fee/FeeCalculatorTest.java |   6 +-
```

::::deep[Solution to Exercise 1]
`.env` is in the commit. Luckily it hasn't been pushed. If it had been, you would replace the key before anything else.

"Refactor" isn't true, because going from `>=` to `>` means a cart of exactly 500,000 loses free delivery. A test with `subtotal = 500_000` shows it. Six lines of the old test changed too, so read them closely: the agent may have adjusted the test to match the new code.

The 212 lines in `MemberDiscount.java` are almost certainly only formatting, so they belong in a `style` commit.

To redo it, `git reset HEAD~1` removes the last commit, keeps every change in your files and takes them out of staging. Add `.env` to `.gitignore`. Then use `git add -p` to split the work into `style: ...` and `refactor(fee): ...`, this time without touching the old test. If changing to `>` was intended, give it its own `fix(fee): ...` commit with the reason.
::::

### Exercise 2: Respond to an API key pushed to Git

At 10:02 the agent pushes a commit with a `.env` that contains the payment gateway key. You notice at 10:40. A colleague says: "Run `git filter-repo` to remove it from the history, force push, done." What do you do in the first 15 minutes, and how do you keep it from happening again?

::::deep[Solution to Exercise 2]
Revoke the old key, get a new one and update it wherever the app reads its configuration. Then check where the old key has been used since 10:02, and tell whoever is responsible for security.

Rewriting history doesn't take the key back. Anyone who cloned or forked the repo, and any CI machine that downloaded the code after 10:02, still has the old commit. You can use `git filter-repo` later to tidy up, and then everyone needs to clone again.

To prevent it: put `.env` in `.gitignore`, keep keys in a secret manager, run a tool that scans for keys before each commit and on CI, and don't let agents push to shared branches.
::::

## Useful phrases for interviews

- "I use git add -p to stage hunk by hunk, so each commit tells one story."
- "Under the hood, a commit is a snapshot of the entire tree, and a branch is just a pointer to a commit."
- "I try to keep each commit focused on one change so the history stays bisectable."
- "When a secret leaks, rotating it comes first. Cleaning the history is secondary."
- "Conventional commit messages let semantic-release work out the next version and the changelog for us."
- "Commit subjects go in the imperative mood, like 'add retry to the payment client', and the body explains why."
- "I only amend commits I haven't pushed yet; after that, I add a fix-up commit instead."
