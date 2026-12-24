---
title: "How do git clone, fetch, pull and pull --rebase differ?"
level: junior
access: pro
order: 120
subtopic: git
tags: [git, fetch, pull, rebase]
posts: [git, git-branching-merge-rebase]
related: [git-merge-vs-rebase, git-object-model-commit-branch, git-reset-revert-reflog-undo]
quiz:
  question: "You have uncommitted edits and want to see what colleagues pushed to `main` without touching your branch. What do you use?"
  options:
    - "`git fetch`, then look at `git log HEAD..origin/main`"
    - "`git pull`, because it only downloads and does not integrate"
    - "`git clone` the repo again into the current directory"
    - "`git pull --rebase`, because rebase does not change the local branch"
  answer: 0
  why: "`fetch` only updates `origin/main` and never touches your branch or working files. `pull` is fetch + merge (or rebase with `--rebase`), so it integrates into your current branch."
  wrong:
    - "`git pull` is a fetch followed by a merge into the current branch, so it does integrate."
    - "`git clone` refuses a directory that already has files. It is for creating the local repo the first time."
    - "Rebase rewrites your local commits on top of `origin/main`, so it does change your branch."
---

## Short answer

**`clone`** creates a local repo from a remote, **once**. **`fetch`** only downloads and updates **`origin/main`**, **without touching** your branch or edited files. **`pull`** = fetch + merge; **`pull --rebase`** = fetch + rebase.

```mermaid
flowchart TD
  R["Remote"] -->|"git clone, first time"| L["Local repo"]
  R -->|"git fetch"| O["origin/main updated<br/>your branch untouched"]
  O -->|"merge: pull"| M["main gets merge commit"]
  O -->|"rebase: pull --rebase"| B["Local commits replayed<br/>on top, straight history"]
```



**3 points to say:**

1. `fetch` is always safe.
2. `pull` is fetch, then integrate.
3. Rebase only unpushed commits.

## 1. What do the four commands do?

Like newspapers: `clone` is your first subscription; `fetch` puts today's paper on the table unread; `pull` takes it and reads it right away, merging it into what you know.

| Command | Updates `origin/*` | Changes your branch |
|---|---|---|
| `git fetch` | yes | no |
| `git pull` | yes | merges in |
| `git pull --rebase` | yes | puts your commits on top |

## 2. Look before integrating?

```bash
git fetch origin
git log --oneline HEAD..origin/main   # what the remote has that you don't
git rebase origin/main                # or git merge origin/main
```

## 3. How does history differ?

```text
Remote: A ─ B ─ C        Local: A ─ B ─ D
pull:           A ─ B ─ C ─ M     (M: merge commit)
pull --rebase:  A ─ B ─ C ─ D'    (D replayed on C, new hash)
```

Set `git config --global pull.rebase true` for personal branches. Without that setting, once both sides have diverged, recent Git (since about 2.33) no longer merges silently: `git pull` stops and makes you choose `--rebase`, `--no-rebase` or `--ff-only`.

## Follow-up questions

- **`origin/main` versus `main`?** `origin/main` is a snapshot of the remote branch at the last fetch; `main` is your branch.
- **Faster clones of big repos in CI?** `--depth 1` fetches only the latest commit. The cost: `git describe`, tag-based versions and diffs against `main` lack history; use `--filter=blob:none` there.
- **`pull` says it would overwrite your local changes?** Git stops before touching the files; commit or `git stash` first, or run `git pull --rebase --autostash`.
- **Trap:** "`pull --rebase` is safe on any branch." It rewrites unpushed commits; don't rebase commits others depend on.
