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

The bug in the delivery fee takes 3 lines to fix. When the files are saved, the formatter also rearranges 300 lines in 14 files. The AI agent writing the code with you types `git add .`, which picks up the `.env` file with the payment gateway key, and commits to `main` with the message "fix stuff".

Three days later the new fee turns out to be wrong and has to be undone quickly. Git has `git revert` for that, but it undoes a whole commit. To drop 3 lines you would have to drop the other 300 as well. And anyone who can read the repo has already seen the key.

Let's redo it from the moment the 3 lines were fixed.

## Choosing changes for each commit with git add -p

A commit is a saved point in the life of your code. Between editing a file and making a commit, Git has a stop in the middle called the staging area, which works as a draft of the next commit. `git add` puts changes into the draft, and `git commit` turns the draft into a saved point.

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

`git add -p` shows you each changed piece and asks whether to take it, and you answer `y` or `n`. That way the 3-line fix becomes one commit and the 300 lines of formatting become another. Three days later you only `git revert` the first one.

If you pick up just one habit, make it `git diff --staged`. It shows exactly what is about to be committed, and that is where `.env` would have turned up. It matters even more when an agent commits for you, because agents tend to take every file that changed. List `.env` in the `.gitignore` file from the start, and `git add .` will skip it too.

## Writing commit messages with Conventional Commits

The message "fix stuff" doesn't tell later readers what the commit fixed. Many teams follow Conventional Commits, `type(scope): description`, like the two commits above. The ones you will see most are `feat` for a new feature, `fix` for a bug fix, `style` when only the layout of the code changed, and `refactor` when the code was rewritten but the program behaves as before. Put a `!` before the colon when the change breaks code that others already use.

Keep the first line to about 72 characters and start it with a plain verb such as "add" or "remove". If there is more to say, leave a blank line and write the reason. The diff already shows what changed, but others only know the reason if you write it down.

## Looking at the blobs, tree and hash inside a commit

Many people think a commit stores the difference between two versions. Try it with a small repo of two files, committing twice and changing only `b.txt` the second time:

```bash
git init -b main lab && cd lab
echo "hello" > a.txt && echo "world" > b.txt
git add . && git commit -qm "first"
echo "world v2" > b.txt && git commit -qam "second"
git ls-tree HEAD~1               # first commit:   a.txt ce01362…  b.txt cc628cc…
git ls-tree HEAD                 # second commit:  a.txt ce01362…  b.txt bfb3e77…
cat .git/refs/heads/main         # a branch is one line holding a hash
```

The second commit still lists both files. It is a snapshot of the whole folder. `ce01362` is a code calculated from the content of the file itself, called a hash. `a.txt` didn't change, so its hash is the same and Git reuses the copy it already has, with no extra space.

```mermaid
flowchart TD
  W["Working directory"] -->|"git add"| S["Staging area"]
  S -->|"git commit"| C["Commit = snapshot"]
  C --> T["tree, blob by hash"]
  B["Branch = file holding a hash"] --> C
```

In the picture, a blob is the content of one file and a tree is the list of file names in one folder. The commit has a hash of its own, calculated from the tree, the commit before it, the author and the message. Change any of those and you get a different hash, which means a different commit. A branch is just a name pointing to a commit, so creating one costs almost nothing.

## Undoing with git commit --amend and git restore

`git commit --amend` adds more changes to the last commit. From what we just saw, it really makes a new commit that takes the old one's place. If you haven't pushed, go ahead. If you have pushed to a branch other people work on, they still have the old commit and you no longer match, so add a follow-up commit instead.

`git restore <file>` throws away edits you haven't run `git add` on, and they are gone for good. With `--staged` it only takes the file out of the draft and leaves your edits alone.

A key that has been pushed counts as leaked. Go to whoever issued it, revoke it and get a new one, and only then think about removing it from the history.

This is enough when you work alone. Once other people join, you need [branches, merge and rebase](https://steelreed.com/en/posts/git-branching-merge-rebase/).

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
