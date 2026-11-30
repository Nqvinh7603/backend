---
title: "How do you undo changes in Git: how do reset, revert, amend and reflog differ?"
level: junior
access: free
order: 140
subtopic: git
tags: [git, reset, revert]
posts: [git-branching-merge-rebase, git]
related: [git-object-model-commit-branch, git-merge-vs-rebase]
---

## Short answer

**`git revert`** creates **a new commit that undoes** another one, safe on shared branches. **`git reset`** moves the branch pointer back, i.e. **rewrites history**, so use it only for commits **not yet pushed**. `--amend` replaces the last commit with a new one. If you lose a commit by accident, **`git reflog`** almost always recovers it.

## 1. How do the three reset modes differ?

| Command | Branch | Index | Working tree |
|---|---|---|---|
| `--soft` | Moves | Kept | Kept |
| `--mixed` (default) | Moves | Reset | Kept |
| `--hard` | Moves | Reset | Overwritten (uncommitted changes lost) |

`reset --soft HEAD~3` is a common way to **squash 3 commits** into one.

## 2. Revert or reset?

- On a **pushed** `main`: always **revert**; history keeps moving forward and others pull without conflicts.
- Reverting **a merge commit** needs `-m 1` to name the mainline parent.

## 3. When do you use amend and cherry-pick?

- **`commit --amend`**: fix the message or add a forgotten file to the last commit; it creates a new hash, so **don't amend pushed commits** on a shared branch.
- **`cherry-pick`**: copy a commit to another branch (a hotfix onto a release branch). It creates a copy with **a different hash**, which can conflict or duplicate later; cherry-pick **from `main` down to release**, not the other way.

## 4. How do you recover a lost commit?

```bash
git reflog                 # HEAD@{2}: commit: add payment retry
git reset --hard HEAD@{2}  # go back there, or
git branch rescue a1b2c3d  # recreate a branch deleted by mistake
```

- The reflog is **local only** and kept **90 days** by default (entries unreachable from the current branch: **30 days**).
- Changes **never committed** and wiped by `reset --hard` **can't be recovered**.

## Summary

- Revert for shared history; reset and amend for unpushed commits.
- soft keeps everything, mixed resets the index, hard overwrites the working tree.
- Cherry-pick from main down to release.
- Reflog rescues commits, not uncommitted changes.

## Follow-up questions

- **Finding the commit that caused a regression among 500?** `git bisect start`, mark good/bad, ~9 steps (log₂ 500); `git bisect run ./test.sh` automates it.
- **A less confusing command than `checkout`?** `git restore` and `git switch` (Git 2.23+) split up `checkout`'s jobs.
- **Trap:** "`reset --hard` deletes commits permanently right away." They remain in the reflog until it expires and gc runs.

::::deep[Grouping operations by how safe they are for shared history]
- **Safe for shared history**: `revert`, `merge`, new commits. They only add, never remove.
- **Rewriting history**: `reset`, `commit --amend`, `rebase`, `filter-repo`. They create new hashes; use them only on commits nobody else builds on, or when the whole team agrees (e.g. removing a committed secret, while rotating that secret immediately).
::::
