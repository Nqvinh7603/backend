---
title: "Git: branching, merge vs rebase, conflicts, reflog and the pull request flow"
description: "Branches and fast-forwards, resolving merge conflicts, merge or rebase, interactive rebase, cherry-pick, revert, reset, Git Flow vs trunk-based, reflog, bisect and code review through pull requests."
date: 2026-11-17
area: devops-tooling
level: mid
kind: concept
series: backend-fundamentals
tags: [branching-strategy, merge-vs-rebase, merge-conflict, reflog, git-bisect, pull-request]
---

> **Git** series: [1. Commits and the object model](/en/posts/git) · **2. Branching, merge, rebase and PRs**

[Part 1](/en/posts/git) explained that a commit is a snapshot and a branch is just a pointer to a commit. This part builds on that for team work: merging, conflicts, rebase, undoing, branching strategies, the reflog and pull requests, plus which commands are safe on a shared branch.

:::summary
- Fast-forward just moves a pointer; when both branches move on you get a two-parent merge commit.
- After resolving conflicts, build and run the tests.
- Merge keeps true history; rebase gives a straight history with new commits.
- Trap #1: rebasing commits others are using; on your own branch use `--force-with-lease`.
- Undo on a shared branch with `revert`, not `reset`.
- Git Flow for several parallel versions; trunk-based for continuous deployment.
- The reflog recovers almost any "lost" commit, except changes never committed or staged.

**Picture it:** a branch is a bookmark; merge adds a "two threads joined" page, rebase copies your pages after the newest one.
:::

::::sheet
### A branch is a pointer
A **branch** gives each person their own context to work in parallel, then merge back. A branch is just a pointer to a commit, so creating and deleting one costs almost nothing.

- Create and switch: `git switch -c feature/BK-123-search`
- Name by kind of work: `feature/`, `fix/`, `chore/`
- Add the ticket id for traceability

### Fast-forward or merge commit
If the target branch hasn't moved, Git just **moves the pointer** (fast-forward). If both have new commits, Git creates a **merge commit** with two parents; `--no-ff` forces one.

```mermaid
flowchart TD
  A["git merge feature"] --> B{"New commits on main?"}
  B -->|no| C["Fast-forward: move the pointer"]
  B -->|yes| D["Merge commit, two parents"]
  D --> E{"Same lines changed?"}
  E -->|yes| F["Conflict: fix by hand, build, test"]
```

### Merge or rebase
Both bring changes into another branch. Merge keeps the real history; **rebase** replays your commits on top of the target, creating **new hashes** and a straight history.

| | Merge | Rebase |
| --- | --- | --- |
| Rewrites commits | No | Yes, new hashes |
| Shared branch | Safe | Dangerous |
| Conflict resolution | Once | Possibly per commit |

### Undoing: revert, reset, reflog
On a shared branch, undo with **`revert`** (a new inverse commit). **`reset`** rewrites history, so use it only on your own branch. The **reflog** records every HEAD move.

- `reset --soft`: keeps staging and files
- `reset --mixed` (default): clears staging, keeps files
- `reset --hard`: overwrites the files too
- Oops: `git reflog` finds the hash, branch from it

### Picking a branching strategy
Pick by how you **release**. Several versions supported in parallel means Git Flow; continuous deploys with strong CI means **trunk-based**, at the cost of feature flags.

| Strategy | Fits | Risk |
| --- | --- | --- |
| Git Flow | Mobile, libraries, on-premise | Long branches, merge hell |
| GitHub Flow | Web apps, frequent deploys | Needs good CI |
| Trunk-based | Strong CI/CD, many deploys | Needs discipline, feature flags |

### Remember
- A branch is just a pointer; nearly free to create.
- After resolving a conflict, build and run the tests.
- Never rebase commits pushed to a branch others use.
- Shared branch: revert, don't reset.
### Interview points
- Merge vs rebase? → Merge keeps history; rebase makes new hashes, straight history.
- `--force-with-lease` vs `--force`? → Refuses if the remote has commits you haven't seen.
- Find the bad commit among 500? → `git bisect`, about 9 binary steps.
### Common mistakes
- Assuming a cleanly resolved conflict is logically correct, skipping the tests.
- Forgetting that "ours" and "theirs" swap meaning during a rebase.
- Expecting the reflog to recover changes that were never committed or staged.
::::

## 1. Branching

**Key idea:** everyone gets their own context to work in parallel; a branch is only a pointer, so creating and deleting one is nearly free.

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
`checkout` switched branches, restored files and entered detached HEAD; now there's `git switch` (change branch) and `git restore` (restore files).
:::

**Naming** follows the type of work, matching commit types: `feature/`, `fix/`, `refactor/`, `chore/`, `docs/`, plus a ticket id like `feature/BK-123-search-by-city`. Where to branch from depends on the strategy (section 4).

:::tradeoff[Fast-forward vs merge commit (`--no-ff`)]{level=mid}
| `git merge feature/x` into `main`, if `main` | What Git does |
| --- | --- |
| Has no new commits | **Fast-forward**: moves the pointer, no new commit |
| Has new commits | Finds the **merge base**, does a *three-way merge*, creates a two-parent **merge commit** |

`git merge --no-ff` always creates a merge commit, to keep the "this was a feature" trace.
:::

::::deep[Detached HEAD and the three-way merge]
- Without branches, Dev A (Hotel) and Dev B (Room) commit on one line, so A's broken code breaks B's work too.
- Detached HEAD: HEAD points straight at a commit instead of a branch. `checkout` still works, but get used to both new commands.
- The merge base is the nearest common ancestor; a three-way merge compares each side with it to see who changed what.
- Branch from the latest release, `develop` or `main` depending on the branching strategy.
::::

## 2. Merge conflicts

**Key idea:** when Git can't decide, you fix it by hand; afterwards, still build and run the tests.

The most common conflict: both branches edit **the same lines**.

```java
public BigDecimal totalPrice(Booking b) {
<<<<<<< HEAD
    return b.nightlyPrice().multiply(BigDecimal.valueOf(b.nights()));
=======
    return b.nightlyPrice().multiply(BigDecimal.valueOf(b.nights())).subtract(b.discount());
>>>>>>> feature/coupon
}
```

| # | Step |
| --- | --- |
| 1 | Open the "both modified" files from `git status` |
| 2 | Keep one side or **combine** them (the example above needs the discount too) |
| 3 | **Remove all markers** `<<<<<<<`, `=======`, `>>>>>>>` |
| 4 | `git add <file>`, then `git commit` (or `git rebase --continue`) |

:::pitfall[A cleanly resolved conflict can still be logically wrong]{level=junior}
For example, calling a function whose signature the other branch changed. **Build and run the tests after resolving a merge conflict.**
:::

:::pitfall[During a rebase, "ours" and "theirs" are swapped]{level=mid}
With `git checkout --ours file` / `--theirs file` during a rebase: ours is the branch you're rebasing onto, theirs is your commit being replayed.
:::

`git merge --abort` / `git rebase --abort` go back to where you started. Prevention beats cure: short-lived branches, bring `main` in often, split big refactors into their own PR, agree on a formatter.

::::deep[Conflict types, zdiff3 and rerere]
- Besides the same lines: one branch modifies file X while the other deletes it (*modify/delete conflict*); both branches rename one file to different names (*rename/rename*).
- `--ours` / `--theirs` take one side wholesale. A shared formatter avoids whitespace conflicts.

:::til[`merge.conflictstyle zdiff3` shows the original text in conflicts]{level=mid}
Turn on `git config --global merge.conflictstyle zdiff3` so conflict markers also show the **original text** from the merge base (the common ancestor) next to both sides. That tells you what each side changed relative to the start.
:::

`git rerere` (reuse recorded resolution) remembers how you resolved a conflict and reapplies it the next time the same conflict appears.
::::

## 3. Merge vs rebase

**Key idea:** merge keeps history as it happened; rebase rewrites commits for a straight history, only for commits nobody else uses.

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
Rebasing `X`, `Y` onto `A - B - C` gives `A - B - C - X' - Y'`: `X'`, `Y'` are **new commits** because their parent changed.

| | Merge | Rebase |
| --- | --- | --- |
| History | Kept as it happened; has merge commits | Straight, as if written sequentially |
| Rewrites commits | No | Yes (new hashes) |
| Shared branches | Safe | **Dangerous** |
| Resolving conflicts | Once for the whole branch | Possibly per commit |
| `git bisect`, `git log` | Messier with many merges | Clean |
| "When did this feature land" | Clear from the merge commit | Lost, unless the final merge uses `--no-ff` |
:::

:::pitfall[Rebasing shared commits breaks other people's branches]{level=mid}
**Don't rebase commits you've pushed to a branch others are using.** Re-push your own branch with `git push --force-with-lease` (not `--force`): it refuses to overwrite if the remote has commits you haven't seen.
:::

A common rhythm: while working, `git pull --rebase`; before the PR, `git rebase -i main`; merge the PR with a *merge commit*, *squash and merge* or *rebase and merge*.

| Command | What it does |
| --- | --- |
| **Squash** | Combine commits (`git rebase -i HEAD~4`, `pick` to `squash` or `fixup`) |
| **Cherry-pick** | Copy one commit to another branch; good for hotfixes |
| **Revert** | A reverse commit, safe on `main` |

::::deep[Rebasing what others use, and cherry-pick]
- Why: other people build on the old commits. Rebasing your own feature branch is fine.
- Squash and merge turns the whole PR into one commit, the most common choice with trunk-based development. `git pull --rebase` updates a personal feature branch; `rebase -i` squashes and cleans up commits.
- Cherry-pick shouldn't be your main integration method, because it creates duplicate-content commits on two branches.
::::

::::deep[Commands in detail: rebase -i, fixup/autosquash, cherry-pick -x, reverting a merge commit]
The commands for these three concepts:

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
::::

### reset: three modes

:::tradeoff[reset vs revert for undoing commits]{level=mid}
```bash
git reset --soft HEAD~1    # drop the last commit, keep changes staged
git reset --mixed HEAD~1   # (default) drop the commit, changes back in the working directory
git reset --hard HEAD~1    # drop the commit AND discard the changes: be careful
```

`reset` moves the branch pointer, which rewrites history; `git revert <hash>` creates a new reversing commit. On a shared branch, use `revert`.
:::

## 4. Branching strategies: Git Flow vs trunk-based

**Key idea:** choose by how you release: several parallel versions means Git Flow, continuous deployment with good CI means trunk-based.

:::tradeoff[Git Flow vs GitHub Flow vs trunk-based development]{level=senior}
| | Git Flow | GitHub Flow | Trunk-based development |
| --- | --- | --- | --- |
| Long-lived branches | `main`, `develop` | `main` | `main` (trunk) |
| Temporary branches | `feature/*`, `release/*`, `hotfix/*` | `feature/*` | Very short (< 1–2 days) or direct commits |
| Release | Cut `release/x.y` from `develop`, merge into `main` + tag | Merging into `main` deploys | `main` is always deployable |
| Unfinished features | Long-lived feature branches | Feature branches | Hidden behind a **feature flag** |
| Fits | Mobile apps, libraries, on-premise, many versions | Small/medium web apps | Strong CI/CD, many deploys a day |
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

Ask: *how often do we deploy? do we support several versions at once? are the tests trustworthy enough to keep `main` green?* The trunk-based pipeline is in [CI/CD for backend](/en/posts/ci-cd-pipeline-cho-backend).

::::deep[DORA and the cost of Git Flow]
- Risks: Git Flow's long branches mean merge hell and late integration; GitHub Flow needs good CI; trunk-based needs discipline with tests, feature flags and fast reviews.
- A feature flag is a runtime switch for a feature. Trunk-based releases from the trunk or a release branch cut from it. Git Flow stabilises the release branch before merging.
- "Branch from the latest release" holds for Git Flow or a release-branch model; with trunk-based you always branch from the latest `main`.
- The DORA research (the book *Accelerate*): high-performing teams tend to use short branches and continuous integration. Git Flow isn't "wrong", but its costs (late merges, big conflicts, slow releases) only pay off when you maintain several versions.
- The trunk-based pipeline: CI on PRs, merging into `main` goes to staging, releases by tag.
::::

## 5. Reflog: your safety net

**Key idea:** Git records every move of HEAD and branches, so commits "lost" to `reset --hard`, a deleted branch or a botched rebase can almost always be found.

The reflog lives only on your machine, keeping reachable entries for about 90 days and unreachable ones for 30 days.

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
A file only in the working directory is gone after `reset --hard`. If it was `git add`ed, a blob remains, findable with `git fsck --lost-found`. Commit early, clean up later with rebase.
:::

`git bisect` finds the commit that introduced a bug by binary search, halving the candidates each step.

```bash
git bisect start
git bisect bad                 # the current commit is broken
git bisect good v1.2.0         # this tag still worked
git bisect run ./mvnw -q test -Dtest=BookingPriceTest   # run the test automatically at each step
git bisect reset
```

::::deep[The reflog as browser history]
The reflog is like browser history: closed tabs can be reopened. The defaults are as above. A staged change's blob is a "dangling" blob. Commit often on your own branch.
::::

## 6. The code review flow with pull requests

**Key idea:** every change to `main` goes through a small PR with green CI and at least one approval; reviewers focus on design and correctness, machines handle style.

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

The two most important habits: small PRs (ideally < 400 changed lines) and reviewing your own diff before asking anyone else.

::::deep[Checklist for PR authors and reviewers, and GitHub protections]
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
::::

## Exercises

**Task:** Create a GitHub repo for your practice exercises. Each lesson gets its own branch (for example "operators and conditions", "arrays, strings, I/O"). From each lesson branch, create a child branch per exercise, put the code there, then merge the exercise branches back into their lesson branch.

Hint: don't name the exercise branch `<lesson branch>/01`, because Git won't let branches `a/b` and `a/b/c` coexist (see the solution).

::::deep[Solution: an exercise repo with lesson and exercise branches]
:::pitfall[Branch `a/b` can't coexist with branch `a/b/c`]{level=junior}
If you name the lesson branch `feature/03-operators-conditions` and the exercise branch `feature/03-operators-conditions/01`, Git refuses:

```text
fatal: cannot lock ref 'refs/heads/feature/03-operators-conditions/01':
'refs/heads/feature/03-operators-conditions' exists; cannot create 'refs/heads/feature/03-operators-conditions/01'
```

The reason: branches are stored as files under `.git/refs/heads/`. `feature/03-operators-conditions` is already a **file**, so it can't also be a **directory** containing `01`. The fix is to put the lesson branch on a different leaf, e.g. `lesson/03-operators-conditions` with exercises under `exercise/03-operators-conditions/01`, or to use a dash: `feature/03-operators-conditions-ex01`.
:::

```bash
mkdir f01-exercises && cd f01-exercises
git init -b main
cat > .gitignore <<'EOF'
target/
out/
*.class
.idea/
*.iml
.DS_Store
EOF
echo "# Exercises - Git basics" > README.md
git add .gitignore README.md
git commit -m "chore: init repository"

gh repo create f01-exercises --private --source=. --remote=origin --push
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
::::

**Bonus drill:** practise conflicts and the reflog: create two branches that edit the same line, merge both into `main`, resolve, then "accidentally" `reset --hard` and recover.

::::deep[Bonus drill solution: conflicts and the reflog]
```bash
git switch -c a main && echo "price = 100" > p.txt && git add p.txt && git commit -m "a"
git switch -c b main && echo "price = 120" > p.txt && git add p.txt && git commit -m "b"
git switch main && git merge a && git merge b        # conflict in p.txt
# edit p.txt, remove markers, git add p.txt, git commit
git reset --hard HEAD~2                              # "oops"
git reflog                                           # find the merge commit hash
git reset --hard HEAD@{1}                            # recovered
```
::::

## Remember

- [ ] Fast-forward when the target hasn't moved; `--no-ff` forces a merge commit.
- [ ] After resolving conflicts, build and run the tests.
- [ ] Rebase only your own branch; re-push with `--force-with-lease`.
- [ ] Shared branches use `revert`; `reset` has three modes: soft, mixed, hard.
- [ ] Pick Git Flow or trunk-based by deploy frequency, version count and test trust.
- [ ] The reflog saves lost commits, not uncommitted changes; `git bisect` finds the bad commit.

## Useful phrases for interviews

- "I rebase my own branch to keep it up to date, but I never rewrite history that's already shared."
- "On a shared branch I'd rather revert than reset, because revert doesn't rewrite history."
- "Our team follows trunk-based development: branches live a day or two, and unfinished features stay behind flags."
- "After resolving a conflict, I rebuild and rerun the tests, because a clean merge can still be logically broken."
- "If I lose commits, the first thing I check is the reflog."
- "I'd use force-with-lease rather than a plain force push, so I can't overwrite a teammate's commits."
- "Git bisect found the offending commit in about ten steps, because every commit on main builds."
- "We squash-merge pull requests, so each feature lands as a single commit that's easy to revert."
