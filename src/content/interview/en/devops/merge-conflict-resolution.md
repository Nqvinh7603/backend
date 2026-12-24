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

A conflict happens when two branches **change the same lines** and Git can't choose. Open the file, **understand both changes**, write the correct combination, remove the markers, **build and run the tests**, then `git add` and finish.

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

## 1. How do you read the markers?

Like two people editing the same sentence in a document: you read both, then write the final sentence.

```text
<<<<<<< HEAD
BigDecimal fee = shipping.fee(cart);                 // your branch
=======
BigDecimal fee = shipping.fee(cart, customer.tier()); // main
>>>>>>> origin/main
```

The right result usually combines both intents rather than picking a side. Turn on `git config merge.conflictStyle zdiff3` (Git 2.35+; `diff3` on older versions) to also see the common base, which makes each side's intent clearer.

## 2. Tips to get fewer conflicts

- Bring `main` into your branch often and keep PRs small.
- Don't mix reformatting a whole file with logic changes.
- Generated files and lock files: don't edit by hand, rerun the generator.

## Follow-up questions

- **What changes during a rebase?** After fixing each commit, `git add` then `git rebase --continue`; to give up, `git rebase --abort`. The sides are swapped: during a rebase `ours` is the target branch (`main`) and `theirs` is your commit.
- **A clean merge that still breaks the build?** A semantic conflict: one side renames a function, the other adds a call to the old name. Git can't see it; only the build and tests catch it.
- **Conflicts resolved by AI?** Review the diff like new code and run the tests; AI often keeps one side and drops the other.
- **Trap:** "Just pick 'Accept ours' to be quick." You've silently deleted a colleague's change.
