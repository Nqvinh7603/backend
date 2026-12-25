---
status: hidden
title: "What is git cherry-pick, how do you use it, and when should you avoid it?"
level: junior
access: pro
order: 170
subtopic: git
tier: extended
tags: [git, cherry-pick, hotfix]
posts: [git, git-branching-merge-rebase]
related: [git-reset-revert-reflog-undo, git-branching-strategy-trunk-vs-gitflow, git-merge-vs-rebase]
quiz:
  question: "A bug must be fixed on both `main` and `release/1.4`. Which direction should you go?"
  options:
    - "Fix on `release/1.4`, then cherry-pick it back to `main` later"
    - "Fix on `main`, then `cherry-pick -x` it down to `release/1.4`"
    - "Merge all of `main` into `release/1.4` to get the fix"
    - "Cherry-pick keeps the hash, so the branch you fix on does not matter"
  answer: 1
  why: "Fix on `main` first and pick it down to the release, so the fix is not forgotten in later versions; `-x` records the source commit. Merging `main` into the release drags in unreleased features, and cherry-pick always creates a new commit with a new hash."
  wrong:
    - "This direction is easy to forget: if the pick to `main` never happens, the next release ships the bug again."
    - "Merging `main` drags every unreleased feature into the release branch, not just the fix."
    - "Cherry-pick always creates a new commit with a new hash, so you need a clear direction and `-x` to trace the source."
---

## Short answer

`git cherry-pick <commit>` takes **one commit's changes** and **applies them to the current branch as a new commit** (different hash). Use it when you need **a few specific commits**, like bringing a fix from `main` down to a release branch.

```mermaid
flowchart TD
  M["main: bug-fix commit F"] -->|"git cherry-pick -x F"| R["release: commit F' new hash"]
  R --> C{"Conflict?"}
  C -->|"no"| D["Done"]
  C -->|"yes"| S["Fix, git add<br/>cherry-pick --continue"]
  C -->|"give up"| A["cherry-pick --abort"]
```



**3 points to say:**

1. It copies into a new commit, new hash.
2. Use `-x` to record the source.
3. Fix on `main`, then pick down to release.

## 1. How do you use it?

Like copying a good recipe from a friend's notebook into yours: their notebook is unchanged, yours gets a fresh copy.

```bash
git switch release/2.3
git cherry-pick -x 4f2a9c1          # -x adds "(cherry picked from commit 4f2a9c1)"
git cherry-pick a1b2c3d e4f5a6b     # several commits in order
git cherry-pick A^..B               # A through B, including A
```

On conflict: fix the files, `git add`, then `git cherry-pick --continue`; to cancel, `--abort`.

## 2. Which direction is right?

| Approach | Verdict |
|---|---|
| Fix on `main` → pick down to `release` | good: the fix always lives on the main branch |
| Fix on `release` → pick up to `main` | easy to forget; the bug returns next release |
| Picking dozens of commits regularly | avoid: use merge or rebase |

## 3. Why do conflicts happen?

The chosen commit may **depend on earlier commits** the target branch lacks. Then pick those base commits too, or fix by hand.

## Follow-up questions

- **Just merge `main` into release?** No; that drags in every unreleased feature.
- **Check whether a commit was picked?** `git cherry -v release/2.3 main`: `+` lines are `main` commits with no equivalent on release yet, `-` lines already have one.
- **Picking a merge commit?** You must name the parent with `-m 1`; picking the original commits is usually clearer.
- **Trap:** "Cherry-pick moves a commit to another branch." It **copies**; the original stays where it was.
