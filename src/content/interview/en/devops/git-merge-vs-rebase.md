---
status: hidden
title: "How do merge and rebase differ? When should you squash, and when is force pushing safe?"
level: mid
access: pro
order: 180
subtopic: git
tags: [git, merge, rebase]
posts: [git-branching-merge-rebase]
related: [git-object-model-commit-branch, git-branching-strategy-trunk-vs-gitflow]
quiz:
  question: "You rebased your own feature branch (pushed earlier) onto `main`. The push is now rejected. What is safe?"
  options:
    - "`git push --force` to overwrite the remote quickly"
    - "`git pull` to merge the old version in, then push again"
    - "`git push --force-with-lease` to that personal branch"
    - "`git push --force` to `main` to sync the two branches"
  answer: 2
  why: "Rebase changes hashes, so you must force push; `--force-with-lease` refuses if the remote has commits you have not seen, so you do not wipe others' work. Plain `--force` overwrites regardless, and `pull` merges the old commits back in as duplicates."
  wrong:
    - "The push goes through, but `--force` also overwrites remote commits you have not seen, such as a teammate's new push."
    - "`pull` merges the pre-rebase commits back in, so every change shows up twice in the history."
    - "`main` is shared, and a force push there wipes the team's commits; what you need to push is the feature branch."
---

## Short answer

Merge keeps history as it happened and joins two branches with a merge commit (or a fast-forward). Rebase replays your commits on top of the target branch as new commits with new hashes, so history is straight.

```mermaid
flowchart TD
  Q["Does anyone else use the branch?"] -->|"no: private branch"| R["Rebase onto main<br/>straight history"]
  Q -->|"yes: shared branch"| M["Merge or squash merge via PR"]
  R --> P["Pushed before?"]
  P -->|"yes"| F["push --force-with-lease"]
```

**3 points to say:**

1. Merge keeps history, rebase straightens it.
2. Rebase private branches, merge into shared ones.
3. Force push with `--force-with-lease`.

## 1. How merge and rebase change the history

The feature branch has two commits, D and E. Meanwhile `main` gained C.

```text
Before:       A ─ B ─ C          (main)
                   \
                    D ─ E        (feature)
After merge:  A ─ B ─ C ───── M  (M has two parents: C and E)
After rebase: A ─ B ─ C ─ D' ─ E'
```

Merge creates M and leaves the hashes of D and E alone, so you can still see that two people worked in parallel. Rebase copies D and E into D' and E' after C. The changes are the same, but to Git these are different commits.

## 2. Merge, rebase or squash for a pull request

While the PR is open and you are the only one on the branch, rebase onto `main` to catch up. To bring it into `main`, merge through the PR. Squash a small, single-purpose PR: it becomes one commit, which is also easy to `revert`. Squashing a big PR throws away the intermediate steps and makes a bad commit harder to find.

If someone else is working on the branch, don't rebase it. The commits they build on would be swapped for different ones.

## 3. Push after a rebase with `--force-with-lease`

After a rebase the remote still has the old D and E, so a normal push fails and you have to force it. Use `git push --force-with-lease`: it refuses if the remote has commits you haven't seen. A bare `--force` overwrites everything, including what a teammate pushed a minute ago.

## Follow-up questions

- **The same conflict on every commit while rebasing?** Set `git config rerere.enabled true` so Git remembers the resolution.
- **Any hole in `--force-with-lease`?** Yes. If your IDE fetches in the background, the lease still matches although you never looked at the new commits. Add `--force-if-includes` (Git 2.30+).
- **Trap:** Running a merging `git pull` when the push is rejected after a rebase brings the old D and E back, and every change sits in history twice.
