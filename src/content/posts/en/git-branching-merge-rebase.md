---
title: "Git in a team: branches, merge or rebase, conflicts, the reflog and pull requests"
description: "Why long-lived branches breed conflicts and why rewriting shared history breaks other people's work: fast-forward, resolving conflicts, merge or rebase, revert or reset, Git Flow or trunk-based, the reflog, bisect, pull requests, and how to check a conflict an AI resolved."
date: 2026-11-17
area: devops-tooling
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [branching-strategy, merge-vs-rebase, merge-conflict, reflog, git-bisect, pull-request]
---

> **Git** series: [1. Commits and the object model](/en/posts/git) · **2. Branching, merge, rebase and PRs**

:::summary
```mermaid
flowchart TD
  Q{"Has anyone built<br/>on these commits?"} -->|"no"| P["Rebase, reset, amend:<br/>go ahead"]
  Q -->|"yes"| S["Merge, revert:<br/>add commits, don't rewrite"]
  P --> F["Push again with<br/>--force-with-lease"]
```

- A branch is a pointer; conflicts grow with how long a branch lives and how many people touch the same area.
- **Merge** keeps the real history; **rebase** gives a straight history with new commits, only for commits nobody else uses.
- After resolving a conflict, build and run the tests: "no markers left" doesn't mean the logic is right.
- Undo on shared branches with `revert`; the **reflog** recovers almost any "lost" commit.
- Choose Git Flow or trunk-based by how you release; every change to `main` goes through a small PR with green CI.

**Read on if:** your team hits "merge hell" at the end of each sprint, or you let an AI agent resolve conflicts and force push.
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

## 1. The problem

Two developers change `totalPrice` on two branches that live for **3 weeks**. The merge conflicts in 12 files; the resolution removes every marker and the build is green, but prices no longer subtract the discount. The next day someone runs `reset --hard` then `push --force` on the release branch, wiping out 2 commits from a colleague.

## 2. Key idea

Two sources of trouble: **divergence** between branches (the longer they live, the more edits overlap) and **rewriting shared history** (others are building on the old hashes). Git compares lines, so tests are the referee after every merge.

Before each command, ask two questions: has anyone built on these commits yet, and how long will this branch live.

| Operation | Use when | Don't use when |
| --- | --- | --- |
| `git rebase main` | your own feature branch, nobody built on it | a branch others have pulled |
| `git merge` | merging into a shared branch, keeping "when the feature landed" | just updating your own branch |
| Squash and merge | PRs full of "wip" commits | you need every commit for `bisect` |
| `git revert` | undoing on `main`, `release/*` | commits not yet pushed |
| `git push --force-with-lease` | pushing your own branch after a rebase | shared branches |

### 2.1 Git Flow or trunk-based?

- **Git Flow**: several versions in parallel (mobile apps, libraries, on-premise), with `release/*` branches to patch old versions.
- **Trunk-based**: deploys many times a day, trusted tests, feature flags, branches that live a day or two.
- **GitHub Flow** sits in between: short feature branches, PRs, CI, merge into `main`.

Choose by how you release, not by "one standard for the whole company".

## 3. In practice

Short branches, updated from `main` daily, history cleaned before the PR, force pushes that check first.

```bash
git switch -c feature/BK-123-coupon        # new branch from the latest main
git pull --rebase                          # update your branch, straight history
git rebase main                            # before opening the PR
# conflict: edit files, remove markers, then
git add src/Pricing.java && git rebase --continue
./mvnw -q test                             # always build and test after resolving
git rebase -i main                         # squash "wip", "fix typo"
git push --force-with-lease --force-if-includes
git revert 9f8e7d                          # undo on main: add an inverse commit
git reflog                                 # oops: find the hash, branch from it
```

`--force-with-lease` refuses if the remote changed since your last fetch; IDE background fetches defeat it, so add `--force-if-includes`. GitLab and Bitbucket have merge requests and branch protection just like GitHub.

::::deep[Conflicts, reset and reflog: details worth remembering]
- Set `git config merge.conflictStyle zdiff3`: conflicts also show the **merge base**, so you see what each side changed from the original. `git rerere` remembers resolutions so repeated rebases don't make you resolve the same conflict again.
- During a rebase, `ours` is the target branch (`main`) and `theirs` is your commit: the opposite of a merge.
- `reset --soft HEAD~1` drops the commit and keeps changes staged; `--mixed` (default) moves them to the working directory; `--hard` deletes them.
- The reflog lives only on your machine and by default keeps reachable entries 90 days, unreachable ones 30 days. It doesn't recover uncommitted or unstaged changes.
- `git bisect run ./test.sh` finds the commit that introduced a bug by halving; it needs every commit to build.
::::

## 4. Working with AI

AI resolves conflicts quickly and confidently, but it sees lines, not the intent of each branch. Never let an agent run history-rewriting commands on a shared branch.

**Hand to AI:** explaining what each side changed relative to the merge base, a `rebase -i` plan, `git bisect run` scripts.

**Check when AI resolves conflicts or cleans history:**

- [ ] `git diff --check` shows no markers; the intent of **both** branches is still there.
- [ ] The build and the whole test suite rerun, not just tests for the conflicted file.
- [ ] The agent doesn't run `reset --hard`, `push --force` or `rebase` on shared branches.
- [ ] `main` and `release/*` have branch protection: no force pushes, PR and green CI required.

## 5. Exercises

### Exercise 1: Review an AI-resolved conflict

`main` added tax, `feature/coupon` added a discount. The agent reports: "Resolved, kept both changes, build is green." Find the bug, name a test that proves it, fix it.

```java
<<<<<<< HEAD
    return b.nightlyPrice().multiply(BigDecimal.valueOf(b.nights())).multiply(VAT_RATE);
=======
    return b.nightlyPrice().multiply(BigDecimal.valueOf(b.nights())).subtract(b.discount());
>>>>>>> feature/coupon
// The agent's choice:
    return b.nightlyPrice().multiply(BigDecimal.valueOf(b.nights())).subtract(b.discount());
```

::::deep[Solution to Exercise 1]
The resolution **drops the tax**: the agent took the `feature/coupon` side wholesale but reported "kept both". The build is green because it compiles; the new tax test may not have run.

Test: 2 nights × 1,000,000, discount 100,000, `VAT_RATE = 1.08`: tax is expected, the agent's version returns 1,900,000.

Fix: combine both, but **the order of tax and discount is a business decision**, so ask whoever owns pricing first, e.g. `(nightly × nights − discount) × VAT_RATE`. Put the reason in the commit message.
::::

### Exercise 2: Read a vanished-commits incident

A colleague says 2 of their commits on `release/2.4` disappeared. CI logs show the agent ran `git push --force origin release/2.4` at 14:05. On the agent's machine:

```text
$ git reflog show release/2.4
a11f0c2 release/2.4@{0}: reset: moving to HEAD~3
7be92d4 release/2.4@{1}: commit: fix(payment): retry IPN on 502
5c01e9a release/2.4@{2}: pull: Fast-forward
```

Diagnose it, say what you do in the first 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 2]
- **Diagnosis:** the agent ran `reset --hard HEAD~3` then `push --force` (not `--force-with-lease`), overwriting the remote and dropping the commits after `a11f0c2`.
- **15 minutes:** tell the team to stop pushing to `release/2.4`; `git branch rescue 7be92d4`, check `git log a11f0c2..rescue` has every commit, then whoever holds the rights pushes it back. Commits missing from this machine's reflog come from the colleague's machine or the PR.
- **Root fix:** branch protection forbids force pushes to `main` and `release/*`; agents can't push shared branches; shared branches are undone only with `revert`.
::::

## Summary

- Short branches, updated from `main` daily.
- Rebase only your own branches; push again with `--force-with-lease`.
- After resolving conflicts, build and run the full test suite.
- Shared branches use `revert`; the reflog recovers lost commits.
- Choose Git Flow or trunk-based by how you release.

Read more: [Part 1: Commits and the object model](/en/posts/git).

## Useful phrases for interviews

- "I rebase my own branch to keep it up to date, but I never rewrite history that's already shared."
- "On a shared branch I'd rather revert than reset, because revert doesn't rewrite history."
- "Our team follows trunk-based development: branches live a day or two, and unfinished features stay behind flags."
- "After resolving a conflict, I rebuild and rerun the tests, because a clean merge can still be logically broken."
- "If I lose commits, the first thing I check is the reflog."
- "I'd use force-with-lease rather than a plain force push, so I can't overwrite a teammate's commits."
- "Git bisect found the offending commit in about ten steps, because every commit on main builds."
- "We squash-merge pull requests, so each feature lands as a single commit that's easy to revert."
