---
title: "How do you undo changes in Git: how do reset, revert, amend and reflog differ?"
level: mid
access: free
order: 30
tags: [git, reset, revert]
posts: [git-branching-merge-rebase, git]
related: [git-object-model-commit-branch, git-merge-vs-rebase]
---

## Short answer

`git revert` creates a new commit that inverts an earlier one, which is safe on shared branches. `git reset` moves the branch pointer back, rewriting history, so use it only on unpushed commits. `--amend` replaces the last commit with a new one. If you lose commits by accident, `git reflog` almost always saves you because objects are not deleted right away.

## Deep dive

### The three reset modes

| Command | Branch | Index | Working tree |
|---|---|---|---|
| `--soft` | Moved | Kept | Kept |
| `--mixed` (default) | Moved | Reset | Kept |
| `--hard` | Moved | Reset | Overwritten (uncommitted changes lost) |

`reset --soft HEAD~3` is a handy way to squash the last three commits into one.

### Revert vs reset

On a pushed `main`, always revert: history keeps moving forward and others can pull without conflicts. Reverting a merge commit needs `-m 1` to name the mainline parent.

### Amend and cherry-pick

- `commit --amend` fixes the message or adds a forgotten file to the last commit; it creates a new hash, so never amend commits already pushed to a shared branch.
- `cherry-pick` copies a commit to another branch (e.g. a hotfix onto a release branch). Risk: it creates a duplicate with a different hash, which can conflict or double-apply later; cherry-pick from `main` down to release, not the other way round.

### Recovering lost commits

```bash
git reflog                 # HEAD@{2}: commit: add payment retry
git reset --hard HEAD@{2}  # or
git branch rescue a1b2c3d  # for a branch deleted by mistake
```

Reflog is local only and kept for 90 days by default (30 days for entries no longer reachable from the current tip); changes that were never committed and got wiped by `reset --hard` cannot be recovered.

## Tips & follow-ups

- Follow-up: "Find the commit that caused a regression among the last 500?" — `git bisect start`, mark good/bad, about 9 steps (log2 500); `git bisect run ./test.sh` automates it.
- Strong signal: clearly separate "safe for shared history" (revert) from "rewrites history" (reset, amend, rebase).
- `git restore` and `git switch` (Git 2.23+) split up the overloaded `checkout` and are harder to misuse.
- **Common misconception:** `reset --hard` deletes commits permanently and immediately; they stay in the reflog until it expires and gc runs.
