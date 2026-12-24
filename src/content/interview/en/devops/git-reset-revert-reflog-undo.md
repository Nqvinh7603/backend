---
status: hidden
title: "How do you undo changes in Git: how do reset, revert, amend and reflog differ?"
level: junior
access: pro
order: 160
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
  wrong:
    - "This rewrites `main` history teammates already pulled: their clones diverge and a later push can bring the bad commit back."
    - "`--amend` replaces the commit with a new one, which also rewrites history; a normal push is rejected."
    - "`reflog` is only a journal of HEAD on your machine; it cannot change or delete anything on the remote."
---

## Short answer

**`git revert`** creates a **new commit that undoes** another, safe for shared branches. **`git reset`** moves the branch back to an older commit, **rewriting history**, so use it only for **unpushed** commits. Lost a commit? **`git reflog`** almost always saves you.

```mermaid
flowchart TD
  Q["Want to undo a commit"] --> P{"Pushed to a shared branch?"}
  P -->|"yes"| V["git revert: inverse commit"]
  P -->|"no, last commit only"| A["git commit --amend"]
  P -->|"no, several commits"| R["git reset --soft/--mixed/--hard"]
  R -->|"oops"| L["git reflog, reset back"]
```



**3 points to say:**

1. Revert for shared branches.
2. Reset and amend only for unpushed commits.
3. Reflog saves commits, not uncommitted files.

## 1. How do the three reset modes differ?

Like fixing a diary: revert adds a line "yesterday's entry was wrong, here's the fix"; reset tears out the page, fine only if nobody has read it.

| Command | Branch | Staging area | Edited files |
|---|---|---|---|
| `--soft` | moves | kept | kept |
| `--mixed` (default) | moves | cleared | kept |
| `--hard` | moves | cleared | **overwritten, edits lost** |

`reset --soft HEAD~3` is a common way to squash 3 commits into one.

## 2. Revert or reset?

- A commit already pushed to `main` and pulled by teammates: always **revert**.
- `commit --amend` fixes the last commit (message, forgotten file); it makes a new hash, so **don't amend pushed commits**.

## 3. How do you recover a lost commit?

```bash
git reflog                 # HEAD@{2}: commit: add payment retry
git reset --hard HEAD@{2}  # go back there, or
git branch rescue a1b2c3d  # rebuild a branch deleted by mistake
```

The reflog **exists only on your machine** and is kept about 30–90 days. Edits **never staged or committed** and wiped by `reset --hard` can't be recovered.

## Follow-up questions

- **Finding the bad commit among 500?** `git bisect`, about 9 steps by halving.
- **Copying a commit to another branch?** Use `cherry-pick`; see [How to use git cherry-pick](https://steelreed.com/en/interview/devops/git-cherry-pick-usage/).
- **Reverting a merge commit?** `git revert -m 1 <merge>`. To merge that branch again later you must first revert the revert, otherwise Git treats those commits as already merged.
- **Trap:** "`reset --hard` deletes commits forever, immediately." They stay in the reflog for a while.
