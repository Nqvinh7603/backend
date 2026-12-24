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

**Merge** keeps history as it happened, joining two branches with a **merge commit** (or a **fast-forward**). **Rebase** replays your commits on top of the target branch as **new commits with new hashes**, giving a straight history.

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

## 1. What does history look like?

Like two people continuing one story: merge joins the two parts and marks the seam; rebase rewrites your part as if it began after theirs.

```text
Before:       A ─ B ─ C          (main)
                   \
                    D ─ E        (feature)
After merge:  A ─ B ─ C ───── M  (M has two parents: C and E)
After rebase: A ─ B ─ C ─ D' ─ E'
```

## 2. Three ways to bring code in?

| | Merge | Rebase | Squash merge |
|---|---|---|---|
| History | true to reality, branched | straight | one commit per PR |
| Old hashes | kept | changed | individual commits lost |

Rebase is only dangerous when it rewrites commits **others depend on**.

## 3. How do you force push safely?

Rebasing a pushed branch needs a force push. Use `git push --force-with-lease`: it refuses if the remote has commits you haven't seen, so you don't erase others' work. A bare `--force` overwrites regardless.

## Follow-up questions

- **The same conflict on every commit while rebasing?** Set `git config rerere.enabled true` so Git remembers the resolution.
- **Any hole in `--force-with-lease`?** Yes: an IDE that fetches in the background keeps the lease satisfied, so you still overwrite commits you never saw. Add `--force-if-includes` (Git 2.30+).
- **When does squash fit?** Small, single-purpose PRs; big PRs lose their intermediate steps.
- **Trap:** "Rebase is dangerous in general." Only when it rewrites shared history.
