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

Two people change the `totalPrice` method, each on a separate branch, and both branches wait three weeks before they are merged. Git reports conflicts in 12 files. Everything gets resolved, the build is green, it goes live, and prices no longer include the discount. The next day someone wants to go back to an older version, types `git reset --hard` and then `git push --force` on the release branch. Two of a colleague's commits disappear from the server.

A branch is a separate line of work where you can change things without touching the shared code on `main`. Follow one branch from creation to merge, and you will meet both of these problems on the way.

## One branch, from creation to pull request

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

`git rebase origin/main` lifts your commits off and puts them back after the newest commit on `main`. Do it every morning and you are only a few commits behind each time, so any conflict is small. Write `origin/main` in full, because the `main` on your machine is still where it was when you last pulled. When I tried it with new commits on the server, `git rebase main` still answered "is up to date".

When the work is done, open a pull request (PR), which asks to merge your branch into `main` so that someone else can read it first. GitLab calls it a merge request.

## No markers left, and the price is still wrong

A conflict happens when both sides change the same place. Git puts both versions in the file, separated by `=======`, and waits for you to decide. It doesn't understand the code, so if you delete one side at random, it considers the conflict resolved. That is how the discount at the top of this post was lost: one side added it, the other changed something else on the same line, and whoever merged kept only one side.

With `git config --global merge.conflictStyle zdiff3`, the file also shows the original version from before either change. Only by looking at the original can you see what each side meant to add. Then run the whole test suite, and not just the tests for the files you merged. An AI can help with the merge, but have it explain what each side changed from the original before it edits anything, and check that yourself.

## Rebase your own branch, merge into shared ones

A merge keeps the commits from both sides and adds one commit that ties them together. If `main` has nothing new, Git just moves the pointer forward, which is called a fast-forward. A rebase copies your commits into new ones with new hashes (a commit's id), and in return the history is one straight line that is easy to read.

```mermaid
flowchart TD
  Q{"Has anyone built<br/>on these commits?"} -->|"no"| P["Rebase, reset, amend:<br/>go ahead"]
  Q -->|"yes"| S["Merge, revert:<br/>add commits, don't rewrite"]
  P --> F["Push again with<br/>--force-with-lease"]
```

On a branch only I work on, I rebase. To bring it into `main`, press "Squash and merge" on the PR if it is full of small scrappy commits, and the whole PR becomes one commit. If each commit is clear and works by itself, keep them, so that `git bisect` can later find exactly which one caused a bug.

After a rebase, `git push` is rejected because the server still has the old commits. This is when you need to overwrite, and you do it with `--force-with-lease` instead of `--force`. If someone has just pushed to that branch, it stops and reports `stale info`. An IDE that runs `git fetch` in the background can make it think you have seen the new commits, and adding `--force-if-includes` still blocks the push.

## Getting the two commits back

`git reset --hard` moves the branch back to an older commit and overwrites the files on your machine. On your own branch that is fine, as long as you have committed everything you want to keep. On a release branch, the right command is `git revert`. It adds a commit that does the opposite of the bad one, and nobody loses anything.

If it has already happened, open `git reflog`. Git writes down every place your branch has been, including commits that are no longer on any branch. Find the hash from before the reset, run `git branch rescue <hash>`, and you have them again. This log exists only on your machine, keeps such commits for 30 days, and can't recover anything you never committed.

To avoid needing a rescue, turn on branch protection for `main` and the release branches: no force push, and changes only through a PR with green CI (a machine that builds the code and runs the tests). Don't give an AI agent the right to push straight to those branches.

## Keep branches to a day or two

If you deploy a web app often, I would choose the simplest way: short branches, a PR, and a merge into `main` when CI is green. It is called GitHub Flow. One step further is trunk-based development, where you merge several times a day and hide unfinished features behind a switch in the code (a feature flag). That needs a test suite you can trust.

Git Flow adds a `develop` branch and `release/*` branches, and it is much heavier. It fits when you have to keep several versions alive at once, such as a phone app or software installed at customers' sites.

## Exercises

### Exercise 1: "Kept both changes"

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

### Exercise 2: Commits that vanished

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
