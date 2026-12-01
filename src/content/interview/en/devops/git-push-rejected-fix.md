---
title: "Your push to the remote is rejected. How do you handle it?"
level: junior
access: free
order: 130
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
---

## Short answer

**Read the error first**: the most common case is **the remote has commits you don't** (`non-fast-forward`), fixed with `git pull --rebase`, run tests, push again. Other causes: **protected branch**, **server hook**, **permissions**, **file too large**.

```mermaid
flowchart TD
  E["push rejected"] --> M{"What does it say?"}
  M -->|"non-fast-forward"| P["pull --rebase, test, push"]
  M -->|"protected branch"| B["Push own branch, open PR"]
  M -->|"hook declined"| H["Read the remote: lines"]
  M -->|"403, Large files"| A["Fix access / use Git LFS"]
```

**3 points to say:**

1. **Non-fast-forward**: the remote moved on; `pull --rebase` (or fetch + merge), **rerun tests**, then push.
2. Use **`--force-with-lease`** only on **your own branch** after a rebase; never `--force` a shared branch.
3. A bad commit on a shared branch: **`git revert`**, don't rewrite history.

## 1. What does "non-fast-forward" mean?

```text
remote main:  A ─ B ─ C        (a colleague pushed C)
local main:   A ─ B ─ D        (you committed D on B)
git push  →  ! [rejected] main -> main (fetch first)
```

A push is accepted only when it **just adds commits to the tip of the branch** (a fast-forward). Accepting D would lose C, so Git refuses.

```bash
git pull --rebase origin main   # replay D on top of C → A-B-C-D'
# conflict: fix the files, git add, git rebase --continue
./mvnw test                     # your code now runs on the new base
git push
```

## 2. How do you read the other causes?

| Message | Cause | Fix |
|---|---|---|
| `protected branch`, `GH006` | Direct pushes are blocked | Push your own branch, open a PR |
| `pre-receive hook declined` | Server hook: missing review, commit format, a secret detected | Read the `remote:` lines above it |
| `Permission denied`, `403` | Wrong account, expired token, no write access | Check `git remote -v`, credentials |
| `GH001: Large files` | A file above the limit (GitHub: 100 MB) | Remove it from history, use Git LFS |

## 3. When is a force push acceptable?

- Only on **your own branch** after a rebase or a commit rewrite (`amend`, squash).
- Use **`git push --force-with-lease`**: it overwrites only if the remote **is still what you saw at your last fetch**; if someone pushed meanwhile it is refused instead of deleting their commits. Add `--force-if-includes` to close the gap when an IDE fetches in the background; details in [How merge and rebase differ](/en/interview/devops/git-merge-vs-rebase/).
- Shared branches (`main`, `develop`): **no force**; fix with `git revert`.

## Follow-up questions

- **Accidentally `--force`d away someone's commits?** They still have the commits locally; or find the hash in the `git reflog` of anyone who had it, and push it back.
- **A secret scan blocked the push?** Don't just delete it in a new commit; rewrite the commit that contains it (rebase), and **revoke the secret** since it may have leaked.
- **Trap:** "`pull` failed, so `push -f` is quicker." It is the quickest way to delete your colleagues' work.
