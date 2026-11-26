---
title: "How do merge and rebase differ? When should you squash, and when is force pushing safe?"
level: mid
access: free
order: 20
tags: [git, merge, rebase]
posts: [git-branching-merge-rebase]
related: [git-object-model-commit-branch, git-branching-strategy-trunk-vs-gitflow]
---

## Short answer

Merge preserves history and joins two branches with a merge commit (or fast-forwards if the target has not moved). Rebase replays your branch's commits on top of the target, creating new commits with new hashes and a linear history. Rule of thumb: rebase private branches nobody else uses, merge (or squash-merge via PR) into shared branches, and only force push with `--force-with-lease`.

## Deep dive

### Fast-forward vs merge commit

If `main` has no new commits since you branched, Git simply moves `main` to the tip of the feature branch (fast-forward). If both sides moved on, Git creates a merge commit with two parents. `--no-ff` forces a merge commit to keep a visible record of the feature.

### Conflicts

A conflict happens when both sides change the same lines (or one deletes a file the other modified). Git inserts `<<<<<<<`, `=======`, `>>>>>>>` markers; fix by hand, run the tests, `git add`, then `git commit` (merge) or `git rebase --continue`. With rebase the same conflict can recur commit after commit; `git rerere` remembers your resolutions.

### Comparison

| | Merge | Rebase | Squash merge |
|---|---|---|---|
| History | Accurate, branched | Linear | One commit per PR |
| Old hashes | Kept | Changed | Individual commits lost |
| Risk | Noisy history | Rewriting shared commits | Lost detail, coarser `git bisect` |

### Force pushing

After a rebase you must force push. `--force` overwrites whatever is on the remote; `--force-with-lease` only overwrites if the remote is still at the commit you last fetched, so you do not wipe out a teammate's fresh push.

## Tips & follow-ups

- Strong signal: the "golden rule" — never rebase commits already on a shared branch others build on.
- `git pull --rebase` on local branches avoids pointless "Merge branch main into main" commits.
- Squash merge suits small, single-purpose PRs; large PRs should keep meaningful commits or be split.
- Caveat: `--force-with-lease` is defeated if your IDE fetches in the background; add `--force-if-includes` (Git 2.30+).
- **Common misconception:** rebase is "dangerous" in general; it is only dangerous when it rewrites shared history.
