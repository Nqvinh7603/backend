---
title: "How does Git store data? What are a commit, a branch, the staging area and HEAD really?"
level: junior
access: free
order: 110
subtopic: git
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
---

## Short answer

Git is a **content-addressed object store**: a **blob** holds file content, a **tree** lists a directory, a **commit** points to a root tree plus parents. A **branch** is just a **small file holding the hash** of the latest commit; **HEAD** points to the current branch.

```mermaid
flowchart TD
  H["HEAD"] --> B["refs/heads/main"]
  B --> C2["commit c2"]
  C2 -->|"parent"| C1["commit c1"]
  C2 --> T["root tree"]
  T --> F["blob: file content"]
```

**3 points to say:**

1. **Blob, tree, commit** are all objects addressed by hash; an unchanged file **reuses the old blob**.
2. A commit stores a **snapshot**, not a diff; deltas in packfiles are only a **storage optimization**.
3. **A branch is a pointer**, HEAD points to a branch; in **detached HEAD**, new commits need a branch or gc will clean them up.

## 1. Does a commit store a snapshot or a diff?

- A **snapshot** of the whole tree.
- Unchanged files make the new tree **point to the same old blob** (same hash), so the repo doesn't grow with each commit.
- Only when `git gc` packs objects into **packfiles** does Git delta-compress similar objects.

```bash
git cat-file -p HEAD        # the commit: tree, parent, author, message
git cat-file -p HEAD^{tree} # the tree: blobs and subtrees
```

## 2. What are branches and HEAD?

- `refs/heads/main` contains **a 40-character hash** (SHA-1); a new commit just moves this pointer, so **branches are nearly free**.
- HEAD normally points to a branch (`ref: refs/heads/main`).
- Checking out a commit or tag directly makes HEAD point to a hash → **detached HEAD**. Fine for looking around; commits made there belong to no branch and **may be garbage-collected** unless you keep them with `git switch -c`.

## 3. What is the staging area for?

- Choosing which changes go into a commit: `git add -p` picks **individual hunks**.
- Splitting a pile of edits into **several meaningful commits**.

## 4. How does Git differ from GitHub?

- **Git**: a distributed version-control tool running locally.
- **GitHub/GitLab**: repo hosting services with pull requests, review, CI, permissions.

## Follow-up questions

- **What is a commit hash computed from?** Tree, parents, author, time, message; change anything and it's a new commit, so rebase/amend always produce new hashes.
- **What does the object model explain?** Why rebase "rewrites history" and why reflog can rescue "lost" commits.
- **What is Git, in one sentence?** A **distributed** version control system: every machine has the full history, and each commit is a checkpoint you can inspect, compare and return to, replacing `project-final-v2`-style copies.
- **Trap:** "A commit stores a diff from the previous commit." It stores a snapshot.

::::deep[SHA-256 and reftable]
Repos use SHA-1 (40 characters) and file-based refs (the `files` backend) by default. Git already supports SHA-256 repositories (64 characters) and the `reftable` ref backend. Git's BreakingChanges document says Git 3.0 will make both the default for new repositories; as of November 2026 Git 3.0 is not released and that document gives no release date. Try them now: `git init --ref-format=reftable`, `git init --object-format=sha256`. For users the concepts don't change: a branch is still a name pointing to a hash.
::::

::::deep[The everyday flow in a team]
```bash
git switch main && git pull --rebase          # get the latest code
git switch -c feature/login                   # a branch for this piece of work
git add -p && git commit -m "Add login form"  # small, meaningful commits
git push -u origin feature/login              # push, then open a pull request
```

`git switch` / `git restore` (since Git 2.23) split the two jobs `git checkout` used to do: switching branches and restoring files. Code reaches `main` via a reviewed pull request with CI, never a direct push.
::::
