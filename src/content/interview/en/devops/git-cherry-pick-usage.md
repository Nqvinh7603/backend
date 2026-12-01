---
title: "What is git cherry-pick, how do you use it, and when should you avoid it?"
level: junior
access: free
order: 150
subtopic: git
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
---

## Short answer

`git cherry-pick <commit>` takes **one commit's diff** against its parent and **applies it to the current branch as a new commit** (different hash). Use it when you need **a few specific commits**, such as bringing a hotfix from `main` to a release branch, not to keep two branches in sync.

```mermaid
flowchart TD
  M["main: bug-fix commit F"] -->|"git cherry-pick -x F"| R["release: commit F' new hash"]
  R --> C{"Conflict?"}
  C -->|"no"| D["Done"]
  C -->|"yes"| S["Fix, git add<br/>cherry-pick --continue"]
  C -->|"give up"| A["cherry-pick --abort"]
```

**3 points to say:**

1. Cherry-pick **copies** a change into a **new commit with a new hash**; the original stays on its branch.
2. Use **`-x`** to record the source; `A^..B` to include A; on conflict, `--continue`, `--skip`, `--abort`.
3. **Fix on `main`, then pick down to release**, so the fix is never forgotten; for regular bulk syncing use merge or rebase.

## 1. Common ways to use it?

```bash
git switch release/2.3
git cherry-pick -x 4f2a9c1          # one commit; -x records "(cherry picked from commit 4f2a9c1)"
git cherry-pick a1b2c3d e4f5a6b     # several commits, in the order written
git cherry-pick A..B                # the commits after A up to B (NOT including A)
git cherry-pick A^..B               # including A
git cherry-pick -n 4f2a9c1          # apply the change without committing, to combine or edit
```

## 2. What do you do on a conflict?

```bash
# fix the conflicting files
git add <file>
git cherry-pick --continue    # move on to the next commit
git cherry-pick --skip        # drop the failing commit
git cherry-pick --abort       # cancel the whole run, back to the starting state
```

Conflicts are common when the picked commit **depends on an earlier commit** the target branch doesn't have: pick that base commit too, or fix it by hand.

## 3. Which direction is right?

| Approach | Verdict |
|---|---|
| Fix on `main` → pick down to `release` | Preferred: the fix is always on the main line and can't be forgotten |
| Fix on `release` → pick up to `main` | Easy to forget, and the bug returns in the next release |
| Picking dozens of commits regularly between two branches | Avoid: use merge or rebase |

## 4. Can you cherry-pick a merge commit?

Yes, but you must say **which parent is the base** for the diff: `git cherry-pick -m 1 <merge-commit>` (parent 1 is usually the branch that was merged into). Picking the individual commits of that branch is often simpler.

## Follow-up questions

- **What happens when the branch with the picked commit is merged later?** Git usually sees the identical change and does not conflict, but history has two commits with the same content; if the surrounding code changed, it still conflicts.
- **How do you check whether a commit was already picked?** `git cherry -v release/2.3 main` lists commits on `main` that have no equivalent on release (marked `+`).
- **Trap:** "Cherry-pick moves a commit to another branch." It **copies** it; the original stays on its branch.

::::deep[A production hotfix with a release-branch workflow]
1. Branch from `main`, write a reproducing test, fix, merge the PR into `main` (full CI).
2. `git switch release/2.3 && git cherry-pick -x <hash>`.
3. Run CI on the release branch, tag `v2.3.1`, deploy.
4. Record the original and picked hashes in the ticket for audit.

If your CI/CD supports it (GitHub Actions, GitLab), automate it with a "backport release/2.3" label on the PR: a bot opens a cherry-pick PR to the release branch and asks a human when it conflicts.
::::
