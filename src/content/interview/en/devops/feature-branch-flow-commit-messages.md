---
status: hidden
title: "Walk through building a feature with Git: branch, commits, PR. How should commit messages be written?"
level: junior
access: pro
order: 130
subtopic: git
tags: [git, feature-branch, conventional-commits, pull-request]
posts: [git, git-branching-merge-rebase]
related: [git-clone-fetch-pull-rebase, merge-conflict-resolution, code-review-purpose-pr-preparation]
quiz:
  question: "You just fixed the shipping fee being wrong for an empty cart. Which commit message follows Conventional Commits?"
  options:
    - "`update code`"
    - "`fix(shipping): return zero fee for empty cart`"
    - "`Fixed bug #2 + refactor + reformat files`"
    - "`feat: fix bug`"
  answer: 1
  why: "The `type(scope): description` form, with `fix` for a bug fix and a description of what changed. `feat` is for new features; mixing a fix, a refactor and formatting in one commit makes review and revert hard."
  wrong:
    - "It has no `type` and does not say what changed, so it does not follow `type(scope): description`."
    - "It has no leading `type:` and packs three things into one commit, which is hard to review and to revert."
    - "Right shape, wrong `type`: a bug fix uses `fix`, `feat` is for new features. The description does not say what was fixed either."
---

## Short answer

Cut a short-lived branch from the latest `main`, commit small pieces with clear messages, push and open a Pull Request. Merge once CI is green and someone has approved, then delete the branch. Messages follow `type(scope): description`.

```mermaid
flowchart TD
  A["pull latest main"] --> B["switch -c feat/cancel-order"]
  B --> C["small commits, clear messages"]
  C --> D["push, open PR"]
  D --> E["green CI + review"]
  E --> F["merge, delete branch"]
```

**3 points to say:**

1. Short-lived branches, fewer conflicts.
2. One idea per commit.
3. Merge through a PR, never push straight to `main`.

## 1. Create a branch, commit in pieces, open a PR

Pull `main` first so the branch doesn't start from old code. When a piece works, commit that piece instead of saving everything for the end of the day.

```bash
git switch main && git pull
git switch -c feat/cancel-order
git add -p && git commit -m "feat(order): allow cancel before shipping"
git push -u origin feat/cancel-order    # then open a PR
```

`git add -p` asks about each chunk before it goes into the commit, which keeps out the log line you added while debugging.

In the PR, say briefly what changed, why, and how you tested it, so the reviewer doesn't have to guess.

## 2. Write commit messages with Conventional Commits

Six months later someone reads `git log` to find the commit that broke the shipping fee, and `update code` tells them nothing. `fix(shipping): return zero fee for empty cart` answers in one line. That is the Conventional Commits format, and it starts with the type of change:

- `feat` for a new feature, `fix` for a bug fix.
- `refactor`, `test`, `docs`, `chore` when users see no difference.
- Add `!`, as in `feat(api)!: ...`, or a `BREAKING CHANGE:` line when compatibility breaks.

Stick to the format and tools can generate the changelog and bump the version for you.

## Follow-up questions

- **`main` moved ahead of your branch?** Bring `main` into the branch (merge or rebase), resolve conflicts, rerun the tests.
- **Squash on merge?** Good when the branch commits are noisy; the PR becomes exactly one commit on `main`. The cost: intermediate steps are gone, so `git bisect` only narrows down to the PR.
- **A 2,000-line PR still unreviewed after two days?** Split it into small stacked PRs, one idea each; huge PRs get rubber-stamped and bugs slip through.
- **Trap:** Put a fix, a refactor and reformatting in one commit, and if the fix causes trouble, reverting it throws away the other two as well.
