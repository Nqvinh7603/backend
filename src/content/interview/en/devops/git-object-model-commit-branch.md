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

Git stores everything as **objects addressed by hash**: a **blob** is file content, a **tree** is a folder, a **commit** points to the root tree and its parent. A **branch** is just **a small file holding the hash** of the latest commit.

```mermaid
flowchart TD
  H["HEAD"] --> B["refs/heads/main"]
  B --> C2["commit c2"]
  C2 -->|"parent"| C1["commit c1"]
  C2 --> T["root tree"]
  T --> F["blob: file content"]
```



**3 points to say:**

1. Blobs, trees, commits are addressed by hash.
2. Commits store snapshots, not diffs.
3. A branch is a pointer, nearly free to create.

## 1. Does a commit store a snapshot or a diff?

Like a photo album of your house, one picture per day: each is the whole house, but unchanged items reuse the same small old photo, so the album doesn't balloon.

- A commit stores a **snapshot** of the whole folder tree.
- Unchanged files make the new tree **point to the same old blob** (same hash).
- Compressing differences happens only when Git packs objects, as a storage optimization.

```bash
git cat-file -p HEAD        # show a commit: tree, parent, author, message
```

## 2. What are branches and HEAD?

- `refs/heads/main` holds **one hash**; a new commit just moves this pointer, so creating a branch in a 2 GB repo is instant.
- **HEAD** points to the current branch.
- Checking out a commit directly makes HEAD point at a hash (**detached HEAD**); commits made then need `git switch -c` to be kept.

## 3. What's the staging area for?

Choosing which changes go into a commit: `git add -p` picks **hunk by hunk**, splitting a pile of edits into meaningful commits.

## Follow-up questions

- **What is a commit hash computed from?** Tree, parent, author, time, message; change anything and it's a new commit.
- **Git versus GitHub?** Git is the tool on your machine; GitHub hosts repos with pull requests, review, CI.
- **Trap:** "A commit stores a diff from the previous one." It stores a snapshot.
