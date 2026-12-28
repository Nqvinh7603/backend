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

`clone` creates the local repo, once. `fetch` downloads new commits into `origin/main` and leaves your branch and edited files alone. `pull` is fetch then merge; `pull --rebase` is fetch then rebase.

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

## 1. Checking a colleague's push with edits still open

You `clone`d the repo last week and have a few uncommitted files. `git fetch` only updates `origin/main`, your machine's record of the remote branch. Your branch and files stay as they are, so fetch, read the log, and when it looks fine commit your own work and integrate:

```bash
git fetch origin
git log --oneline HEAD..origin/main   # what the remote has that you don't
git rebase origin/main                # or git merge origin/main
```

## 2. `pull` integrates into the branch you are on

Say the remote gained C while you committed D, both growing from B:

```text
Remote: A ─ B ─ C        Local: A ─ B ─ D
pull:           A ─ B ─ C ─ M     (M: merge commit)
pull --rebase:  A ─ B ─ C ─ D'    (D replayed on C, new hash)
```

`git pull` joins the two with merge commit M. `git pull --rebase` puts D on top of C, which keeps history straight but turns D into a different commit with a different hash. On a personal branch go with rebase, set once with `git config --global pull.rebase true`, so the log doesn't fill up with merge commits that say nothing.

With no setting and both sides diverged like this, Git since about 2.33 stops and makes you choose `--rebase`, `--no-rebase` or `--ff-only`.

## Follow-up questions

- **`origin/main` versus `main`?** `origin/main` is the remote branch as of your last fetch; `main` is your branch.
- **Faster clones of big repos in CI?** `--depth 1` fetches only the latest commit. If the job needs tags or a diff against `main`, that history is missing; use `--filter=blob:none` there.
- **`pull` says it would overwrite your local changes?** Git stops before touching the files. Commit or `git stash` first, or run `git pull --rebase --autostash`.
- **Trap:** Rebase commits that others already build on and their hashes change, so after the next pull those people can easily see the same change twice.
