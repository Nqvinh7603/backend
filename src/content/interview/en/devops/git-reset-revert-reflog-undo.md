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

If the commit is on a shared branch, `git revert` adds a new commit that undoes it. If it isn't pushed yet, use `--amend` or `git reset`; both rewrite history. If a commit goes missing, look in `git reflog`.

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

## 1. Undo a pushed commit with `git revert`

The bad commit is on `main` and your teammates have pulled it. Run `git revert <commit>` and Git creates a commit that does the opposite; everyone pulls as usual and it's over.

If you reset `main` and force push instead, their machines still hold the bad commit. One of them pulls, pushes, and it is back.

## 2. Fix unpushed commits with `--amend` and `reset`

For a forgotten file or a typo in the message, use `git commit --amend`. It makes a new commit with a new hash, so leave it alone once you've pushed. To go back several commits use `git reset`; the modes differ in what they keep:

| Command | Branch | Staging area | Edited files |
|---|---|---|---|
| `--soft` | moves | kept | kept |
| `--mixed` (default) | moves | cleared | kept |
| `--hard` | moves | cleared | overwritten, edits lost |

To squash 3 commits into one, run `git reset --soft HEAD~3` and commit again.

## 3. Recover lost commits with `git reflog`

After an accidental `reset --hard`, the commit isn't gone yet. Git records every move of HEAD, so find the line from before the reset and go back:

```bash
git reflog                 # HEAD@{2}: commit: add payment retry
git reset --hard HEAD@{2}  # go back there, or
git branch rescue a1b2c3d  # rebuild a branch deleted by mistake
```

This journal exists only on your machine and is kept about 30–90 days. Edits you never staged or committed aren't in it, and after `reset --hard` they are gone for good.

## Follow-up questions

- **Finding the bad commit among 500?** `git bisect`, about 9 steps by halving.
- **Copying a commit to another branch?** Use `cherry-pick`; see [How to use git cherry-pick](https://steelreed.com/en/interview/devops/git-cherry-pick-usage/).
- **Reverting a merge commit?** `git revert -m 1 <merge>`. To merge that branch again later you must first revert the revert.
- **Trap:** Trusting reflog to save everything and running `reset --hard` with half-edited files around. The commits can be found again, the edits can't.
