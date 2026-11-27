---
title: "How does Git store data? What are a commit, a branch, the staging area and HEAD really?"
level: junior
access: free
order: 10
tags: [git, internals]
posts: [git, git-branching-merge-rebase]
related: [git-merge-vs-rebase, git-reset-revert-reflog-undo]
---

## Short answer

Git is a content-addressed object store: a blob holds file content, a tree lists the files of a directory, and a commit points to a root tree plus its parents, author and message. A branch is just a tiny file containing the hash of its latest commit, and HEAD points to the branch you are on. The staging area (index) is the draft of your next commit.

## Deep dive

### Snapshots, not diffs

Every commit records a snapshot of the whole tree, but unchanged files point to the same blob (same hash), so the repo does not grow with each commit. When `git gc` packs objects into a packfile, Git delta-compresses similar objects, keeping disk usage small.

### Branches and HEAD

- `refs/heads/main` holds a 40-character hash (SHA-1, with the default `files` ref backend); a new commit just moves that pointer forward. That is why branches are practically free. Git 3.0 plans to switch the defaults to SHA-256 (64 characters) and the `reftable` backend, with no release date yet.
- HEAD normally points to a branch (`ref: refs/heads/main`). Check out a commit or tag directly and HEAD holds a hash instead: detached HEAD. It is harmless for browsing code, but commits made there belong to no branch and can be garbage-collected unless you `git switch -c` to keep them.

### Staging area

The index lets you choose exactly which changes go into a commit (`git add -p` picks individual hunks), so one messy working tree becomes several meaningful commits.

### Git vs GitHub

Git is the distributed version control tool running locally; GitHub/GitLab host repositories and add pull requests, review, CI and access control.

## Tips & follow-ups

- Follow-up: "What is a commit hash computed from?" — the tree, parents, author, timestamp and message; change anything and you get a new commit, which is why rebase/amend always produce new hashes.
- Strong signal: the object model explains why rebase "rewrites history" and why reflog can recover "lost" commits.
- `git cat-file -p HEAD` lets you inspect commits, trees and blobs directly.
- **Common misconception:** commits store diffs against the previous commit; they store snapshots, deltas are only a storage optimisation.
