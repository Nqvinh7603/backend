---
title: "Git in a team: branches, merge or rebase, conflicts, the reflog and pull requests"
description: "A branch lives for three weeks, the merge loses a discount, and the next day two commits from a colleague vanish. We follow one branch from creation to merge to see when to rebase, when to merge, and how to recover from a slip."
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
The longer a branch lives, the easier it is to merge it wrongly, and Git only compares lines, so run the tests after every merge. Commits nobody else uses can be rebased or edited freely. Once someone has pulled them, only add to them, with a merge or a revert. If you drop a commit by accident, the reflog can usually bring it back.
:::

::::sheet
### Creating and naming Git branches
A **branch** is a pointer to a commit, so creating and deleting one costs almost nothing. Each person works on their own and merges it back.

- Create and switch: `git switch -c feature/BK-123-search`
- Name by kind of work: `feature/`, `fix/`, `chore/`
- Add the ticket id for easy lookup

### Fast-forward and merge commit compared
If the target branch has no new commits, Git just moves its pointer, which is a **fast-forward**. If both branches have new commits, or you add `--no-ff`, Git creates a merge commit with two parents.

```mermaid
flowchart TD
  A["git merge feature"] --> B{"New commits on main?"}
  B -->|no| C["Fast-forward: move the pointer"]
  B -->|yes| D["Merge commit, two parents"]
  D --> E{"Same lines changed?"}
  E -->|yes| F["Conflict: fix by hand, build, test"]
```

### Merge and rebase compared
A merge keeps the commits of both sides and ties them together. A **rebase** copies your commits onto the target branch with new hashes, so the history is one straight line.

| | Merge | Rebase |
| --- | --- | --- |
| Rewrites commits | No | Yes, new hashes |
| Shared branch | Safe | Avoid |
| Resolving conflicts | Once | Possibly at every commit |

### Undoing with git revert, git reset and git reflog
On a shared branch, use `revert`, which adds a commit undoing the bad one. `reset` rewrites history, so use it only on your own branch. The **reflog** records every HEAD move.

- `reset --soft`: keeps staging and files
- `reset --mixed` (default): clears staging, keeps files
- `reset --hard`: clears staging and overwrites the files
- Lost a commit: find its hash in `git reflog` and branch from it

### Choosing GitHub Flow, trunk-based or Git Flow
GitHub Flow suits a web app you deploy often. Go trunk-based to merge several times a day, and use Git Flow to maintain several versions at once.

| Strategy | Fits | Watch out for |
| --- | --- | --- |
| Git Flow | Phone apps, libraries, on-premise | Old branches, many conflicts |
| GitHub Flow | Web apps, frequent deploys | Needs good CI |
| Trunk-based | Teams deploying many times a day | Needs trusted tests, feature flags |

### Remember
- Merge branches within a day or two.
- After resolving a conflict, build and run the tests.
- Never rebase commits pushed to a branch others use.
- On a shared branch, use revert instead of reset.
### Interview points
- How do merge and rebase differ? → Merge keeps the old commits, rebase makes new ones.
- How does `--force-with-lease` differ from `--force`? → It refuses if the remote has commits you haven't seen.
- How do you find the bad commit among 500? → `git bisect` finds it in about 9 steps.
### Common mistakes
- Removing all the conflict markers and then skipping the tests.
- Forgetting that "ours" and "theirs" swap places during a rebase.
- Expecting the reflog to recover changes that were never committed.
::::

Two people change the `totalPrice` method, each on a separate branch, and both branches wait three weeks before they are merged. Git reports conflicts in 12 files. Everything gets resolved, the build is green, it goes live, and prices no longer include the discount. The next day someone types `git reset --hard` and then `git push --force` on the release branch, and two of a colleague's commits disappear from the server.

## Creating a branch, rebasing and opening a pull request

**Rebase your branch onto `origin/main` every morning, so you are only a few commits behind and any conflict is small.**

```bash
git fetch                                  # download new commits, your code is untouched
git switch -c feature/BK-123-coupon --no-track origin/main   # new branch from the latest main
git fetch && git rebase origin/main        # every morning, and before opening the PR
# conflict: edit files, remove markers, then
git add src/Pricing.java && git rebase --continue
./mvnw -q test                             # always build and test after resolving
git rebase -i origin/main                  # squash "wip", "fix typo"
git push -u origin feature/BK-123-coupon   # the first time
git push --force-with-lease --force-if-includes   # later pushes, after a rebase
git revert 9f8e7d                          # undo on main: add an inverse commit
git reflog                                 # oops: find the hash, branch from it
```

- `git rebase origin/main` lifts your commits off and puts them back after the newest commit on `main`.
- Write `origin/main` in full, because the `main` on your machine is where it was when you last pulled.
- When the work is done, open a pull request (PR; GitLab calls it a merge request) so someone else can read it first.

## Resolving merge conflicts and rerunning the tests

**Git doesn't understand code, so deleting one side at random counts as resolved. Look at the original, then rerun the whole test suite.**

The discount was lost because both sides changed one line and whoever merged kept only one side.

1. Set `git config --global merge.conflictStyle zdiff3` so the file also shows the original from before either change.
2. Compare with the original to see what each side meant to add. If an AI helps, have it explain this before it edits.
3. Run the whole test suite, and not just the tests for the files you merged.

## Rebasing your own branch, merging into shared ones

**Rebase commits nobody else has built on. Once someone else uses them, only merge or revert.**

```mermaid
flowchart TD
  Q{"Has anyone built<br/>on these commits?"} -->|"no"| P["Rebase, reset, amend:<br/>go ahead"]
  Q -->|"yes"| S["Merge, revert:<br/>add commits, don't rewrite"]
  P --> F["Push again with<br/>--force-with-lease"]
```

| | Merge | Rebase |
| --- | --- | --- |
| Commits | Kept, plus one commit that joins them | Copied into new commits with new hashes (commit ids) |
| History | Shows the branches | One straight line that is easy to read |

If `main` has nothing new, a merge just moves the pointer forward (a fast-forward). For a PR full of small commits, press "Squash and merge". If each commit is clear and works by itself, keep them, so `git bisect` can find which one caused a bug.

After a rebase, push with `--force-with-lease` instead of `--force`: if someone has just pushed, it stops with `stale info`. An IDE's background `git fetch` can make it think you have seen their commits, so add `--force-if-includes`.

## Recovering lost commits with git reflog

**After a mistaken reset, `git reflog` can still find the commits. On a release branch, use `git revert` in the first place.**

| Command | What it does | Where to use it |
| --- | --- | --- |
| `git reset --hard` | Moves the branch to an older commit and overwrites your files | Your own branch, once everything you need is committed |
| `git revert` | Adds a commit that does the opposite of the bad one | Shared branches, nobody loses anything |

Find the hash from before the reset in `git reflog`, then run `git branch rescue <hash>`. This log exists only on your machine, keeps such commits for 30 days, and can't recover anything you never committed.

Turn on branch protection for `main` and the release branches: no force push, and changes only through a PR with green CI, for AI agents too.

## Choosing GitHub Flow, trunk-based or Git Flow

**For a web app you deploy often, choose GitHub Flow. Use Git Flow only when you maintain several versions at once.**

| Workflow | How it works | Fits when |
| --- | --- | --- |
| GitHub Flow | Branches of a day or two, a PR, merge when CI is green | You deploy a web app often |
| Trunk-based | Merge several times a day, hide unfinished features behind a feature flag (a switch in the code) | You have a test suite you can trust |
| Git Flow | Adds `develop` and `release/*` branches, many more steps | Phone apps, software installed at customers' sites |

## Exercises

### Exercise 1: Find the bug after an AI agent resolves a conflict

`main` has just added tax and `feature/coupon` adds a discount. The agent reports: "Resolved, kept both changes, build is green." Find the bug, think of a test that reveals it, and fix it.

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
The agent took the whole `feature/coupon` side and the tax is gone. A green build only tells you that the code compiles.

Test: 2 nights at 1,000,000 each, a discount of 100,000, `VAT_RATE = 1.08`. The agent's version returns 1,900,000, which is the price without tax.

The fix has to include both, but whether the discount comes before or after tax is up to whoever owns pricing, so ask first. If they choose `(price × nights − discount) × VAT_RATE`, the result is 2,052,000. Put the reason in the commit message.
::::

### Exercise 2: Recover commits lost to git push --force

A colleague says that 2 of their commits on `release/2.4` are gone. The log shows that the agent ran `git push --force origin release/2.4` at 14:05. On the agent's machine:

```text
$ git reflog show release/2.4
a11f0c2 release/2.4@{0}: reset: moving to HEAD~3
7be92d4 release/2.4@{1}: commit: fix(payment): retry IPN on 502
5c01e9a release/2.4@{2}: pull: Fast-forward
```

What happened, what do you do in the first 15 minutes, and where is the real fix?

::::deep[Solution to Exercise 2]
The agent moved the branch back by 3 commits and then overwrote the server. Those three are one commit of its own (`7be92d4`) and the two from your colleague that it had pulled just before.

Tell the team to stop pushing to `release/2.4`. On the agent's machine run `git branch rescue 7be92d4`, check that `git log a11f0c2..rescue` lists all three commits, then ask someone with the rights to push it back. If one is missing, take it from your colleague's machine or from the PR.

For the long run, forbid force pushes to `main` and `release/*`, don't let agents push to shared branches, and only use `git revert` to undo things there.
::::

## Useful phrases for interviews

- "I rebase my own branch to keep it up to date, but I never rewrite history that's already shared."
- "On a shared branch I'd rather revert than reset, because revert doesn't rewrite history."
- "Our team follows trunk-based development: branches live a day or two, and unfinished features stay behind flags."
- "After resolving a conflict, I rebuild and rerun the tests, because a clean merge can still be logically broken."
- "If I lose commits, the first thing I check is the reflog."
- "I'd use force-with-lease rather than a plain force push, so I can't overwrite a teammate's commits."
- "Git bisect found the offending commit in about ten steps, because every commit on main builds."
- "We squash-merge pull requests, so each feature lands as a single commit that's easy to revert."
