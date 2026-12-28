---
title: Keeping history with Git
goal: Save your project step by step, see what you changed, and get back when a change goes wrong.
minutes: 30
---

On Lan's computer there is `code`, `code-final`, `code-final-2`, then `code-final-2-works`. Before every big change Lan copies the whole folder. By the sixth copy Lan can no longer remember which one runs.

Git keeps the old versions for you. It is a tool that records the history of a folder. Each version you save into that history is called a commit.

## Install Git and set your name and email

```bash
git --version
```

```output
git version 2.56.0
```

You need 2.28 or later. If Git is missing, install it and open a new terminal window:

- Windows: `winget install --id Git.Git -e --source winget`
- macOS: `xcode-select --install`
- Ubuntu, Debian: `sudo apt install git`

Every commit records the name and email of whoever saved it, and anybody who can see the project can read them:

```bash
git config --global user.name "Lan Nguyen"
git config --global user.email "lan@example.com"
git config --global init.defaultBranch main
```

The last line names the first branch `main`. The next lesson explains what a branch is.

## Create a repo and a first commit with git add, git commit

Practise in a throwaway folder:

```bash
mkdir git-practice
cd git-practice
git init
```

```output
Initialized empty Git repository in /Users/lan/git-practice/.git/
```

Open it in IntelliJ with File, Open, then create `Main.java`:

```java file="Main.java"
void main() {
    int coffee = 35_000;
    int lunch = 60_000;
    IO.println("Total: " + (coffee + lunch));
}
```

Also create `.gitignore`, a list of things Git should leave out:

```text file=".gitignore"
.idea/
out/
target/
.env
so-chi-tieu.csv
```

Those are IntelliJ's settings, two folders of bytecode (you can always compile again), a file that often holds passwords, and the file with your real expenses. Run this to see which files Git finds:

```bash
git status
```

```output
On branch main

No commits yet

Untracked files:
  (use "git add <file>..." to include in what will be committed)
	.gitignore
	Main.java

nothing added to commit but untracked files present (use "git add" to track)
```

`Untracked` means Git is not following the file yet. Git never saves a file on its own; you have to choose. `git add` puts the contents of a file in the staging area, which holds the changes that will go into the next commit. `git commit` saves everything in the staging area as one commit, and `-m` is the message that describes it:

```bash
git add Main.java .gitignore
git commit -m "Add up two expenses"
```

```output
[main (root-commit) 5288170] Add up two expenses
 2 files changed, 10 insertions(+)
 create mode 100644 .gitignore
 create mode 100644 Main.java
```

Because of the staging area you can edit five files and still commit just two of them. Commits are stored in the repository, repo for short, which lives in a hidden folder named `.git`. On Windows you may see `LF will be replaced by CRLF`. That only changes the line-ending characters, so carry on.

## See changes with git diff, undo a commit with git revert

Suppose you want to add the bus fare. Edit `Main.java`:

```java file="Main.java"
void main() {
    int coffee = 35_000;
    int lunch = 60_000;
    int bus = 7_000;
    IO.println("Total: " + (coffee + lunch + bus));
}
```

Before saving, look at what you changed:

```bash
git diff
```

```output
diff --git a/Main.java b/Main.java
index e05b84f..bfa266e 100644
--- a/Main.java
+++ b/Main.java
@@ -1,5 +1,6 @@
 void main() {
     int coffee = 35_000;
     int lunch = 60_000;
-    IO.println("Total: " + (coffee + lunch));
+    int bus = 7_000;
+    IO.println("Total: " + (coffee + lunch + bus));
 }
```

Lines with `-` are old, lines with `+` are new. If that is what you meant, save it:

```bash
git add Main.java
git commit -m "Add the bus fare"
git log --oneline
```

```output
[main f27133d] Add the bus fare
 1 file changed, 2 insertions(+), 1 deletion(-)
f27133d (HEAD -> main) Add the bus fare
5288170 Add up two expenses
```

The newest commit is at the top. Each line starts with a commit id, and yours will be different. When the history is long, press `q` to leave the list.

Then you decide not to count the bus after all. To undo a commit that is already saved, use `git revert` with the commit id from your machine:

```bash
git revert --no-edit f27133d
git log --oneline
```

```output
[main c973327] Revert "Add the bus fare"
 Date: Sun Dec 27 10:20:00 2026 +0700
 1 file changed, 1 insertion(+), 2 deletions(-)
c973327 (HEAD -> main) Revert "Add the bus fare"
f27133d Add the bus fare
5288170 Add up two expenses
```

The old commit is still there; `revert` only adds a new commit that does the opposite.

If you change your mind earlier, before committing, use `git restore`. After `git add`, `git restore --staged Main.java` takes the file out of the staging area and leaves its content alone. Before `git add`, `git restore Main.java` throws away what you just changed, and you cannot get it back.

## The error no changes added to commit: git add was forgotten

Coffee got more expensive. You edit the file and commit straight away:

```java file="Main.java"
void main() {
    int coffee = 39_000;
    int lunch = 60_000;
    IO.println("Total: " + (coffee + lunch));
}
```

```bash fails
git commit -m "Coffee costs more"
```

```output
On branch main
Changes not staged for commit:
  (use "git add <file>..." to update what will be committed)
  (use "git restore <file>..." to discard changes in working directory)
	modified:   Main.java

no changes added to commit (use "git add" and/or "git commit -a")
```

The staging area is empty because you did not run `git add`, so Git has nothing to save. Run `git add Main.java` and commit again.

Forget `-m` and Git opens a text editor for you to type the message, usually Vim. Press `Esc`, type `:q!`, then `Enter` to get out.

And if `.gitignore` lists `.idea/` but Git keeps following that folder, you committed it earlier. Run `git rm -r --cached .idea` and commit. The files stay on your disk.

## A commit holds a tree, a parent, an author and a message

```bash
git cat-file -p f27133d
```

```output
tree df523faf202abd7c7fb09e1619b515671c7547d0
parent 5288170dbba06289b4ba3ffc720c06d6ac8be49a
author Lan Nguyen <lan@example.com> 1798341000 +0700
committer Lan Nguyen <lan@example.com> 1798341000 +0700

Add the bus fare
```

`tree` is the id of a snapshot of every file Git tracks, meaning their contents at the time of the commit. `parent` is the id of the commit just before this one. When a file has not changed, both commits share one copy of it:

```mermaid
flowchart RL
    C2["Commit 2: bus fare"] -->|"parent"| C1["Commit 1: two expenses"]
    C1 --> M1["Old Main.java"]
    C1 --> G[".gitignore"]
    C2 --> M2["New Main.java"]
    C2 --> G
```

The commit id is a hash of the text above plus a short header. Hashing turns data into 40 characters, and one changed letter gives a completely different result. The parent's id is part of that text, so changing an old commit would change the id of every commit after it. That is why `revert` adds a new commit and leaves the old ones alone.

## Your turn

Put your real expense tracker under Git.

1. Go to the project folder and run `git status`. If it says `not a git repository`, run `git init`.
2. Create the `.gitignore` above, or add the missing lines if there is one already.
3. Run `git add .` (the dot means the whole folder), read `git status`, and only then commit.
4. Change one message the program prints, check `git diff`, commit, then undo that commit with `git revert --no-edit`.
5. Delete any line of code and get it back with `git restore` and the file name.

When you are done, `git status` says `nothing to commit, working tree clean`, `git log --oneline` has three more lines with `Revert` at the top, and `git ls-files` (the files Git tracks) shows no `.idea`, `out` or `so-chi-tieu.csv`.

## Check yourself

::::deep[You run `git add`, edit one more line, then commit. Is the new line in the commit?]
No. `git add` copies the file into the staging area as it is at that moment. After another edit, add it again.
::::

::::deep[Why is `git restore` more dangerous than `git revert`?]
`git restore` throws away work that was never saved anywhere, so it cannot come back. `git revert` only adds a commit, and the old versions are still there.
::::

::::deep[Two people commit the same files with the same message. Do they get the same commit id?]
No, because the name and the time are hashed too. Only the `tree` id is the same, since it depends on nothing but the files.
::::

## When an interviewer asks

:::interview[Does a commit store the whole project or just the changes?]{level=junior}
**A commit is a snapshot of the whole project, plus the author, the message and the id of its parent.**

Files that did not change are shared with earlier commits. The changes you see are worked out when you ask for them, by comparing two snapshots.
:::
