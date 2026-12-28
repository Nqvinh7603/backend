---
status: hidden
title: "You hit a merge conflict while updating your branch: how do you read the conflict markers and resolve it safely?"
level: junior
access: pro
order: 150
subtopic: git
tags: [git, merge-conflict, merge, rebase]
posts: [git-branching-merge-rebase]
related: [feature-branch-flow-commit-messages, git-merge-vs-rebase, git-push-rejected-fix]
quiz:
  question: "You just removed every conflict marker from `OrderService.java`. What is the best next step?"
  options:
    - "`git push --force` right away to save time"
    - "Pick \"Accept theirs\" for all remaining files to go faster"
    - "Commit now; CI will complain if something is wrong"
    - "Build and run the tests, then `git add` and finish the merge"
  answer: 3
  why: "No markers only means Git has no more questions, not that the logic is right: the two changes can still clash. Build and test locally first, then `git add` and commit or `rebase --continue`."
  wrong:
    - "The merge is neither finished nor checked; a force push can also overwrite other people's commits."
    - "Accept theirs throws away your side's changes in those files without reading them."
    - "No markers does not mean it still builds. A local check takes minutes; waiting for CI is slower and turns the branch red."
---

## Short answer

When two branches change the same lines, Git stops and asks you. Read both versions, write the correct one, remove the markers, build and test, then `git add`.

```mermaid
flowchart TD
  A["git merge origin/main"] --> B["Conflict in a file"]
  B --> C["Read both sides, ask the author if needed"]
  C --> D["Write the combination, remove markers"]
  D --> E["Build + test"]
  E --> F["git add, commit"]
```

**3 points to say:**

1. Understand both intents before editing.
2. No markers doesn't mean correct.
3. Too messy? `--abort` and start over.

## 1. Reading the conflict markers in a file

You run `git merge origin/main`, Git stops halfway and writes this into `OrderService.java`:

```text
<<<<<<< HEAD
BigDecimal fee = shipping.fee(cart);                 // your branch
=======
BigDecimal fee = shipping.fee(cart, customer.tier()); // main
>>>>>>> origin/main
```

Above `=======` is yours, below it is `main`. Someone on `main` made the shipping fee depend on the customer's tier. Keep your own line and the code may still run, but high-tier customers lose their discount. So find out what each side was trying to do and write a version that keeps both; if it isn't clear, ask the author.

Turn on `git config merge.conflictStyle zdiff3` (Git 2.35+, `diff3` on older versions) to also see the original from before either side changed it.

## 2. Building and testing after removing the markers

Git has no idea whether the code compiles. Build and run the tests locally first, and once they pass, `git add` and `git commit`. If your edits have become a mess, `git merge --abort` puts the branch back to where it was before the merge.

## 3. How to reduce merge conflicts

- Bring `main` into your branch often and keep PRs small.
- Put whole-file reformatting in its own PR.
- Lock files and generated files: rerun the generator, don't edit by hand.

## Follow-up questions

- **What changes during a rebase?** After fixing each commit, `git add` then `git rebase --continue`. The sides swap: `ours` is `main` and `theirs` is your commit.
- **The merge was clean but the build broke?** One side renamed a function and the other added a call to the old name. Git can't see that; only the build and tests catch it.
- **Trap:** Clicking "Accept ours" to be quick deletes what a colleague just did, and often nobody notices until it reaches production.
