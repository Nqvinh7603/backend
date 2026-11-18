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

> **Git** series: [1. Commits and the object model](/en/posts/git) · [2. Remotes, tags and backups](/en/posts/git-remote-tag-va-backup) · **3. Branching, merge, rebase and PRs**

[Part 1](/en/posts/git) explained how Git stores history: a commit is a snapshot, a branch is just a pointer to a commit, and HEAD points at the current branch. This part builds on that for team work: creating and merging branches, resolving conflicts, choosing between merge and rebase, the commands that rewrite or undo history (interactive rebase, cherry-pick, revert, reset), team branching strategies, recovering work with the reflog, hunting bugs with bisect, and code review through pull requests.

## 1. Branching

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

The slides' convention mirrors the commit types: `feature/<name>`, `fix/<name>`, `refactor/<name>`, `chore/<name>`, `docs/<name>`. In practice you'll often add a ticket id: `feature/BK-123-search-by-city`. Which branch you start from (the latest release, `develop` or `main`) depends on the team's branching strategy, covered in section 4.

### Fast-forward vs merge commit

:::tradeoff[Fast-forward vs merge commit (`--no-ff`)]{level=mid}
When you `git merge feature/x` into `main`:

- If `main` has no new commits since you branched off, Git just moves the `main` pointer forward to the tip of `feature/x`. That's a **fast-forward**, and no new commit is created.
- If both sides have new commits, Git finds the **merge base** (the nearest common ancestor), performs a *three-way merge* and creates a **merge commit** with two parents.

`git merge --no-ff` always creates a merge commit, which keeps a visible "this was a feature" marker.
:::

## 2. Merge conflicts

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

## 3. Merge vs rebase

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

## 4. Branching strategies: Git Flow vs trunk-based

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

## 5. Reflog: your safety net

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

## 6. The code review flow with pull requests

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

:::interview[When does a merge conflict happen and how do you resolve it?]{level=junior}
When two branches change the same lines of a file, or one side edits a file the other deleted or renamed. Open the file, keep one side or combine them, remove the `<<<<<<< ======= >>>>>>>` markers, `git add`, then `commit` (or `rebase --continue`). Then build and run the tests, because a resolution can be syntactically fine but logically wrong.
:::

:::interview[What is a fast-forward merge? When does Git create a merge commit?]{level=junior}
If the target branch has no new commits since the feature branch was created, Git just moves the target's pointer up to the feature branch's last commit: that's a fast-forward, and no new commit is created. If both branches have new commits, Git does a three-way merge using the merge base and creates a merge commit with two parents. `git merge --no-ff` forces a merge commit even when a fast-forward is possible, to keep a visible trace of the feature.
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

:::interview[You ran reset --hard and lost three commits, or deleted an unmerged branch. How do you recover?]{level=senior}
Run `git reflog` to see where HEAD has been, find the hash from before the reset (or the last commit of the deleted branch), then `git branch rescue <hash>` or `git reset --hard HEAD@{n}`. The commits stay in the object database until garbage collection, roughly 30 to 90 days by default. Changes that were never staged or committed can't be recovered through the reflog.
:::

:::interview[Git Flow or trunk-based? How would you choose for a team?]{level=senior}
It depends on how you release. Git Flow suits versioned products that must support several versions in parallel (mobile apps, libraries, on-prem), at the cost of late integration and big conflicts. Trunk-based suits continuously deployed web services: short-lived branches, an always-deployable main, unfinished work behind feature flags. It does require fast CI, trustworthy automated tests and quick reviews. I look at deploy frequency, how many versions we maintain, and test maturity, and I usually lean towards trunk-based plus a release branch when we need to hotfix older versions.
:::

:::interview[How do you find which of the last 500 commits introduced a regression?]{level=senior}
`git bisect`: mark one good and one bad commit, and Git halves the range each step while you, or a script via `git bisect run`, say whether each commit is good or bad. That's about log2(500) ≈ 9 steps. It only works well if every commit builds and can be tested, which is exactly why commit hygiene matters.
:::

## Useful phrases for interviews

- "I rebase my own branch to keep it up to date, but I never rewrite history that's already shared."
- "On a shared branch I'd rather revert than reset, because revert doesn't rewrite history."
- "Our team follows trunk-based development: branches live a day or two, and unfinished features stay behind flags."
- "After resolving a conflict, I rebuild and rerun the tests, because a clean merge can still be logically broken."
- "If I lose commits, the first thing I check is the reflog."
- "I'd use force-with-lease rather than a plain force push, so I can't overwrite a teammate's commits."
- "Git bisect found the offending commit in about ten steps, because every commit on main builds."
- "We squash-merge pull requests, so each feature lands as a single commit that's easy to revert."

---

*Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.*
