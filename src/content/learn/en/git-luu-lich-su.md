---
title: Keeping history with Git
goal: Save your project step by step, see what you changed, and get back when a change goes wrong.
minutes: 30
---

Your expense tracker works. Before a big change you copy the folder to `code-final`, then to `code-final-2`. By the sixth copy, you cannot tell which one works.

## In plain words

**Git** is a program that records the history of a folder. Each point you save is called a **commit**. A file passes through three places:

| Place | What it is |
| --- | --- |
| **Working tree** | The files you open and edit |
| **Staging area** | A draft of the next commit; you decide what goes in |
| **Repository** (repo for short) | Every saved commit, kept in a hidden folder named `.git` |

The staging area is like a parcel you have not taped shut yet: you put items in, then close it and write the label. You can edit five files and still save just two of them together.

## Try it

**Step 1: install Git and say who you are.**

```bash
git --version
```

```output
git version 2.56.0
```

You need 2.28 or later. If Git is missing, install it and open a new window:

- Windows: `winget install --id Git.Git -e --source winget`
- macOS: `xcode-select --install`
- Ubuntu, Debian: `sudo apt install git`

Set your own name and email. Anybody who can see the repo can read them.

```bash
git config --global user.name "Lan Nguyen"
git config --global user.email "lan@example.com"
git config --global init.defaultBranch main
```

The last line names the first branch `main`. The next lesson is about branches.

**Step 2: save the first point.** Practise in a throwaway folder:

```bash
mkdir git-practice
cd git-practice
git init
```

```output
Initialized empty Git repository in /Users/lan/git-practice/.git/
```

Open this folder in IntelliJ with **File**, **Open**, then create `Main.java`:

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

Those are IntelliJ's settings, two folders of bytecode (you can always compile again), a file that often holds passwords, and your real expenses.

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

`Untracked` means Git is not following the file yet. Put both in the staging area and save; `-m` gives the message:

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

Windows may warn that `LF will be replaced by CRLF`. That is only a different way to mark line ends, so carry on.

**Step 3: change, review, save again.** Add the bus fare:

```java file="Main.java"
void main() {
    int coffee = 35_000;
    int lunch = 60_000;
    int bus = 7_000;
    IO.println("Total: " + (coffee + lunch + bus));
}
```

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

`-` marks an old line, `+` a new one. If that is what you meant, save it and look at the history:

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

The newest is at the top. Each line starts with a **commit id**, and yours will be different. `HEAD` is for the next lesson. When the history is long, press `q` to leave the list.

**Step 4: go back.**

| Where the change is | Command |
| --- | --- |
| Not added yet | `git restore Main.java`. What you just typed is **gone for good** |
| Already added | `git restore --staged Main.java`: takes it out of the staging area, leaves the file alone |
| Already committed | `git revert --no-edit` and the commit id |

Undo the bus commit (use the id from your machine):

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

`revert` deletes nothing. It adds a commit that does the opposite.

## Inside the machine

Look inside the second commit:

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

- `tree`: the id of a snapshot of **every** file Git tracks.
- `parent`: the commit just before this one.
- The rest is who wrote it, who saved it, when, and the message.

```mermaid
flowchart RL
    C2["Commit 2: bus fare"] -->|"parent"| C1["Commit 1: two expenses"]
    C1 --> M1["Old Main.java"]
    C1 --> G[".gitignore"]
    C2 --> M2["New Main.java"]
    C2 --> G
```

When a file has not changed, both commits share one copy of it.

The commit id is a **hash** of the text above plus a short header: a calculation that turns data into 40 characters, and one changed letter gives a completely different result. The parent's id is part of that text, so changing an old commit would change the id of every commit after it. That is why `revert` leaves the old ones alone.

## Common mistakes

**Editing, then forgetting `git add`.** Change `coffee` to `39_000` and commit straight away:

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

Nothing new is in the staging area. Run `git add` and commit again.

**Forgetting `-m`.** Git opens a text editor, usually Vim. Press `Esc`, type `:q!`, press `Enter` to leave, then commit again.

**`.gitignore` seems to do nothing.** It only skips files that are not tracked yet. If you already committed `.idea`, run `git rm -r --cached .idea` and commit. The files stay on your disk.

## Your turn

Put your real expense tracker under Git.

1. Go to the project folder and run `git status`. If it says `not a git repository`, run `git init`.
2. Create the `.gitignore` above. If there is one already, add the missing lines.
3. Run `git add .` (the dot means the whole folder), read `git status`, and only then commit.
4. Change one message the program prints, check `git diff`, commit, then undo that commit with `git revert --no-edit`.
5. Delete any line of code and rescue it with `git restore` and the file name.

**You have it right when**:

- `git status` says `nothing to commit, working tree clean`.
- `git log --oneline` has three more lines, with `Revert` at the top.
- `git ls-files` (the files Git tracks) shows no `.idea`, `out` or `so-chi-tieu.csv`.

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
