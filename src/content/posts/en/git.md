---
title: "Git: commits are snapshots, the staging area and the object model"
description: "Why a focused commit decides whether you can revert, bisect and review: Git's three areas, the object model (blobs, trees, commits), Conventional Commits, everyday undo with restore and amend, and how to review commits made by an AI agent."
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
```mermaid
flowchart TD
  W["Working directory"] -->|"git add"| S["Staging area"]
  S -->|"git commit"| C["Commit = snapshot"]
  C --> T["tree, blob by hash"]
  B["Branch = file holding a hash"] --> C
```

- Git is a distributed VCS: every clone has the full history; commit, log and diff work offline.
- The **staging area** is a draft of the next commit: pick exactly which changes belong together, down to hunks with `git add -p`.
- A commit is a **snapshot** of the whole tree; unchanged files reuse the old blob because the same content has the same hash.
- A branch is just a pointer; amend and rebase create **new** commits, so only amend what you haven't pushed.
- One idea per commit, messages as `type(scope): description`; pushed a secret, **rotate it now**, clean history later.

**Read on if:** you let an AI agent commit for you, or once couldn't revert a bug because it shared a commit with 300 lines of formatting.
:::

::::sheet
### Git is a distributed VCS
A **VCS** (version control system) tracks how files change over time. Git is **distributed**: every clone has the full history in its `.git` folder.

| | Centralized (SVN) | Distributed (Git) |
| --- | --- | --- |
| History lives | Only on the server | On every machine |
| Offline work | Barely | Commit, log, diff |
| Branches | Costly, rare | Cheap, constant |

### Git's three areas
Edit files in the **working directory**, pick changes with `git add` into the **staging area** (the draft of the next commit), then `git commit` seals them as a point in the **repository**.

```mermaid
flowchart TD
  W["Working directory"] -->|git add| S["Staging area"]
  S -->|git commit| R["Repository (.git)"]
  S -->|"git restore --staged"| W
```

### The object model inside
Git is a **content-addressed** key-value store: the key is the hash of the content. A commit is a **snapshot** of the whole tree, not a diff; unchanged files reuse the same blob.

- **blob**: one file's content, no name
- **tree**: a directory, `name → blob/tree`
- **commit**: root tree, parent commits, author, message
- **branch**: a file holding a hash; HEAD points to it

### Conventional Commits
Messages shaped `type(scope): description` are readable by people and tools; tools compute the next version and the changelog. One idea per commit, builds, passes tests.

```text
feat(search): filter hotels by price
fix(booking): reject end date before start
style: reformat with google-java-format
feat(api)!: drop v1 endpoints
```

### Undoing things the same day
History is **immutable**: amend creates a **new** commit with a new hash. Before pushing, fix freely; after pushing, add a fix-up commit.

- `git restore file`: drop unstaged changes, gone for good
- `git restore --staged file`: unstage, keep the changes
- `git commit --amend`: rewrite the last commit
- Pushed a secret: rotate the key first

### Remember
- Every clone has the full history.
- A commit is a snapshot; same content, same hash.
- A branch is just a file holding a hash.
- Only amend commits you haven't pushed.
### Interview points
- Snapshot or diff? → Snapshot; unchanged files reuse the old blob.
- What's the staging area for? → Choosing exactly which changes go in.
- Pushed an API key? → Treat it as leaked, rotate now, clean history later.
### Common mistakes
- `git add .` staging junk files or files with secrets.
- Calling a formatting change `refactor`; it's `style`.
- Amending a commit already pushed to a branch others use.
::::

## 1. The problem

An AI agent fixes a fee bug in **3 lines**, but its formatter changes 300 more lines across 14 files, and `git add .` picks up `.env` too. It commits "fix stuff" to `main`. Three days later you need to revert just the fee fix and can't separate it, and the payment gateway key has leaked.

## 2. Key idea

The unit for revert, bisect and review is **one commit**: mix two ideas and you can't undo one alone.

Git is a content-addressed key-value store. A **blob** is one file's content, a **tree** is a directory, a **commit** points to the root tree and its parent commit. The commit hash is computed from the tree, parents, author and message, so changing anything gives a new hash.

| Operation | Use when | Don't use when |
| --- | --- | --- |
| `git add -p` (stage hunks) | one edit contains two ideas | the change is already one idea |
| `git add .` | you just read `git status` and `.gitignore` is solid | you haven't checked `git status`, unknown files exist |
| `git commit --amend` | fixing the last commit **not yet pushed** | it's pushed to a branch others use |
| A separate `style` commit for the formatter | the formatter touched many lines | formatting is on the lines you changed |

### 2.1 How should messages look?

Follow **Conventional Commits**: `type(scope): description`. The spec defines only `feat` and `fix`; `style`, `refactor`, `perf`, `test` are common conventions (Angular, commitlint). A `!` or a `BREAKING CHANGE:` footer means a major bump.

- Subject in the imperative, about 72 characters: "add", not "added".
- The body explains **why**; the diff already shows what.

## 3. In practice

Read exactly what you're about to commit before committing; every other habit revolves around that.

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

IntelliJ and VS Code can stage individual lines too.

::::deep[The object model: check it yourself]
```bash
git init -b main lab && cd lab
echo "hello" > a.txt && echo "world" > b.txt
git add . && git commit -qm "first"
echo "world v2" > b.txt && git commit -qam "second"
git cat-file -p HEAD^{tree}     # a.txt points to the same blob as in the first commit
git ls-tree HEAD~1 a.txt        # same blob hash
cat .git/refs/heads/main        # a branch is one line holding a hash
```

- Unchanged files aren't stored twice: the repo doesn't grow with the number of commits.
- A branch holds one hash, so branches are nearly free; `HEAD` points to the current branch.
- Content addressing isn't unique to Git: Docker image layers use `sha256:` digests too.
::::

## 4. Working with AI

Agents write code fast but commit greedily: they stage everything that changed. You decide what belongs in one commit.

**Hand to AI:** drafting messages from `git diff --staged`, proposing how to split a pile of changes into a few commits.

**Check in AI-made commits:**

- [ ] `git diff --staged --name-only` has no `.env`, build output or logs.
- [ ] One idea per commit; formatter changes sit in their own `style` commit.
- [ ] The type matches the diff: a "refactor" that changes behaviour is wrong.
- [ ] The agent doesn't `--amend` or `push --force` pushed commits.
- [ ] Every commit builds and passes tests, so `git bisect` works.

## 5. Exercises

### Exercise 1: Review a "refactor only" commit

The agent says: "Refactored the fee code, no behaviour change." In `FeeCalculator.java`, `- if (subtotal >= 500_000)` became `+ if (subtotal > 500_000)`. Find the problems, show how to prove them, redo the commit.

```text
refactor(fee): clean up FeeCalculator

 .env                                     |   2 +
 src/main/java/fee/FeeCalculator.java     |  41 ++---
 src/main/java/fee/MemberDiscount.java    | 212 ++++++------
 src/test/java/fee/FeeCalculatorTest.java |   6 +-
```

::::deep[Solution to Exercise 1]
1. **`.env` was committed**: if pushed, treat it as leaked and rotate the key first. Not pushed: `git restore --staged .env` and add it to `.gitignore`.
2. **A behaviour change hidden in a "refactor"**: a cart of exactly 500,000 loses free shipping. Prove it with a boundary test at `subtotal = 500_000`; a modified old test is a sign the agent bent the test to fit the new code.
3. **212 lines in `MemberDiscount.java`** are almost certainly formatting: split into a `style` commit.

Redo: `git reset --soft HEAD~1` (not pushed), then `git add -p` into `style: ...`, `refactor(fee): ...` (old tests untouched), and if `>` was intended, `fix(fee): ...` with the reason.
::::

### Exercise 2: Read a leaked-key incident

At 10:02 the agent pushed a commit with `.env` holding the payment gateway key; you notice at 10:40. A colleague says "run `git filter-repo` to remove it from history, force push, done". What do you do in the first 15 minutes, and what's the root fix?

::::deep[Solution to Exercise 2]
- **15 minutes:** rotate the key (revoke the old one, issue a new one, update the secret store), review access logs for the old key since 10:02, notify whoever owns security. Rewriting history does **not** revoke the key: every clone, fork and CI cache since 10:02 still has the commit.
- **Afterwards:** `git filter-repo` is cleanup, not containment; ask everyone to re-clone.
- **Root fix:** `.env` in `.gitignore`, secrets from a secret manager, secret scanning in pre-commit and CI, agents can't push to shared branches.
::::

## Summary

- A commit is a snapshot; unchanged files reuse blobs by hash.
- A branch is a file holding a hash; amend and rebase create new commits.
- Amend only unpushed commits; once pushed, add a fixing commit.
- One idea per commit; read `git diff --staged` before committing.
- Pushed a secret: rotate now, clean history later.

Read more: [Part 2: Branching, merge, rebase and PRs](/en/posts/git-branching-merge-rebase).

## Useful phrases for interviews

- "I use git add -p to stage hunk by hunk, so each commit tells one story."
- "Under the hood, a commit is a snapshot of the entire tree, and a branch is just a pointer to a commit."
- "I try to keep each commit focused on one change so the history stays bisectable."
- "When a secret leaks, rotating it comes first. Cleaning the history is secondary."
- "Conventional commit messages let semantic-release work out the next version and the changelog for us."
- "Commit subjects go in the imperative mood, like 'add retry to the payment client', and the body explains why."
- "I only amend commits I haven't pushed yet; after that, I add a fix-up commit instead."
