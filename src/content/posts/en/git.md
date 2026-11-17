---
title: "Git: from your first commit to how seniors handle history"
description: "Version control, the staging area, Git's object model, branching, merge vs rebase, conflict resolution, reflog recovery and the code review flow."
date: 2026-11-17
area: devops-tooling
level: junior
kind: concept
series: backend-fundamentals
tags: [staging-area, merge-vs-rebase, merge-conflict, reflog, branching-strategy, conventional-commits]
---

Say you want to keep a "photo" of your application's code at different points in time. The naive approach is to copy the whole project folder: `project-v1`, `project-v2`, `project-final`, `project-final-really`... You quickly run into two problems. It **wastes space**, because every copy is a full copy, and it is **impossible to manage**: which copy changed what, who changed it, how do you compare two of them, how do you go back? The moment a second person starts editing the same code, the whole thing falls apart.

That is the problem **version control** solves, and Git is the de facto tool for it.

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

## 5. GitHub and remotes

A repo that only lives on your laptop dies with your laptop, and nobody else can see it. You need a safe copy somewhere else: a **remote**. **GitHub** is a platform for hosting and sharing Git repos (others: GitLab, Bitbucket, Gitea). Keep the distinction clear: Git is the tool, GitHub is a service.

```bash
# 1. Create an empty repo on GitHub (web UI, or: gh repo create booking-service --private)
# 2. Add the remote
git remote add origin git@github.com:<user>/booking-service.git
git remote -v
# 3. Push the branch; -u lets you just type "git push" next time
git push -u origin main
# Get other people's changes
git fetch origin            # download only, your branches are untouched
git pull --rebase origin main
```

:::pitfall[The default branch may be `main`, not `master`]{level=junior}
The slides use `git push origin master`. Since around 2020, GitHub and many organisations default to `main`, so check which name your repo uses.
:::

`git pull` is `git fetch` followed by `git merge` (or `rebase` if `pull.rebase=true`). Seniors often `fetch` first to see what's new, then decide how to integrate it.

## 6. Branching

The scenario from the slides: Dev A builds the Hotel feature, Dev B builds the Room feature, and both commit to the same line of development. A's broken code breaks B's work too. **Branches** give each of them an isolated context so they can work in parallel without stepping on each other, then combine their work when it's done.

```mermaid
gitGraph
  commit id: "init"
  branch feature/hotel
  checkout feature/hotel
  commit id: "hotel entity"
  checkout main
  branch feature/room
  checkout feature/room
  commit id: "room entity"
  checkout feature/hotel
  commit id: "hotel api"
  checkout main
  merge feature/hotel
  merge feature/room
```

```bash
git checkout -b feature/hotel     # create and switch (classic)
git switch -c feature/hotel       # modern equivalent, Git >= 2.23, clearer intent
git checkout main                 # switch branch (classic)
git switch main                   # modern
git merge feature/hotel           # merge feature/hotel INTO the current branch
git branch -d feature/hotel       # delete a merged branch
```

:::til[Git 2.23 split `git checkout` into `git switch` and `git restore`]{level=junior}
`git checkout` does too many things (switch branches, restore files, detach HEAD). Git 2.23 split it into `git switch` (branches) and `git restore` (files). The slides' `checkout` still works, but get comfortable with both.
:::

### Naming branches

The slides' convention mirrors the commit types: `feature/<name>`, `fix/<name>`, `refactor/<name>`, `chore/<name>`, `docs/<name>`. In practice you'll often add a ticket id: `feature/BK-123-search-by-city`. Which branch you start from (the latest release, `develop` or `main`) depends on the team's branching strategy, covered in section 9.

### Fast-forward vs merge commit

:::tradeoff[Fast-forward vs merge commit (`--no-ff`)]{level=mid}
When you `git merge feature/x` into `main`:

- If `main` has no new commits since you branched off, Git just moves the `main` pointer forward to the tip of `feature/x`. That's a **fast-forward**, and no new commit is created.
- If both sides have new commits, Git finds the **merge base** (the nearest common ancestor), performs a *three-way merge* and creates a **merge commit** with two parents.

`git merge --no-ff` always creates a merge commit, which keeps a visible "this was a feature" marker.
:::

## 7. Merge conflicts

A conflict happens when Git can't decide on its own which side wins. Typical cases:

- Both branches changed **the same lines** of the same file.
- One branch **modified** file X while the other **deleted** it (a *modify/delete conflict*).
- Both branches renamed the same file to different names (*rename/rename*).

Git marks the conflicting region in the file:

```java
public BigDecimal totalPrice(Booking b) {
<<<<<<< HEAD
    return b.nightlyPrice().multiply(BigDecimal.valueOf(b.nights()));
=======
    return b.nightlyPrice().multiply(BigDecimal.valueOf(b.nights())).subtract(b.discount());
>>>>>>> feature/coupon
}
```

To resolve it:

1. Open the conflicting file (`git status` lists them as "both modified").
2. Edit it, choosing one of three outcomes: keep your side, keep their side, or **combine** both (often the right answer; above, we need the discount too).
3. **Remove every marker**: `<<<<<<<`, `=======`, `>>>>>>>`.
4. `git add <file>`, then `git commit` (or `git rebase --continue` during a rebase).

What seniors do on top of that:

:::pitfall[A cleanly resolved conflict can still be logically wrong]{level=junior}
**Build and run the tests after resolving a merge conflict.** A conflict can be syntactically clean and still logically wrong (calling a method whose signature the other branch changed).
:::

:::til[`merge.conflictstyle zdiff3` shows the original text in conflicts]{level=mid}
Set `git config --global merge.conflictstyle zdiff3` so conflict markers also show the **original** text from the merge base (the common ancestor) next to both sides, so you know what each side changed.
:::

:::pitfall[During a rebase, "ours" and "theirs" are swapped]{level=mid}
When resolving a conflict, `git checkout --ours file` / `--theirs file` takes one side wholesale. **Watch out:** during a rebase, "ours" and "theirs" are swapped (ours is the branch you're rebasing onto, theirs is your commit being replayed).
:::

- `git merge --abort` / `git rebase --abort` gets you back to where you started.
- `git rerere` remembers how you resolved a conflict and replays it next time.
- **Prevention beats cure**: short-lived branches, integrate `main` often, ship big refactors in their own PR, and agree on a formatter so whitespace never causes conflicts.

## 8. Merge vs rebase

Both bring changes from one branch into another, but they produce different histories.

```bash
# On feature/coupon, and main has moved on
git merge main      # creates a merge commit on feature/coupon
git rebase main     # lifts feature/coupon's commits and replays them on top of main
```

```mermaid
gitGraph
  commit id: "A"
  commit id: "B"
  branch feature
  checkout feature
  commit id: "X"
  commit id: "Y"
  checkout main
  commit id: "C"
  checkout feature
  merge main id: "merge main"
```

:::tradeoff[Merge vs rebase]{level=mid}
Rebasing a feature branch (`X`, `Y`) onto `main` (`A - B - C`) gives a linear history: `A - B - C - X' - Y'`. Note the primes: `X'` and `Y'` are **new commits** with new hashes, because their parents changed.

| | Merge | Rebase |
| --- | --- | --- |
| History | Preserved exactly as it happened, with merge commits | Linear and readable, as if work happened in sequence |
| Rewrites commits | No | Yes (new hashes) |
| Safe on shared branches | Yes | **No**: others are building on the old commits |
| Conflict resolution | Once for the whole branch | Possibly once per replayed commit |
| `git bisect`, `git log` | Noisier with many merges | Clean |
| "When did this feature land?" | Obvious from the merge commit | Lost, unless you `--no-ff` the final merge |
:::

:::pitfall[Rebasing shared commits breaks other people's branches]{level=mid}
**The golden rule:** *never rebase commits that you've pushed to a branch other people use.* Rebasing your own feature branch is fine; if you've already pushed it, use `git push --force-with-lease`, not `--force`. It refuses to overwrite the remote if it contains commits you haven't seen.
:::

A setup that works well on the teams I've seen:

- While working: `git pull --rebase` to keep your personal feature branch current.
- Before opening a PR: `git rebase -i main` to tidy up the commits.
- When merging the PR: pick one of *merge commit*, *squash and merge* (one commit per PR, the most common choice with trunk-based development), or *rebase and merge*.

### Interactive rebase, squash, cherry-pick, revert

The slides list these as further reading, so here they are:

```bash
git rebase -i HEAD~4
# The editor opens:
# pick   1a2b3c feat(booking): add entity
# squash 4d5e6f wip            -> fold into the commit above
# fixup  7a8b9c fix typo       -> fold in, drop the message
# reword 0c1d2e add api        -> edit the message

git commit --fixup=1a2b3c         # mark this commit as a fix for 1a2b3c
git rebase -i --autosquash main   # automatically reorder and fold fixup commits

git cherry-pick 9f8e7d            # copy one commit onto the current branch (e.g. a hotfix onto a release branch)
git cherry-pick -x 9f8e7d         # add "cherry picked from ..." for traceability

git revert 9f8e7d                 # create a NEW commit that undoes 9f8e7d: safe on shared branches
git revert -m 1 <merge-commit>    # revert a merge commit, keeping the first parent
```

- **Squash**: combine several commits into one.
- **Cherry-pick**: apply one commit's change to another branch (a new commit with a different hash). Doing it a lot leaves duplicate-content commits on two branches. That's acceptable for hotfixes, but it shouldn't be your main integration method.
- **Revert**: undo by adding an inverse commit, without rewriting history. This is the right way to undo on `main`.

### reset: three modes

:::tradeoff[reset vs revert for undoing commits]{level=mid}
```bash
git reset --soft HEAD~1    # drop the last commit, keep changes staged
git reset --mixed HEAD~1   # (default) drop the commit, changes back in the working directory
git reset --hard HEAD~1    # drop the commit AND discard the changes: be careful
```

`reset` moves the branch pointer, so it rewrites history too. On shared branches, use `revert`.
`git revert <hash>` instead adds a new commit that undoes the change, without rewriting history.
:::

## 9. Branching strategies: Git Flow vs trunk-based

:::tradeoff[Git Flow vs GitHub Flow vs trunk-based development]{level=senior}
| | Git Flow | GitHub Flow | Trunk-based development |
| --- | --- | --- | --- |
| Long-lived branches | `main`, `develop` | `main` | `main` (the trunk) |
| Short-lived branches | `feature/*`, `release/*`, `hotfix/*` | `feature/*` | Very short (under 1–2 days), or commit directly |
| Releasing | Cut `release/x.y` from `develop`, stabilise, merge into `main` and tag | Merging to `main` means deploying | `main` is always deployable; release from trunk or a release branch cut from it |
| Unfinished work | Lives on long-running feature branches | Lives on feature branches | Hidden behind **feature flags** |
| Good fit | Versioned products (mobile apps, libraries, on-prem software), several supported versions at once | Small to mid-sized web apps that deploy often | Teams with strong CI/CD and solid automated tests, deploying many times a day |
| Risk | Long branches, merge hell, late integration | Needs decent CI | Needs discipline: tests, flags, fast reviews |
:::

```mermaid
gitGraph
  commit id: "v1.0" tag: "v1.0"
  branch develop
  checkout develop
  commit id: "dev"
  branch feature/search
  checkout feature/search
  commit id: "search"
  checkout develop
  merge feature/search
  branch release/1.1
  checkout release/1.1
  commit id: "bump version"
  checkout main
  merge release/1.1 tag: "v1.1"
  checkout develop
  merge release/1.1
```

The slides' advice to "branch off the latest release" fits Git Flow or a release-branch model. With trunk-based development you always branch off the latest `main`.

The senior view: the DORA research (*Accelerate*) found that high-performing teams tend to use short-lived branches and integrate continuously. Git Flow isn't "wrong", but its costs (late merges, big conflicts, slow releases) only pay off when you really must maintain several versions in parallel. When choosing, ask: *How often do we deploy? Do we support multiple versions at once? Are our automated tests trustworthy enough to keep `main` green?*

## 10. Reflog: your safety net

Ran `reset --hard` by mistake, deleted the wrong branch, botched a rebase? Almost everything is recoverable, because Git records **every move of HEAD and of each branch** in the *reflog*. It is local to your machine and by default keeps reachable entries for about 90 days and unreachable ones for 30.

```bash
git reflog
# 3f2a1b0 HEAD@{0}: reset: moving to HEAD~3
# 9c8d7e6 HEAD@{1}: commit: feat(booking): add cancel api
# ...

git switch -c rescue 9c8d7e6       # create a branch at the "lost" commit
# or
git reset --hard HEAD@{1}          # go back to just before the reset

git reflog show feature/coupon     # the reflog of a single branch
git branch feature/coupon <hash>   # restore a deleted branch
```

:::pitfall[The reflog can't recover changes that were never committed]{level=mid}
The limit of `git reflog`: the reflog **cannot** bring back changes that were never committed or staged. Edits that only existed in the working directory are gone after `reset --hard`. (Staged changes leave a dangling blob you can find with `git fsck --lost-found`.) The lesson: commit early and often on your own branch, and tidy up later with rebase.
:::

One more tool worth knowing is `git bisect`, which finds the commit that introduced a bug using binary search.

```bash
git bisect start
git bisect bad                 # the current commit is broken
git bisect good v1.2.0         # this tag still worked
git bisect run ./mvnw -q test -Dtest=BookingPriceTest   # run the test automatically at each step
git bisect reset
```

## 11. The code review flow with pull requests

```mermaid
sequenceDiagram
  participant Dev
  participant GH as GitHub
  participant CI
  participant Rev as Reviewer
  Dev->>Dev: git switch -c feature/BK-42-cancel-booking
  Dev->>GH: git push -u origin feature/BK-42-cancel-booking
  Dev->>GH: Open a pull request (context, how to test, screenshots/logs)
  GH->>CI: Build, test, lint, security scan
  CI-->>GH: Result (must be green)
  Rev->>GH: Review and comment
  Dev->>GH: Push follow-up (or fixup) commits
  Rev->>GH: Approve
  GH->>GH: Squash/merge into main, delete the branch
```

As the **PR author**:

- Keep PRs small (ideally under 400 changed lines). Huge PRs get rubber-stamped.
- Describe *the problem, the solution, why this approach, how you tested it, and the risks*.
- Review your own diff before asking anyone else.
- Put pure refactoring and behaviour changes in separate PRs.

As the **reviewer**, in priority order:

1. Design and correctness: does it solve the right problem? Edge cases, concurrency, transactions.
2. Security and data: input validation, authorisation, secrets, migration safety (does it lock a table? can it be rolled back?).
3. Tests: is the new behaviour and the fixed bug covered?
4. Readability and naming.
5. Style: let the formatter and linter handle it, don't spend human time on it.

Protections on GitHub: *branch protection* on `main` (no direct pushes, PR required, CI must pass, at least one approval) and a `CODEOWNERS` file to auto-assign reviewers by directory.

## Exercises

**Task (paraphrased):** Create a GitHub repo for your course homework and push everything you've done so far using this structure: one branch per lesson (for example the "operators and conditions" lesson and the "arrays, strings, I/O" lesson); from each lesson branch, create a child branch per exercise, put the code there, then merge the exercise branches back into their lesson branch.

:::pitfall[Branch `a/b` can't coexist with branch `a/b/c`]{level=junior}
If you name the lesson branch `feature/03-operators-conditions` and the exercise branch `feature/03-operators-conditions/01`, Git refuses:

```text
fatal: cannot lock ref 'refs/heads/feature/03-operators-conditions/01':
'refs/heads/feature/03-operators-conditions' exists; cannot create 'refs/heads/feature/03-operators-conditions/01'
```

The reason is the object model: branches are stored as files under `.git/refs/heads/`. `feature/03-operators-conditions` is already a **file**, so it can't also be a **directory** containing `01`. (The task also spells the repo name two slightly different ways; I picked one.) The fix is to put the lesson branch on a different leaf, e.g. `lesson/03-operators-conditions` with exercises under `exercise/03-operators-conditions/01`, or to use a dash: `feature/03-operators-conditions-ex01`.
:::

**Solution:**

```bash
mkdir f01-homework && cd f01-homework
git init -b main
cat > .gitignore <<'EOF'
target/
out/
*.class
.idea/
*.iml
.DS_Store
EOF
echo "# Homework - Fundamentals of Backend" > README.md
git add .gitignore README.md
git commit -m "chore: init repository"

gh repo create f01-homework --private --source=. --remote=origin --push
# or create it on the web, then: git remote add origin <url> && git push -u origin main

# --- Lesson 03 ---
git switch -c lesson/03-operators-conditions main
git push -u origin lesson/03-operators-conditions

git switch -c exercise/03-operators-conditions/01 lesson/03-operators-conditions
mkdir -p lesson03 && cp ~/old-code/lesson03/Ex01.java lesson03/
git add lesson03/Ex01.java
git commit -m "feat(lesson03): add exercise 01 - classify triangle"
git push -u origin exercise/03-operators-conditions/01

git switch lesson/03-operators-conditions
git merge --no-ff exercise/03-operators-conditions/01 -m "merge exercise 03/01 into lesson 03"
git push

# --- Lesson 05: repeat with exercise/05-arrays-text-io/02 ---
git switch -c lesson/05-arrays-text-io main
git switch -c exercise/05-arrays-text-io/02
# ... copy code, add, commit, push, switch back to the lesson branch, merge --no-ff

git log --oneline --graph --all     # check the structure
```

Why it's done this way:

- `--no-ff` keeps a merge commit, so `git log --graph` clearly shows which exercise went into which lesson, which is the point of the exercise.
- In real life, the merge step should go through a **pull request** on GitHub (exercise → lesson) so you practise the review flow instead of merging locally.
- The `.gitignore` is in the very first commit, so no `.class` files or IDE settings slip in.

**Bonus drill (my own): conflicts and reflog**

```bash
git switch -c a main && echo "price = 100" > p.txt && git add p.txt && git commit -m "a"
git switch -c b main && echo "price = 120" > p.txt && git add p.txt && git commit -m "b"
git switch main && git merge a && git merge b        # conflict in p.txt
# edit p.txt, remove markers, git add p.txt, git commit
git reset --hard HEAD~2                              # "oops"
git reflog                                           # find the merge commit hash
git reset --hard HEAD@{1}                            # recovered
```

## Interview questions

### Junior

:::interview[What's the difference between Git and GitHub?]{level=junior}
Git is a distributed version control tool that runs on your machine. GitHub is a hosted service for Git repos that adds pull requests, issues, CI (Actions) and access control. You can use Git without GitHub (GitLab, Bitbucket, or a self-hosted server).
:::

:::interview[What is the staging area for?]{level=junior}
It's the draft of your next commit. It lets you pick exactly which changes go into a commit, down to individual hunks with `git add -p`, so one messy editing session can still become several focused commits.
:::

:::interview[git fetch vs git pull?]{level=junior}
`fetch` downloads new commits from the remote and updates the remote-tracking branches (`origin/main`) without touching your branches or files. `pull` is `fetch` plus integration (merge, or rebase with `--rebase`) into the current branch.
:::

:::interview[When does a merge conflict happen and how do you resolve it?]{level=junior}
When two branches change the same lines of a file, or one side edits a file the other deleted or renamed. Open the file, keep one side or combine them, remove the `<<<<<<< ======= >>>>>>>` markers, `git add`, then `commit` (or `rebase --continue`). Then build and run the tests, because a resolution can be syntactically fine but logically wrong.
:::

### Mid

:::interview[Merge vs rebase: what's the difference and when do you use each?]{level=mid}
Merge preserves history and creates a merge commit with two parents. Rebase replays your commits on top of the target branch, creating new commits with new hashes and a linear history. I rebase personal, unshared branches (to catch up with main or tidy commits before a PR) and merge, or squash-merge through a PR, into shared branches. Never rebase commits other people have built on.
:::

:::interview[revert vs reset?]{level=mid}
`reset` moves the branch pointer back to an older commit. It rewrites history and is only safe on your own branch. `revert` adds a new commit that undoes an earlier one. It doesn't rewrite history, so it's safe on shared branches like `main`.
:::

:::interview[How is --force-with-lease different from --force?]{level=mid}
`--force` overwrites the remote no matter what's there. `--force-with-lease` only overwrites if the remote is still at the commit you last saw (according to your remote-tracking branch). If a teammate pushed in the meantime, it refuses, so you don't wipe out their work.
:::

:::interview[What are the pros and cons of squash merging?]{level=mid}
Pros: each PR becomes one commit on main, the history stays clean, and reverting a whole feature is a single revert. Cons: you lose the fine-grained commits inside the PR (harder to bisect within it), and if the feature branch keeps being used after the squash, Git doesn't recognise its commits as merged, which leads to repeated conflicts.
:::

:::interview[When would you cherry-pick, and what are the risks?]{level=mid}
When you need one specific commit on another branch without merging the whole branch. The classic case is backporting a hotfix from main to an older release branch. Risks: you get duplicate-content commits with different hashes on two branches, which can conflict when those branches later merge, and the picked commit may depend on other commits the target branch doesn't have. Use `-x` to record where it came from.
:::

### Senior

:::interview[Explain Git's object model. What is a branch, really?]{level=senior}
Git is a content-addressable store with four object types: blob (file contents), tree (a directory mapping names to blobs and trees), commit (a root tree, parent commits and metadata) and annotated tag. Each object is identified by the hash of its content. A commit is a snapshot of the whole tree, and unchanged files reuse existing blobs. A branch is just a ref, a file containing the hash of the tip commit, and HEAD points to the current branch. Because a commit's hash includes its parent's, rewriting history always produces new commits.
:::

:::interview[You ran reset --hard and lost three commits, or deleted an unmerged branch. How do you recover?]{level=senior}
Run `git reflog` to see where HEAD has been, find the hash from before the reset (or the last commit of the deleted branch), then `git branch rescue <hash>` or `git reset --hard HEAD@{n}`. The commits stay in the object database until garbage collection, roughly 30 to 90 days by default. Changes that were never staged or committed can't be recovered through the reflog.
:::

:::interview[Git Flow or trunk-based? How would you choose for a team?]{level=senior}
It depends on how you release. Git Flow suits versioned products that must support several versions in parallel (mobile apps, libraries, on-prem), at the cost of late integration and big conflicts. Trunk-based suits continuously deployed web services: short-lived branches, an always-deployable main, unfinished work behind feature flags. It does require fast CI, trustworthy automated tests and quick reviews. I look at deploy frequency, how many versions we maintain, and test maturity, and I usually lean towards trunk-based plus a release branch when we need to hotfix older versions.
:::

:::interview[An API key was pushed to main. What do you do?]{level=senior}
Assume it's leaked and rotate or revoke it immediately. That's the most important step, because clones, forks and CI caches may already have it. Then remove it from the code and move it to a secret manager or environment variable. If you also need it out of history, use `git filter-repo` or BFG, coordinate a force push with the whole team, and ask the host (GitHub) to purge cached views. Prevent it next time with secret scanning, a pre-commit hook (gitleaks) and `.gitignore` entries for `.env` files.
:::

:::interview[How do you find which of the last 500 commits introduced a regression?]{level=senior}
`git bisect`: mark one good and one bad commit, and Git halves the range each step while you, or a script via `git bisect run`, say whether each commit is good or bad. That's about log2(500) ≈ 9 steps. It only works well if every commit builds and can be tested, which is exactly why commit hygiene matters.
:::

## Useful phrases for interviews

- "Under the hood, a commit is a snapshot of the entire tree, and a branch is just a pointer to a commit."
- "I rebase my own branch to keep it up to date, but I never rewrite history that's already shared."
- "On a shared branch I'd rather revert than reset, because revert doesn't rewrite history."
- "Our team follows trunk-based development: branches live a day or two, and unfinished features stay behind flags."
- "After resolving a conflict, I rebuild and rerun the tests, because a clean merge can still be logically broken."
- "If I lose commits, the first thing I check is the reflog."
- "I try to keep each commit focused on one change so the history stays bisectable."
- "When a secret leaks, rotating it comes first. Cleaning the history is secondary."

---

*Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.*
