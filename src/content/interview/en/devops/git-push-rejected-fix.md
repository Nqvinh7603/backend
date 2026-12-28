---
status: hidden
title: "Your push to the remote is rejected. How do you handle it?"
level: junior
access: pro
order: 140
subtopic: git
tags: [git, push, force-with-lease]
posts: [git, git-branching-merge-rebase]
related: [git-clone-fetch-pull-rebase, git-merge-vs-rebase, git-reset-revert-reflog-undo]
quiz:
  question: "A push to a shared branch is rejected with `non-fast-forward`. What is the right fix?"
  options:
    - "`git push --force`, because the remote holds older history"
    - "Delete the local branch, re-clone, and copy the code over"
    - "Rename the local branch and push it under a new name"
    - "`git pull --rebase`, rerun the tests, then push again"
  answer: 3
  why: "Non-fast-forward means the remote has commits you do not; bring them in with `pull --rebase`, test, then push. Force pushing to a shared branch deletes other people's commits."
  wrong:
    - "The remote holds newer commits from other people, not older history. A force push would delete those commits."
    - "It is slow and makes it easy to copy over other people's changes. `git pull --rebase` does the job in one command."
    - "Your code lands on another branch and the shared branch still lacks it. You have to integrate sooner or later."
---

## Short answer

Read the error line first. Most often the remote has commits you don't (`non-fast-forward`): `git pull --rebase`, run the tests, push again. The rest are a protected branch, a server hook, permissions or a file that is too large.

```mermaid
flowchart TD
  E["push rejected"] --> M{"What does it say?"}
  M -->|"non-fast-forward"| P["pull --rebase, test, push"]
  M -->|"protected branch"| B["Push own branch, open PR"]
  M -->|"hook declined"| H["Read the remote: lines"]
  M -->|"403, Large files"| A["Fix access / use Git LFS"]
```

**3 points to say:**

1. Read the error before doing anything.
2. Non-fast-forward: `pull --rebase`, test, push again.
3. Never force push to a shared branch.

## 1. The `fetch first` and `non-fast-forward` errors

The line `! [rejected] main -> main (fetch first)` says the remote has commits your machine hasn't downloaded. If you already fetched and push anyway, the text in brackets becomes `non-fast-forward`; the cause is the same:

```text
remote main:  A ─ B ─ C        (a teammate pushed C)
local main:   A ─ B ─ D        (you committed D on B)
```

Accepting your push would drop C from the remote branch, so Git refuses. Bring C in, put D on top and push again:

```bash
git pull --rebase origin main   # D is replayed on top of C
./mvnw test                     # your code now runs on the new base
git push
```

Don't skip the tests. Two people editing different files get no conflict, yet the combination can still be broken.

## 2. Other push errors and how to fix them

| Message | Cause | Fix |
|---|---|---|
| `protected branch` | no direct pushes allowed | push a branch, open a PR |
| `pre-receive hook declined` | a server hook blocked it (secret found, bad format) | read the `remote:` lines |
| `Permission denied`, `403` | wrong account, expired token | check credentials |
| `Large files` | file over 100 MB on GitHub | remove it from the unpushed commits (amend, rebase), then use Git LFS |

## 3. When a force push is acceptable

After you rebase a branch only you use, a normal push is rejected and forcing it is the right move. Use `--force-with-lease`; the reason is in [Merge versus rebase](https://steelreed.com/en/interview/devops/git-merge-vs-rebase/).

## Follow-up questions

- **Accidentally `--force`d away someone's commits?** Their machine still has them; find them in `git reflog` and push again.
- **Blocked because of a secret?** Fix the commit that contains it and revoke the secret too, since it may have leaked.
- **Trap:** If `pull` reports a conflict and you reach for `push -f` to get it over with, your teammate's commit C disappears from `main`, and it may be a day before anyone notices.
