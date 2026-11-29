---
title: "How do git clone, fetch, pull and pull --rebase differ?"
level: junior
access: free
order: 120
subtopic: git
tags: [git, fetch, pull, rebase]
posts: [git, git-branching-merge-rebase]
related: [git-merge-vs-rebase, git-object-model-commit-branch, git-reset-revert-reflog-undo]
---

## Short answer

**`clone`** creates a new local repo from a remote, **once**, when you start. **`fetch`** downloads new commits, branches and tags and updates the **remote-tracking branches** (`origin/main`) **without touching** your current branch or working files. **`pull`** = **fetch + merge** into the current branch; **`pull --rebase`** = **fetch + rebase**: it replays your local commits on top of the remote's new ones, giving a straight history without stray merge commits.

## 1. What do the four commands do to your repo?

| Command | Creates a repo | Updates `origin/*` | Changes your branch | Changes working files |
|---|---|---|---|---|
| `git clone <url>` | Yes | Yes | Creates the default branch | Yes (first time) |
| `git fetch` | No | Yes | No | No |
| `git pull` | No | Yes | Merges into it | Yes |
| `git pull --rebase` | No | Yes | Rebases on top | Yes |

## 2. When do you fetch first and integrate afterwards?

```bash
git fetch origin
git log --oneline HEAD..origin/main   # what the remote has that you don't
git diff HEAD...origin/main           # their changes since the branch point
git rebase origin/main                # or git merge origin/main
```

Use it on important branches, when you fear conflicts, or when you want to look before deciding.

## 3. How do pull and pull --rebase shape history?

```text
Remote: A ─ B ─ C        Local: A ─ B ─ D

pull:           A ─ B ─ C ─ M     (M: merge commit "Merge branch 'main' of …")
                     \     /
                      D ──┘
pull --rebase:  A ─ B ─ C ─ D'    (D replayed on C, new hash)
```

Conflicts during a rebase: fix the files, `git add`, `git rebase --continue`; to give up, `git rebase --abort`.

## 4. What defaults should you configure?

```bash
git config --global pull.rebase true      # pull always rebases
git config --global rebase.autoStash true # stash uncommitted changes and restore them
```

Recent Git **refuses to pull** with "Need to specify how to reconcile divergent branches" when both sides have diverged and you haven't chosen `pull.rebase` or `pull.ff`.

## Summary

- clone: the first time; fetch: download only, safe.
- pull = fetch + merge; pull --rebase = fetch + rebase.
- Fetch first when you want to look before integrating.
- Set `pull.rebase true` for personal branches.

## Follow-up questions

- **How does `origin/main` differ from `main`?** `origin/main` is a snapshot of the remote branch as of the last fetch; `main` is your local branch.
- **Cloning a big repo quickly in CI?** `--depth 1` (shallow) or `--filter=blob:none` (partial clone, blobs fetched on demand).
- **Trap:** "`pull --rebase` is safe on any branch." It rewrites **unpushed local commits**; don't rebase commits others already build on.

::::deep[Push rejected because the remote moved ahead]
`! [rejected] main -> main (fetch first)` means the remote has commits you don't. The right move: `git pull --rebase` (or fetch then rebase), rerun the tests, then `git push`. Don't reflexively `git push --force`: it deletes other people's commits on the remote. If the branch is yours alone and you really rebased, use `--force-with-lease` so you don't overwrite what you haven't seen.
::::
