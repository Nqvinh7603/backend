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

`git cherry-pick <commit>` takes one commit's changes and creates a new commit with them on the current branch. Use it when you need only a few specific commits, such as bringing a fix from `main` down to a release branch.

```mermaid
flowchart TD
  M["main: bug-fix commit F"] -->|"git cherry-pick -x F"| R["release: commit F' new hash"]
  R --> C{"Conflict?"}
  C -->|"no"| D["Done"]
  C -->|"yes"| S["Fix, git add<br/>cherry-pick --continue"]
  C -->|"give up"| A["cherry-pick --abort"]
```

**3 points to say:**

1. The new commit has a different hash.
2. `-x` records the source commit.
3. Fix on `main`, then pick down.

## 1. Bringing one fix from `main` to `release/2.3`

Version 2.3 is in production with a bug that commit `4f2a9c1` already fixed on `main`. But `main` also holds features that haven't shipped, so you take only that commit:

```bash
git switch release/2.3
git cherry-pick -x 4f2a9c1          # -x adds "(cherry picked from commit 4f2a9c1)"
git cherry-pick a1b2c3d e4f5a6b     # several commits in order
git cherry-pick A^..B               # A through B, including A
```

The original commit stays on `main`. The one on release has a different parent, so its hash differs too, and the line added by `-x` lets the next person find the source.

## 2. Fix on `main` first so the bug doesn't come back

If you fix on release and plan to pick the change up to `main` later, forgetting that second step puts the old bug in the next release. Fixing on `main` first means the main branch always has the fix.

If you find yourself picking dozens of commits on a schedule, the two branches really need syncing. Use merge or rebase for that.

## 3. Conflicts when the target branch lacks an earlier commit

The commit you picked may edit a function that an earlier commit added, and release doesn't have that function yet. Pick the earlier commit too, or fix the file by hand, `git add` it and run `git cherry-pick --continue`. To cancel, use `--abort`.

## Follow-up questions

- **Why not merge `main` into release?** Every unreleased feature would come along with the fix.
- **How do you check whether a commit was picked?** `git cherry -v release/2.3 main`: `+` lines have no equivalent on release yet, `-` lines do.
- **Can you pick a merge commit?** You must name the parent with `-m 1`; picking the original commits is usually clearer.
- **Trap:** Cherry-pick copies a commit and leaves the original in place. If you committed to the wrong branch, you still have to remove the commit there yourself.
