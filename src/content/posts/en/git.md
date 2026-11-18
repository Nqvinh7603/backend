---
title: "Git: version control, the staging area, the object model and commit conventions"
description: "What version control is, Git's three areas, the object model (blobs, trees, commits), Conventional Commits, commit hygiene, and everyday undo with restore and amend."
date: 2026-11-17
area: devops-tooling
level: junior
kind: concept
series: backend-fundamentals
tags: [staging-area, object-model, conventional-commits, commit-hygiene, git-amend]
---

> **Git** series: **1. Commits and the object model** · [2. Remotes, tags and backups](/en/posts/git-remote-tag-va-backup) · [3. Branching, merge, rebase and PRs](/en/posts/git-branching-merge-rebase)

Say you want to keep a "photo" of your application's code at different points in time. The naive approach is to copy the whole project folder: `project-v1`, `project-v2`, `project-final`, `project-final-really`... You quickly run into two problems. It **wastes space**, because every copy is a full copy, and it is **impossible to manage**: which copy changed what, who changed it, how do you compare two of them, how do you go back? The moment a second person starts editing the same code, the whole thing falls apart.

That is the problem **version control** solves, and Git is the de facto tool for it.

This first part covers the foundations on your own machine: what Git is, the three areas (working directory, staging, repository), how Git stores data internally, how to write decent commits, and everyday undo. Remotes, cloning, the daily push habit and release tags are in [part 2](/en/posts/git-remote-tag-va-backup). Team work with branches, merges, rebases, conflicts, the reflog and pull requests is in [part 3](/en/posts/git-branching-merge-rebase).

## 1. Version control and Git

A **version control system (VCS)** is software that tracks and manages changes to a set of files over time. It lets you:

- Save and label versions (tags, releases).
- Look at the code as it was at any earlier version.
- Compare (diff) two versions.
- Undo changes.
- Find out who changed a line, when, and why (`git blame`, commit messages).

There are two families:

:::tradeoff[Centralized vs distributed version control]{level=junior}
| | Centralized | Distributed |
| --- | --- | --- |
| Examples | Subversion (SVN), CVS, Perforce | Git, Mercurial |
| Where history lives | Only on the server | Every clone has the full history |
| Working offline | Barely | Commit, branch, log and diff all work offline |
| Branches | Expensive, used sparingly | Cheap (just a pointer), used all the time |
:::

**Git** is the most widely used distributed VCS. It gives you three things: change tracking, version management, and a simple way for many developers to work on one codebase.

### Repository

A **repository (repo)** stores the code together with its full change history. Usually one repo maps to one application or project (the exception is a *monorepo*, which holds many services in a single repo, as Google and Meta do).

```bash
mkdir booking-service && cd booking-service
git init            # creates the .git directory, which IS the repo
git init -b main    # name the default branch main (Git >= 2.28)
```

Everything Git knows lives in `.git`. Delete it and the history is gone, although your current files stay.

## 2. The commit workflow: Git's three areas

"Save" in your editor writes one file to disk. A **commit** is different: it bundles changes across many files into a point in history with an author, a timestamp and an explanation.

The catch: by the time you commit, you may have touched a dozen files and no longer remember which change belongs where. Git's answer is an intermediate area called the **staging area** (also known as the *index*). While you work, you move finished changes into it, then commit exactly what is staged.

```mermaid
flowchart LR
  WD[Working directory<br/>files on disk] -- git add --> SA[Staging area<br/>index]
  SA -- git commit --> REPO[(Repository<br/>chain of commits)]
  REPO -- git restore / git switch --> WD
  SA -->|"git restore --staged"| WD
```

- **Working directory**: the files and folders you see and edit.
- **Staging area**: the draft of your next commit.
- **Repository**: the chain of commits. Each `git commit` appends a new one.

```bash
git status                 # what's modified, what's staged, what's untracked
git add src/Hotel.java     # stage one file
git add .                  # stage everything under the current directory
git add -p                 # stage hunk by hunk: a senior favourite for clean commits
git diff                   # working directory vs staging
git diff --staged          # staging vs last commit (what you're about to commit)
git commit -m "feat(hotel): add search by city"
git log --oneline --graph --decorate
```

Every commit has a **hash** (a 40-character SHA-1 such as `a1b2c3d...`; Git is gradually adding SHA-256 support). The hash is computed from the commit's content, so changing a single byte gives you a different hash.

:::pitfall[`git add .` makes it easy to stage junk]{level=junior}
`git add .` is convenient but makes it easy to stage junk (logs, `.env`, build output). Add a `.gitignore` in the very first commit and read `git status` before every commit.
:::

## 3. Under the hood: the object model

The slides skip this, but it's what explains *why* Git behaves the way it does, and it's a classic senior interview question.

At its core Git is a **content-addressable store**: a key-value database where the key is the hash of the content and the value is the compressed content. There are four object types:

| Object | Holds |
| --- | --- |
| **blob** | The contents of a file (no file name) |
| **tree** | A list of `name → blob/tree` entries with modes, i.e. a directory |
| **commit** | A pointer to a root tree + parent commits (0, 1 or more) + author, committer, timestamps, message |
| **tag** (annotated) | A pointer to another object, with a tagger, a message and an optional GPG signature |

```mermaid
flowchart TB
  C2[commit c2<br/>feat: add room] --> C1[commit c1<br/>init]
  C2 --> T2[tree /]
  T2 --> B1[blob README.md]
  T2 --> T3[tree src/]
  T3 --> B2[blob Hotel.java]
  T3 --> B3[blob Room.java]
  C1 --> T1[tree /]
  T1 --> B1
  MAIN([refs/heads/main]) --> C2
  HEAD([HEAD]) --> MAIN
```

What follows from this:

- **A commit is a snapshot, not a diff.** Each commit points to the whole tree. It doesn't double your disk usage, because unchanged files reuse the exact same blob (same content, same hash). Later, Git also packs objects into *packfiles* using delta compression.
- **History is immutable.** A commit's hash depends on its parent's hash. "Editing" an old commit (amend, rebase) really *creates a new commit* with a new hash. The old one stays around until garbage collection.
- **A branch is a tiny file holding a hash.** `refs/heads/main` is a 41-byte text file, so creating a branch costs almost nothing.
- **HEAD** points to the current branch (or directly at a commit, which is the *detached HEAD* state).

See for yourself:

```bash
echo "hello" | git hash-object --stdin   # prints the blob hash
git cat-file -t HEAD                     # commit
git cat-file -p HEAD                     # shows tree, parent, author...
git cat-file -p HEAD^{tree}              # lists the root directory
cat .git/HEAD                            # ref: refs/heads/main
cat .git/refs/heads/main                 # a hash
```

## 4. Commit conventions and commit hygiene

The slides introduce **Conventional Commits**:

```text
<type>[optional scope]: <description>

[optional body]

[optional footer(s)]
```

- **type**: the kind of change.
- **scope**: the area or domain affected (`user`, `booking`, `payment`).
- **description**: a short summary of the change.

| type | Use it for |
| --- | --- |
| `feat` | A new user-facing feature |
| `fix` | A bug fix |
| `refactor` | Restructuring code **without changing behaviour** |
| `perf` | Performance improvements |
| `style` | Formatting, whitespace, semicolons: no logic change |
| `test` | Adding or fixing tests |
| `docs` | Documentation |
| `build` / `ci` | Build tooling, dependencies, pipelines |
| `chore` | Other housekeeping (cleanup, config) |

My own examples:

```text
feat(booking): reject bookings with checkout before checkin
fix(hotel): return 404 instead of 500 when hotel id is unknown
refactor(search): extract price calculation into PricingService
feat(api)!: rename /hotels/search to /hotels

BREAKING CHANGE: clients must call GET /api/v1/hotels with query params.
```

:::pitfall[Formatting changes are `style`, not `refactor`]{level=junior}
A small correction to the slides: in the Conventional Commits spec, pure *formatting* changes are `style`, while `refactor` means restructuring without a behaviour change. There are also `perf`, `test`, `build` and `ci`. A `!` or a `BREAKING CHANGE:` footer flags an incompatible change, and tools like semantic-release use it to bump the major version.
:::

**Commit hygiene**: what a senior notices when reading someone's history.

1. **One commit, one idea.** Don't mix "fix the bug" with "rename a variable everywhere". Use `git add -p` to split.
2. **Every commit builds and passes tests.** That's what makes `git bisect` usable.
3. **Imperative subject line, roughly 72 characters max**: "add", not "added" or "adding".
4. **The body explains *why***. The diff already shows *what*.
5. **Never commit secrets.** If one gets pushed, treat it as leaked: rotate it first, then worry about scrubbing history (`git filter-repo`).
6. Clean up "wip" and "fix typo" commits **before** opening the PR (interactive rebase or squash), not after it's merged.

## 5. Everyday undo: restore and amend

The undo commands you use daily, before pushing:

```bash
git restore src/Hotel.java            # discard unstaged changes to the file (gone for good, be careful)
git restore --staged src/Hotel.java   # unstage the file; the changes stay in the working directory
git commit --amend                    # fix the last commit: add a forgotten file, reword the message
git commit --amend --no-edit          # fold the staged changes into the last commit, keep the message
```

`--amend` creates a **new** commit that replaces the last one (new hash, exactly as the object model in section 3 predicts), so only use it on commits you haven't pushed. Once pushed, add a follow-up commit instead.

## Exercises

### Exercise 1 (my own): Verify the object model yourself

**Task:** Show with commands that (a) a commit is a snapshot, yet an unchanged file isn't stored a second time, and (b) a branch is just a file holding a hash.

**Solution:**

```bash
git init -b main objects-lab && cd objects-lab
echo "hello" > a.txt && echo "world" > b.txt
git add . && git commit -qm "first"
echo "world v2" > b.txt
git commit -qam "second"

git rev-parse HEAD:a.txt HEAD~1:a.txt     # two IDENTICAL hashes: a.txt didn't change, so one blob is reused
git rev-parse HEAD:b.txt HEAD~1:b.txt     # two DIFFERENT hashes: b.txt changed, so there is a new blob
git cat-file -p HEAD                      # tree + parent + author: a commit points to a whole tree, not a diff
cat .git/refs/heads/main                  # same hash as the next command prints
git rev-parse HEAD
git count-objects -v                      # count: 7
```

Result: two commits produce just 7 objects: 3 blobs (`hello`, `world`, `world v2`), 2 trees and 2 commits. `a.txt` appears in both snapshots but has a single blob, because the same content means the same hash. That's why "commits are snapshots" doesn't double the size of the repo.

## Interview questions

### Junior

:::interview[What does `git commit --amend` do, and when shouldn't you use it?]{level=junior}
It replaces the last commit with a **new** one containing whatever is staged plus the (optionally edited) message. Since a commit's hash depends on its content, amending always changes the hash. Don't amend a commit you've already pushed to a branch other people use: your history and the remote's diverge, you have to force push, and everyone else ends up out of sync. Once it's pushed, add a fix-up commit instead.
:::

:::interview[What's the difference between Git and GitHub?]{level=junior}
Git is a distributed version control tool that runs on your machine. GitHub is a hosted service for Git repos that adds pull requests, issues, CI (Actions) and access control. You can use Git without GitHub (GitLab, Bitbucket, or a self-hosted server).
:::

:::interview[What is the staging area for?]{level=junior}
It's the draft of your next commit. It lets you pick exactly which changes go into a commit, down to individual hunks with `git add -p`, so one messy editing session can still become several focused commits.
:::

### Mid

:::interview[Does a commit store a snapshot or a diff? Then why doesn't the repo blow up in size?]{level=mid}
A snapshot: each commit points to a root tree describing the whole directory. But Git is content-addressable, so an unchanged file has the same hash and the new commit reuses the existing blob; only changed files produce new blobs. Later, `git gc` packs objects into packfiles with delta compression between similar versions. Diffs aren't stored at all; they're computed when you run `git diff` or `git log -p`.
:::

:::interview[What do Conventional Commits give you beyond a readable history?]{level=mid}
Structured messages are machine-readable: semantic-release or release-please work out the next version (`fix` bumps the patch, `feat` the minor, `!` or `BREAKING CHANGE` the major) and generate the changelog, and filtering history by type or scope is trivial. You can enforce the convention with commitlint in a hook or in CI. Combined with "one commit, one idea", reverts and bisects get more precise too.
:::

### Senior

:::interview[Explain Git's object model. What is a branch, really?]{level=senior}
Git is a content-addressable store with four object types: blob (file contents), tree (a directory mapping names to blobs and trees), commit (a root tree, parent commits and metadata) and annotated tag. Each object is identified by the hash of its content. A commit is a snapshot of the whole tree, and unchanged files reuse existing blobs. A branch is just a ref, a file containing the hash of the tip commit, and HEAD points to the current branch. Because a commit's hash includes its parent's, rewriting history always produces new commits.
:::

:::interview[An API key was pushed to main. What do you do?]{level=senior}
Assume it's leaked and rotate or revoke it immediately. That's the most important step, because clones, forks and CI caches may already have it. Then remove it from the code and move it to a secret manager or environment variable. If you also need it out of history, use `git filter-repo` or BFG, coordinate a force push with the whole team, and ask the host (GitHub) to purge cached views. Prevent it next time with secret scanning, a pre-commit hook (gitleaks) and `.gitignore` entries for `.env` files.
:::

## Useful phrases for interviews

- "I use git add -p to stage hunk by hunk, so each commit tells one story."
- "Under the hood, a commit is a snapshot of the entire tree, and a branch is just a pointer to a commit."
- "I try to keep each commit focused on one change so the history stays bisectable."
- "When a secret leaks, rotating it comes first. Cleaning the history is secondary."
- "Conventional commit messages let semantic-release work out the next version and the changelog for us."
- "Commit subjects go in the imperative mood, like 'add retry to the payment client', and the body explains why."
- "I only amend commits I haven't pushed yet; after that, I add a fix-up commit instead."

---

*Notes based on the Fundamentals of Backend course (Ronin Engineer) and the Hỏi Dân IT Java Core material, plus my own research, rewritten in my own words.*
