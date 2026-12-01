---
title: "How do you undo changes in Git: how do reset, revert, amend and reflog differ?"
level: junior
access: free
order: 140
subtopic: git
tags: [git, reset, revert]
posts: [git-branching-merge-rebase, git]
related: [git-object-model-commit-branch, git-merge-vs-rebase, git-cherry-pick-usage]
quiz:
  question: "A bad commit was pushed to `main` and teammates have already pulled it. How do you undo it?"
  options:
    - "`git revert <commit>` to create a new commit that reverses it"
    - "`git reset --hard HEAD~1`, then `push --force` to `main`"
    - "`git commit --amend` to fix that commit, then push"
    - "`git reflog` to remove that commit from the remote history"
  answer: 0
  why: "Revert adds a reversing commit without rewriting history, so it is safe on shared branches. Reset and amend rewrite history and are only for unpushed commits; reflog is just a local journal."
---

## Short answer

**`git revert`** creates a **new commit that undoes** another, safe on shared branches. **`git reset`** moves the branch pointer back, **rewriting history**, so use it only on **unpushed** commits. If you lose a commit, **`git reflog`** almost always saves you.

```mermaid
flowchart TD
  Q["Want to undo a commit"] --> P{"Pushed to a shared branch?"}
  P -->|"yes"| V["git revert: inverse commit"]
  P -->|"no, last commit only"| A["git commit --amend"]
  P -->|"no, several commits"| R["git reset --soft/--mixed/--hard"]
  R -->|"oops"| L["git reflog, reset back"]
```

**3 points to say:**

1. **Revert** for shared history; **reset, amend** only for unpushed commits.
2. **`--soft`** keeps index and files, **`--mixed`** (default) resets the index, **`--hard`** overwrites the working tree.
3. **Reflog** recovers commits until they expire and gc runs, but **not uncommitted changes**.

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

## 3. When do you use amend?

- **`commit --amend`**: fix the message or add a forgotten file to the last commit; it creates a new hash, so **don't amend pushed commits** on a shared branch.
- To copy a commit to another branch, use `cherry-pick`; see [How to use git cherry-pick](/en/interview/devops/git-cherry-pick-usage/).

## 4. How do you recover a lost commit?

```bash
git reflog                 # HEAD@{2}: commit: add payment retry
git reset --hard HEAD@{2}  # go back there, or
git branch rescue a1b2c3d  # recreate a branch deleted by mistake
```

- The reflog is **local only** and kept **90 days** by default (entries unreachable from the current branch: **30 days**).
- Changes **never committed** and wiped by `reset --hard` **can't be recovered**.

## Follow-up questions

- **Finding the commit that caused a regression among 500?** `git bisect start`, mark good/bad, ~9 steps (log₂ 500); `git bisect run ./test.sh` automates it.
- **A less confusing command than `checkout`?** `git restore` and `git switch` (Git 2.23+) split up `checkout`'s jobs.
- **Trap:** "`reset --hard` deletes commits permanently right away." They remain in the reflog until it expires and gc runs.

::::deep[Grouping operations by how safe they are for shared history]
- **Safe for shared history**: `revert`, `merge`, new commits. They only add, never remove.
- **Rewriting history**: `reset`, `commit --amend`, `rebase`, `filter-repo`. They create new hashes; use them only on commits nobody else builds on, or when the whole team agrees (e.g. removing a committed secret, while rotating that secret immediately).
::::
