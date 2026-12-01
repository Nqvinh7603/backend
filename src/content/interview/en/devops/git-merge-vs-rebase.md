---
title: "How do merge and rebase differ? When should you squash, and when is force pushing safe?"
level: mid
access: free
order: 160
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

1. Merge keeps **true history**; rebase gives a **straight history** but **changes hashes**; squash turns a PR into one commit.
2. **Rebase private branches**, **merge/squash into shared ones**; rebase is only dangerous when it rewrites **shared** history.
3. Force push only with **`--force-with-lease`**; for conflicts that repeat during rebase, enable **`rerere`**.

## 1. Fast-forward vs merge commit?

- If `main` has no new commits since you branched: Git just **moves the `main` pointer** to the feature tip (fast-forward).
- If both moved on: Git creates **a merge commit with two parents**.
- `--no-ff` forces a merge commit to keep a trace of the feature.

## 2. How do the three ways of integrating compare?

| | Merge | Rebase | Squash merge |
|---|---|---|---|
| History | As it happened, with branches | Straight | One commit per PR |
| Old hashes | Kept | Changed | Individual commits lost |
| Risk | Messy history | Rewriting shared commits | Lost detail, coarser `git bisect` |

## 3. How do you resolve conflicts?

- Conflicts happen when both sides edit **the same lines** (or one deletes a file the other edits).
- Git marks `<<<<<<<`, `=======`, `>>>>>>>`; fix by hand, run tests, `git add`, then `git commit` (merge) or `git rebase --continue`.
- A rebase can hit the same conflict at each commit; **`git rerere`** remembers resolutions you've used.

## 4. How do you force-push safely?

```bash
git push --force-with-lease --force-if-includes
```

- `--force` overwrites whatever is on the remote.
- `--force-with-lease` overwrites only if the remote **is still at the commit you last fetched**.
- `--force-if-includes` (Git 2.30+) covers the case where an IDE **fetches in the background** and defeats the lease.

## Follow-up questions

- **The "golden rule" of rebasing?** Never rebase commits already on a shared branch that others build on.
- **Avoiding pointless merge commits on pull?** `git pull --rebase` for local branches.
- **Trap:** "Rebase is dangerous in general." It's dangerous only when rewriting shared history.

::::deep[When to squash and when to keep commits]
Squash merge suits **small, single-purpose PRs**: `main` gets one line per change and reverts are easy. Squashing a large PR loses the intermediate steps, and `git bisect` can only point to "this PR", not a specific commit; there, keep meaningful commits (tidied with interactive rebase before merging) or split the PR.
::::

::::deep[What history looks like after a merge and after a rebase]
```text
Before:        A ─ B ─ C          (main)
                    \
                     D ─ E        (feature)

After merge:   A ─ B ─ C ───── M  (main; M has two parents: C and E)
                    \         /
                     D ─ E ──┘

After rebase:  A ─ B ─ C ─ D' ─ E'   (feature replayed on C; D', E' are new commits)
```

After the rebase, bringing it into `main` is just a fast-forward. The old D and E stay in the reflog for a while if you need to rescue them.
::::
