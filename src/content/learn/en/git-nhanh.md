---
title: Branches, merging and conflicts
goal: Try an idea without breaking the version that works, then bring it back in, even when both sides changed the same line.
minutes: 30
---

You are adding a weekly report to your expense tracker. It is half done, so the program does not run. Just then you notice that the old version adds up money wrongly and needs a fix today. Now two jobs are tangled up in one folder.

## In plain words

A **branch** is a name that points to one commit. New commits go onto the branch you are standing on, and the other branches stay as they are.

A branch is like a bookmark in a diary: adding one does not make the diary thicker. The difference is that when you write a new page, the bookmark you are using moves along by itself.

To **merge** is to bring the work of another branch into the one you are on.

## Try it

**Step 1: get ready.** Create a practice repo:

```bash
mkdir branch-practice
cd branch-practice
git init
```

```output
Initialized empty Git repository in /Users/lan/branch-practice/.git/
```

Create `Main.java` inside it:

```java file="Main.java"
void main() {
    int coffee = 35_000;
    int lunch = 60_000;
    IO.println("Total: " + (coffee + lunch));
}
```

```bash
git add Main.java
git commit -m "Add up two expenses"
```

```output
[main (root-commit) de9b02f] Add up two expenses
 1 file changed, 5 insertions(+)
 create mode 100644 Main.java
```

**Step 2: start a branch.** `-c` creates it and moves you onto it:

```bash
git switch -c bus-fare
```

```output
Switched to a new branch 'bus-fare'
```

Add the bus fare and commit:

```java file="Main.java"
void main() {
    int coffee = 35_000;
    int lunch = 60_000;
    int bus = 7_000;
    IO.println("Total: " + (coffee + lunch + bus));
}
```

```bash
git add Main.java
git commit -m "Add the bus fare"
git switch main
```

```output
[bus-fare 85124a2] Add the bus fare
 1 file changed, 2 insertions(+), 1 deletion(-)
Switched to branch 'main'
```

Open `Main.java` again: the `bus` line is gone. It is still on `bus-fare`, while the folder now shows what `main` has.

**Step 3: merge.** You are on `main`, so bring `bus-fare` into it:

```bash
git merge bus-fare
git branch -d bus-fare
```

```output
Updating de9b02f..85124a2
Fast-forward
 Main.java | 3 ++-
 1 file changed, 2 insertions(+), 1 deletion(-)
Deleted branch bus-fare (was 85124a2).
```

After merging you can delete the branch name. The commits stay, because `main` leads to them now.

**Step 4: a conflict.** The branch `today` rewords the printed line:

```bash
git switch -c today
```

```output
Switched to a new branch 'today'
```

```java file="Main.java"
void main() {
    int coffee = 35_000;
    int lunch = 60_000;
    int bus = 7_000;
    IO.println("Total today: " + (coffee + lunch + bus));
}
```

```bash
git add Main.java
git commit -m "Say the total is for today"
git switch main
```

```output
[today 7041cf0] Say the total is for today
 1 file changed, 1 insertion(+), 1 deletion(-)
Switched to branch 'main'
```

On `main`, change that same line in another way:

```java file="Main.java"
void main() {
    int coffee = 35_000;
    int lunch = 60_000;
    int bus = 7_000;
    IO.println("Total: " + (coffee + lunch + bus) + " dong");
}
```

```bash fails
git add Main.java
git commit -m "Show the currency"
git merge today
```

```output
[main 6c2905f] Show the currency
 1 file changed, 1 insertion(+), 1 deletion(-)
Auto-merging Main.java
CONFLICT (content): Merge conflict in Main.java
Automatic merge failed; fix conflicts and then commit the result.
```

A **conflict** means Git cannot choose for you. It writes both versions into the file:

```text same="Main.java"
<<<<<<< HEAD
    IO.println("Total: " + (coffee + lunch + bus) + " dong");
=======
    IO.println("Total today: " + (coffee + lunch + bus));
>>>>>>> today
```

Above `=======` is the branch you are on, below it is the branch coming in. Rewrite it into what you want, here both ideas together, and delete the three marker lines:

```java file="Main.java"
void main() {
    int coffee = 35_000;
    int lunch = 60_000;
    int bus = 7_000;
    IO.println("Total today: " + (coffee + lunch + bus) + " dong");
}
```

Run the program. If it is right, `git add` tells Git the conflict is settled. Then commit:

```bash
git add Main.java
git commit -m "Merge branch today"
git log --oneline --graph
```

```output
[main f1373e7] Merge branch today
*   f1373e7 (HEAD -> main) Merge branch today
|\  
| * 7041cf0 (today) Say the total is for today
* | 6c2905f Show the currency
|/  
* 85124a2 Add the bus fare
* de9b02f Add up two expenses
```

Not ready to sort it out? Run `git merge --abort` instead of `git add`, and the project goes back to how it was before the merge.

## Inside the machine

A branch holds one commit id and nothing else. `HEAD` is where you are standing, and it normally points to a branch:

```bash
git rev-parse main
git symbolic-ref HEAD
```

```output
f1373e704494d3fa134bb4f13f437932afd3c364
refs/heads/main
```

When you commit, Git creates a commit whose parent is the current one, then moves the branch name to it. When you switch, Git changes `HEAD` and replaces the files in the folder to match the other branch.

There are two kinds of merge:

- **Fast-forward** (step 3): `main` has nothing new since the branch started. Git just moves the name `main` forward.
- **Merge commit** (step 4): both sides have new commits. Git creates one commit with **two parents**. If there is no conflict, it opens Vim to ask for a message; type `:wq` and press `Enter` to accept the one already there.

```mermaid
flowchart RL
    M["Merge commit"] --> D["Show the currency"]
    M --> H["Say the total is for today"]
    D --> B["Add the bus fare"]
    H --> B
    N(["main"]) -.-> M
    T(["today"]) -.-> H
```

To merge, Git finds the nearest commit both sides share, here "Add the bus fare", and checks what each side changed since then. Where only one side changed something, it takes that side. Where both changed the same place in different ways, it cannot know who is right, so it asks you.

## Common mistakes

**Switching with unfinished edits.** Add a line to `Main.java` and switch straight away:

```java file="Main.java"
void main() {
    int coffee = 35_000;
    int lunch = 60_000;
    int bus = 7_000;
    IO.println("Total today: " + (coffee + lunch + bus) + " dong");
    IO.println("End");
}
```

```bash fails
git switch today
```

```output
error: Your local changes to the following files would be overwritten by checkout:
	Main.java
Please commit your changes or stash them before you switch branches.
Aborting
```

Git stops so that it does not overwrite unsaved work. Commit first, then switch (`stash` means put aside for now; you do not need it yet). If the file is the same on both branches, Git lets you go, and your unfinished edits travel with you. So check `git status` before you switch.

**Committing the `<<<<<<<` markers.** Git does not stop you, but Java reports an error on that very line. Always run the program before `git add`.

Older guides use `git checkout` for what `git switch` and `git restore` do.

## Your turn

Cause a conflict in your own expense tracker, then settle it.

1. `git status` must be clean and say `On branch main`.
2. Create a branch `new-message`. Change what the program prints after saving an expense, and commit.
3. Back on `main`, change that same message to something else, and commit.
4. Merge the branch. When the conflict appears, run `git merge --abort` and look at `git status`.
5. Merge again. This time settle the conflict, run the program, `git add`, commit.

**You have it right when**:

- After step 4, `git status` says `working tree clean`.
- After step 5, `git log --oneline --graph` shows the line splitting and joining again, with the merge commit at the top.
- `git grep "<<<<<<<"` (search the files Git tracks) prints nothing.

## Check yourself

::::deep[Why is creating a branch almost instant, even with thousands of files?]
Git only writes down one name and one commit id. No file is copied.
::::

::::deep[One branch edits the top of a file, another edits the bottom. Will the merge conflict?]
Usually not, because only one side changed each place. It can still be wrong: one side renames a method while the other keeps calling the old name. Run the program after every merge.
::::

::::deep[After merging, you delete the branch `today`. Are any commits lost?]
No. The merge commit has two parents, so `main` still leads to the commits of that branch.
::::

## When an interviewer asks

:::interview[What is the difference between a fast-forward and a merge commit?]{level=junior}
**A fast-forward only moves the branch name forward. A merge commit is a new commit with two parents.**

If the target branch has nothing new since the split, moving the name is enough. If both sides have new commits, one more commit is needed to join the two lines.
:::
