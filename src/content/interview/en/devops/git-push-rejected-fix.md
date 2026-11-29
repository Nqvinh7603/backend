---
title: "Your push to the remote is rejected. How do you handle it?"
level: junior
access: free
order: 130
subtopic: git
tags: [git, push, force-with-lease]
posts: [git, git-branching-merge-rebase]
related: [git-clone-fetch-pull-rebase, git-merge-vs-rebase, git-reset-revert-reflog-undo]
---

## Short answer

**Read the error message first**, because "rejected" has several causes. The most common is that **the remote has commits you don't have** (`fetch first` / `non-fast-forward`): `git pull --rebase` (or fetch and merge), rerun the tests, push again. Other cases: a **protected branch**, a **server-side hook** refusing it, **no permission**, a **file too large**. Use **`--force-with-lease`** only on your own branch after a rebase; never `--force` a shared branch.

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
- Use **`git push --force-with-lease`**: it overwrites only if the remote **is still what you saw at your last fetch**; if someone pushed meanwhile it is refused instead of deleting their commits.
- Shared branches (`main`, `develop`): **no force**; fix with `git revert`.

## Summary

- Read the message: fetch first, protected, hook, permission, large file.
- Non-fast-forward: `pull --rebase`, run tests, push.
- `--force-with-lease` instead of `--force`, only on your own branch.
- Shared branches: revert, don't rewrite history.

## Follow-up questions

- **Accidentally `--force`d away someone's commits?** They still have the commits locally; or find the hash in the `git reflog` of anyone who had it, and push it back.
- **A secret scan blocked the push?** Don't just delete it in a new commit; rewrite the commit that contains it (rebase), and **revoke the secret** since it may have leaked.
- **Trap:** "`pull` failed, so `push -f` is quicker." It is the quickest way to delete your colleagues' work.

::::deep[Why --force-with-lease still has a gap, and --force-if-includes]
`--force-with-lease` compares the remote with your **remote-tracking branch** (`origin/feature`). If a tool (an IDE) runs `git fetch` in the background, `origin/feature` already has someone else's new commit even though you never looked at it; the lease still "matches" and the force push deletes that commit.

Git 2.30 added **`--force-if-includes`**: it also checks that the commit at the remote tip is **already in your local history** (via the reflog), meaning you really integrated it.

```bash
git push --force-with-lease --force-if-includes
git config --global push.useForceIfIncludes true   # enable by default
```
::::
