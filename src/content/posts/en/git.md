---
title: "Git: commits are snapshots, the staging area and the object model"
description: "Why a focused commit decides whether you can revert, bisect and review: Git's three areas, the object model (blobs, trees, commits), Conventional Commits, everyday undo with restore and amend, and how to review commits made by an AI agent."
date: 2026-11-17
area: devops-tooling
level: junior
kind: concept
series: backend-fundamentals
tags: [staging-area, object-model, conventional-commits, commit-hygiene, git-amend]
---

> **Git** series: **1. Commits and the object model** · [2. Branching, merge, rebase and PRs](/en/posts/git-branching-merge-rebase)

:::summary
```mermaid
flowchart TD
  W["Working directory"] -->|git add| S["Staging area"]
  S -->|git commit| C["Commit = snapshot"]
  C --> T["trees, blobs by hash"]
  B["Branch = file holding a hash"] --> C
```

- Git is a distributed VCS: every clone has the full history, and commit, log and diff work offline.
- The staging area is the draft of a commit: you choose which changes go together, even hunk by hunk with `git add -p`.
- A commit is a **snapshot** of the whole tree; unchanged files reuse the old blob because same content means same hash.
- A branch is just a pointer; amend and rebase create **new** commits, so only amend unpushed ones.
- One idea per commit, message `type(scope): description`; pushed a secret? **Rotate it now**, scrub history later.

**Read on if:** you let an AI agent commit for you, or you once couldn't revert a bug because it shared a commit with 300 lines of formatting.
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

## 1. The real problem

An AI agent fixes a fee bug in 3 lines, but its formatter also touches 300 lines across 14 files, and `git add .` picks up `.env`. The commit "fix stuff" lands on `main`. Three days later you need to revert just the fee fix and can't separate it, and the payment gateway key has leaked.

## 2. Why commits must be focused

**Key idea:** history is only useful if it answers "who changed what, when, why, and how do we go back". Git answers with content-addressed snapshots, and the unit you revert, bisect and review is **one commit**.

```mermaid
flowchart TB
  MAIN(["refs/heads/main"]) --> C2["commit c2"]
  C2 --> C1["commit c1"]
  C2 --> T2["tree /"]
  C1 --> T1["tree /"]
  T2 --> B1["blob README.md"]
  T1 --> B1
  T2 --> B2["blob Fee.java (new)"]
```

| Consequence | Why | What it means for you |
| --- | --- | --- |
| A commit is a snapshot, not a diff | unchanged files point back at the same blob | the repo doesn't grow with each commit |
| History is immutable | a commit's hash comes from its tree, parent, author and message | amend and rebase create new commits with new hashes |
| Branches are nearly free | a branch holds just one hash | branch for every small task |
| Revert and bisect work per commit | tools see commits, not intentions | mix two ideas and you can't undo one alone |

Content addressing isn't unique to Git: Docker image layers use `sha256:` digests, and Mercurial is also a distributed history store. GitHub and GitLab just host the repo, with PRs and CI on top.

## 3. Mental model

**Key idea:** write each commit as a change someone else could revert on its own, read on its own, and where `git bisect` could stop.

| Operation | Use when | Don't use when |
| --- | --- | --- |
| `git add -p` (stage by hunk) | one edit holds two ideas: a bug fix and a rename | the change is already one idea |
| `git add .` | the repo has a good `.gitignore` and you just read `git status` | you haven't looked at `git status`, there are odd files |
| `git commit --amend` | fixing the last **unpushed** commit: forgotten file, wrong message | the commit is pushed to a branch others use |
| `git restore <file>` | discarding unstaged changes you're sure you don't need | you might want them: `git stash` or a temporary commit |
| Squash "wip" commits | before opening a PR | after merging into a shared branch |
| A separate `style` commit for the formatter | the formatter changed many lines | the formatting change sits on the lines you edited |

## 4. In practice

**Key idea:** reread exactly what you're about to commit before committing; every other habit revolves around that.

```bash
git status                     # what's modified, staged, untracked
git add -p                     # pick hunks: only the fee fix
git diff --staged              # read exactly what goes into the commit
git commit -m "fix(fee): apply member discount before express surcharge"
git add -p && git commit -m "style: reformat with google-java-format"
git restore --staged .env      # staged by mistake: unstage, file stays
git commit --amend --no-edit   # fold staged changes into the last commit (unpushed)
git log --oneline --graph --decorate
```

Messages follow [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/): `type(scope): description`. The spec only defines `feat` and `fix`; `style`, `refactor`, `perf`, `test`… are the Angular convention that commitlint recommends. A `!` or a `BREAKING CHANGE:` footer maps to a major bump. Other tools: Mercurial has `hg commit -i`, similar to `add -p`; IDEs (IntelliJ, VS Code) stage line by line.

::::deep[Version control, centralized vs distributed, the repository]
A version control system (VCS) tracks changes to a set of files over time. Copying the project folder to `project-v1`, `project-final`, `project-final-really`... wastes space and tells you nothing about who changed what or how to go back; add a second developer and it collapses.

A VCS lets you save and label versions (tags, releases), look at older code, diff and undo changes, and find out who changed a line, when and why (`git blame`, commit messages).

:::tradeoff[Centralized vs distributed version control]{level=junior}
| | Centralized | Distributed |
| --- | --- | --- |
| Examples | Subversion (SVN), CVS, Perforce | Git, Mercurial |
| Where history lives | Only on the server | Every clone has the full history |
| Working offline | Barely | Commit, branch, log and diff all work offline |
| Branches | Expensive, used sparingly | Cheap (just a pointer), used all the time |
:::

A repository (repo) is the code plus its full history, stored in the `.git` directory. Delete `.git` and the history is gone, although your current files stay. Usually one repo maps to one application. The exception is a *monorepo*: many services in a single repo, as Google and Meta do.

```bash
mkdir booking-service && cd booking-service
git init            # creates the .git directory, which IS the repo
git init -b main    # name the default branch main (Git >= 2.28)
```

Without `-b` and without `init.defaultBranch`, Git 2.x still names the first branch `master`; Git 3.0 plans to switch to `main` (no release date yet, see References).
::::

::::deep[Git's three areas: diagram and full commands]
You edit files in the working directory, pick which changes go into the commit with `git add` (moving them to the staging area), then `git commit` packages exactly what is staged into a point in history.

Unlike "Save", a **commit** bundles changes across many files with an author, a timestamp and an explanation. The **staging area** (*index*) is the draft of your next commit: you move finished changes into it as you work.

```mermaid
flowchart LR
  WD[Working directory<br/>files on disk] -- git add --> SA[Staging area<br/>index]
  SA -- git commit --> REPO[(Repository<br/>chain of commits)]
  REPO -- git restore / git switch --> WD
  SA -->|"git restore --staged"| WD
```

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

Every commit has a **hash** computed from the content: change one byte and the hash changes. The default is a 40-hex-character SHA-1 such as `a1b2c3d...`. Git already supports SHA-256 repos (64 characters) via `git init --object-format=sha256`, and Git 3.0 plans to make SHA-256 the default for new repos; as of Git 2.56 (the version I checked, November 2026) the default is still SHA-1.

:::pitfall[`git add .` makes it easy to stage junk]{level=junior}
`git add .` makes it easy to stage logs, `.env` or build output. Add a `.gitignore` in the very first commit and read `git status` before every commit.
:::
::::

::::deep[The object model: four object types and their consequences]
Git is a content-addressable store (a key-value store where the key is the hash of the content and the value is the compressed content). A commit points to a tree (a directory), a tree points to blobs (file contents), and a branch is just a pointer to a commit. A classic senior interview question.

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

| Consequence | Why |
| --- | --- |
| **A commit is a snapshot, not a diff** | Unchanged files reuse the same blob, so the repo doesn't balloon; Git also packs objects into *packfiles* with deltas |
| **History is immutable** | A commit's hash depends on its parent's; amend and rebase *create new commits*, the old ones stay until garbage collection |
| **Branches are nearly free** | With the default `files` ref backend and SHA-1, `refs/heads/main` is a 41-byte text file holding a hash. Git 2.45 added the `reftable` backend (`git init --ref-format=reftable`), which stores refs in binary files; Git 3.0 plans to make it the default |
| **HEAD** | Points to the current branch, or directly at a commit (*detached HEAD*) |

Commands to inspect the object model:

```bash
echo "hello" | git hash-object --stdin   # prints the blob hash
git cat-file -t HEAD                     # commit
git cat-file -p HEAD                     # shows tree, parent, author...
git cat-file -p HEAD^{tree}              # lists the root directory
cat .git/HEAD                            # ref: refs/heads/main
cat .git/refs/heads/main                 # a hash
```

**Picture it:** Git is a photo archive numbered by content. Duplicate photos are stored once, and a branch is a sticky note saying "the latest photo is number X".
::::

::::deep[Conventional Commits: syntax, type table and examples]
```text
<type>[optional scope]: <description>

[optional body]

[optional footer(s)]
```

**type** is the kind of change (`feat`, `fix`, `refactor`...), **scope** is the domain affected (`user`, `booking`, `payment`), and **description** is a short summary. Tools such as semantic-release read messages to work out the version and generate the changelog.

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
style: reformat with google-java-format
feat(api)!: rename /hotels/search to /hotels

BREAKING CHANGE: clients must call GET /api/v1/hotels with query params.
```

:::pitfall[Formatting changes are `style`, not `refactor`]{level=junior}
In the Angular convention (recommended by commitlint; the Conventional Commits spec itself only defines `feat` and `fix`), pure *formatting* changes are `style`; `refactor` means restructuring without a behaviour change. There are also `perf`, `test`, `build` and `ci`. A `!` or a `BREAKING CHANGE:` footer flags an incompatible change; semantic-release uses it to bump the major version.
:::
::::

::::deep[Commit hygiene a senior notices when reading history]
| Rule | Detail |
| --- | --- |
| **One commit, one idea** | Don't mix "fix the bug" with "rename a variable everywhere"; split with `git add -p` |
| **Every commit builds and passes tests** | So `git bisect` (halving history to find the breaking commit) works |
| **Imperative subject, roughly 72 characters max** | "add", not "added" or "adding" |
| **The body explains *why*** | The diff already shows *what* |
| **Never commit secrets** | Once pushed it's leaked: rotate first, then scrub history (`git filter-repo`) |
| **Clean up "wip", "fix typo" before the PR** | Interactive rebase or squash, not after merging |
::::

::::deep[Everyday undo: restore and amend]
Before pushing, `git restore` discards or unstages changes and `git commit --amend` fixes the last commit. Once pushed, add a follow-up commit instead of amending.

```bash
git restore src/Hotel.java            # discard unstaged changes to the file (gone for good, be careful)
git restore --staged src/Hotel.java   # unstage the file; the changes stay in the working directory
git commit --amend                    # fix the last commit: add a forgotten file, reword the message
git commit --amend --no-edit          # fold the staged changes into the last commit, keep the message
```

`--amend` creates a **new** commit that replaces the last one (new hash, exactly as the object model predicts). `git restore` and `git switch` arrived in Git 2.23 and lost their "experimental" label in Git 2.51; `git checkout` stays.
::::

::::deep[Hands-on: verify the object model yourself]
**Task:** Show with commands that (a) a commit is a snapshot, yet an unchanged file isn't stored a second time, and (b) a branch is just a file holding a hash.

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

Result: two commits produce just 7 objects: 3 blobs (`hello`, `world`, `world v2`), 2 trees and 2 commits. `a.txt` appears in both snapshots but has a single blob, because the same content means the same hash. That's why "commits are snapshots" doesn't double the size of the repo. (`cat .git/refs/heads/main` only works with the default `files` backend.)
::::

::::deep[References]
Checked November 2026:

- [Git 2.28 release notes](https://github.com/git/git/blob/master/Documentation/RelNotes/2.28.0.adoc): the first branch name becomes configurable (`init.defaultBranch`, `git init -b`).
- [Git 2.23 release notes](https://github.com/git/git/blob/master/Documentation/RelNotes/2.23.0.adoc) (`git switch` and `git restore` introduced) and [Git 2.51 release notes](https://github.com/git/git/blob/master/Documentation/RelNotes/2.51.0.adoc) ("no longer experimental").
- [Git 2.45 release notes](https://github.com/git/git/blob/master/Documentation/RelNotes/2.45.0.adoc): the `reftable` backend, `git init --ref-format=reftable`.
- [git-scm: BreakingChanges](https://git-scm.com/docs/BreakingChanges): Git 3.0 plans SHA-256, `reftable` and `main` as defaults; "no planned release date". The `git` 2.56 I ran still creates `sha1`, `files` repos.
- [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/): only `feat` and `fix` carry meaning in the spec; other types follow `@commitlint/config-conventional` (Angular); `BREAKING CHANGE` maps to MAJOR.
::::

## 5. Working with AI

**Key idea:** agents write code fast but commit greedily: they stage everything that changed. You keep the call on what belongs in one commit.

**Hand to the AI:** drafting a message from `git diff --staged`, proposing how to split a pile of changes into commits, explaining `git cat-file -p` output or a tangled `git log --graph`.

**Check in commits the AI makes:**

- [ ] `git diff --staged --name-only` has no `.env`, build output or logs; the repo's `.gitignore` covers them.
- [ ] One idea per commit: formatter changes sit in their own `style` commit.
- [ ] The type matches the diff: a "refactor" that changes behaviour is wrong; a public API change carries `!` or `BREAKING CHANGE:`.
- [ ] The body says **why**, it doesn't retell the diff.
- [ ] The agent didn't `--amend` or `push --force` pushed commits.
- [ ] Every commit builds and passes tests (so `git bisect` works).

**Sample prompt:**

```text
Here is the output of `git diff --staged`. Propose how to split it into commits, one idea each.
For each commit: the list of hunks, a Conventional Commits message (type(scope): description),
and a 1–2 sentence body explaining WHY. Put formatting changes in a separate style commit.
If a file looks like a secret or build output, stop and tell me; don't commit it.
Don't run any git command; only propose.
```

## 6. Exercises for the AI era

**Key idea:** practise reading commits, not typing commands.

### Exercise 1: Review the agent's "refactor only" commit

The agent reports: "Refactored the fee code for readability, no behaviour change." Its commit:

```text
refactor(fee): clean up FeeCalculator

 .env                                   |   2 +
 src/main/java/fee/FeeCalculator.java   |  41 ++---
 src/main/java/fee/MemberDiscount.java  | 212 ++++++------
 src/test/java/fee/FeeCalculatorTest.java |  6 +-
```

In `FeeCalculator.java`, `- if (subtotal >= 500_000)` became `+ if (subtotal > 500_000)`. Find the problems, say how you'd prove them, and redo the commit.

::::deep[Solution to Exercise 1]
1. **`.env` was committed**: if pushed, treat it as leaked: rotate the key first, then remove it from history. If not pushed: `git restore --staged .env` and add `.env` to `.gitignore`.
2. **A behaviour change hidden in a "refactor"**: `>=` to `>` means a cart of exactly 500,000 loses free shipping. Prove it with a boundary test at `subtotal = 500_000`; the edited old test (`FeeCalculatorTest.java | 6 +-`) hints that the agent bent the test to fit the new code.
3. **212 lines in `MemberDiscount.java`** are almost certainly formatting: move them to their own `style` commit.

Redo: `git reset --soft HEAD~1` (unpushed), then `git add -p` into three commits: `style: reformat fee package`, `refactor(fee): …` (truly behaviour-preserving, old tests untouched), and, if `>` is intentional, `fix(fee): …` with the reason in the body.
::::

### Exercise 2: Pick a message from three suggestions

The diff renames `GET /hotels/search` to `GET /hotels` and removes the old path. The AI suggests: (a) `refactor(api): rename search endpoint`; (b) `feat(api)!: rename /hotels/search to /hotels` with the footer `BREAKING CHANGE: clients must call GET /api/v1/hotels with query params.`; (c) `chore: update api`. Pick one and reject the others with reasons.

::::deep[Solution to Exercise 2]
Pick (b). Clients calling the old path will get 404, so this is a breaking change: `!` and the `BREAKING CHANGE:` footer make semantic-release bump the major and put the migration note in the changelog. (a) is wrong because `refactor` means no externally visible behaviour change. (c) says nothing, and `chore` makes tools skip the change when computing the version.
::::

### Exercise 3: Read an incident: a leaked key

At 10:02 an agent pushes a commit containing `.env` with the payment gateway key to an internal repo; at 10:40 you notice. A colleague suggests "run `git filter-repo` to drop the file from history, force push, done". Write what to do in the first 15 minutes and the root fix.

::::deep[Solution to Exercise 3]
**First 15 minutes:** rotate the key at the payment gateway (revoke the old one, issue a new one, update the secret store), check the old key's access logs since 10:02, tell whoever owns security. Rewriting history does **not** revoke the key: every clone, fork and CI cache since 10:02 still holds the old commit.

**Then:** `git filter-repo` removes the file from history and everyone re-clones; that's cleanup, not containment.

**Root fix:** `.env` in `.gitignore`, secrets from a secret manager instead of a file in the repo, a secret scan in pre-commit and CI, and agents not allowed to push to shared branches on their own.
::::

## Remember

- [ ] Git's three areas and the commands between them: `add`, `commit`, `restore`, `restore --staged`.
- [ ] A commit is a snapshot yet the repo doesn't double, because blobs are reused by hash.
- [ ] A branch is a file holding a hash, HEAD points at a branch; amend/rebase change hashes.
- [ ] Amend only unpushed commits; once pushed, add a fixing commit.
- [ ] Messages follow `type(scope): description`; formatting is `style`.
- [ ] Pushed a secret: rotate it now, scrub history later.
- [ ] Read the agent's `git diff --staged` before it commits; split formatting, refactoring and behaviour changes.

## Useful phrases for interviews

- "I use git add -p to stage hunk by hunk, so each commit tells one story."
- "Under the hood, a commit is a snapshot of the entire tree, and a branch is just a pointer to a commit."
- "I try to keep each commit focused on one change so the history stays bisectable."
- "When a secret leaks, rotating it comes first. Cleaning the history is secondary."
- "Conventional commit messages let semantic-release work out the next version and the changelog for us."
- "Commit subjects go in the imperative mood, like 'add retry to the payment client', and the body explains why."
- "I only amend commits I haven't pushed yet; after that, I add a fix-up commit instead."

