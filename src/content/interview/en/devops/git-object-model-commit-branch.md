---
status: hidden
title: "How does Git store data? What are a commit, a branch, the staging area and HEAD really?"
level: junior
access: pro
order: 110
subtopic: git
tier: extended
tags: [git, internals]
posts: [git, git-branching-merge-rebase]
related: [git-merge-vs-rebase, git-reset-revert-reflog-undo]
quiz:
  question: "Creating a new branch in a 2 GB repo is almost instant. Why?"
  options:
    - "Git only copies the files that differ from the current branch"
    - "A branch is just a small file holding one commit's hash"
    - "Git creates the branch first and copies the data in the background"
    - "Git stores the repo as diffs, so copying all of it is fast"
  answer: 1
  why: "A branch is a pointer: a small file under `refs/heads/` holding the latest commit's hash, so creating one copies no data. Commits store snapshots (blobs, trees), not diffs; packfile deltas are only a storage optimization."
  wrong:
    - "Creating a branch copies no files at all; the new branch points at the current commit."
    - "There is no background copy. Once one file with a hash is written, the branch is complete."
    - "Commits store snapshots, not diffs, and creating a branch does not copy the repo anyway."
---

## Short answer

Git stores objects addressed by hash: a blob is file content, a tree is a folder, and a commit points to the root tree and its parent. A branch is a small file holding the latest commit's hash.

```mermaid
flowchart TD
  H["HEAD"] --> B["refs/heads/main"]
  B --> C2["commit c2"]
  C2 -->|"parent"| C1["commit c1"]
  C2 --> T["root tree"]
  T --> F["blob: file content"]
```

**3 points to say:**

1. Blobs, trees and commits are addressed by hash.
2. Commits store snapshots, not diffs.
3. A branch is a pointer.

## 1. A commit stores a snapshot and reuses old blobs

A repo has 500 files in its root folder; you edit one and commit. Git writes one blob for the new content, one new tree and one commit. In the new tree, the other 499 files still point to their old blobs, because unchanged content keeps its hash.

```bash
git cat-file -p HEAD        # show a commit: tree, parent, author, message
```

Git does compress what objects have in common when it builds a packfile, but only to save disk space.

## 2. A branch is a file with one hash under `refs/heads`

`refs/heads/main` holds the hash of one commit. Creating a branch writes one more file like it, so it is almost instant even in a 2 GB repo. When you commit, Git writes the new hash into the branch you are on.

## 3. HEAD and the detached HEAD state

HEAD normally points to the branch you are on. Check out a commit directly and HEAD holds the hash itself, which is called a detached HEAD. Commits made there belong to no branch, so run `git switch -c some-branch` before you leave if you want to keep them.

## 4. The staging area decides what the next commit contains

`git commit` records only what `git add` has put in the staging area. If one file has both a bug fix and a renamed variable, `git add -p` lets you pick hunk by hunk and split them into two commits.

## Follow-up questions

- **What is a commit hash computed from?** Tree, parent, author, committer, timestamps and message. Change any and you get a new commit.
- **How is Git different from GitHub?** Git is the tool on your machine; GitHub hosts repos and adds pull requests, review and CI.
- **Trap:** `git show` prints a diff, so many people assume a commit stores one. Git computes it on the spot by comparing two snapshots.
