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

Each feature gets a **short-lived branch** off the latest `main`, **small commits** with clear messages, then a push and a **Pull Request**. Merge only when CI is green and someone approved, then delete the branch.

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

## 1. The main commands

Like drafting on a separate page before copying into the shared notebook.

```bash
git switch main && git pull
git switch -c feat/cancel-order
git add -p && git commit -m "feat(order): allow cancel before shipping"
git push -u origin feat/cancel-order    # then open a PR
```

## 2. What are Conventional Commits?

The convention `type(scope): short description`:

- `feat`: a new feature; `fix`: a bug fix.
- `refactor`, `test`, `docs`, `chore`: no user-visible behavior change.
- Breaking change: add `!` (`feat(api)!: ...`) or a `BREAKING CHANGE:` line.

The payoff: `git log` reads at a glance, and tools generate changelogs and version bumps.

## Follow-up questions

- **`main` moved ahead of your branch?** Bring `main` into the branch (merge or rebase), resolve conflicts, rerun the tests.
- **Squash on merge?** Good when the branch commits are noisy; the PR becomes exactly one commit on `main`. The cost: intermediate steps are gone, so `git bisect` only narrows down to the PR.
- **A 2,000-line PR still unreviewed after two days?** Split it into small stacked PRs, one idea each; huge PRs get rubber-stamped and bugs slip through.
- **Trap:** "One end-of-day 'update code' commit for everything." It can't be reviewed or reverted piece by piece.
