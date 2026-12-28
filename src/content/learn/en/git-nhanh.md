---
title: Branches, merging and conflicts
goal: Try an idea without breaking the version that works, then bring it back in, even when both sides changed the same line.
minutes: 30
---

You are adding a weekly report to your expense tracker, and it is half done, so the program does not run. Right then An writes: the version in use adds up money wrongly, please fix it today. But the version in use is now mixed up with your half-finished code.

To avoid this, create a branch before you start the report. A branch is a separate series of commits that splits off from the main one. The report's commits go onto it, and the main branch, `main`, is still the version that works.

## Create a branch with git switch -c

Practise in a throwaway repo:

```bash
mkdir branch-practice
cd branch-practice
git init
```

```output
Initialized empty Git repository in /Users/lan/branch-practice/.git/
```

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

Create a branch and move onto it in one go; `-c` stands for create:

```bash
git switch -c bus-fare
```

```output
Switched to a new branch 'bus-fare'
```

Edit the file to add the bus fare:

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

Open `Main.java` again and you no longer see the `bus` line. It is still in the commit on `bus-fare`. When you moved back to `main`, Git changed the files in the folder to match `main`.

## Merge a branch into main with git merge

Bringing one branch's changes into another is called merging. From the branch that receives the changes (`main`), run `git merge` with the name of the other branch, then delete that branch:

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

`Fast-forward` says Git did not need to create another commit. `main` has had no new commits since you created the branch, so Git only moved the name `main` to the latest commit on `bus-fare`. You can delete the name `bus-fare`: its commits are now part of the history of `main`.

## Resolve a conflict when two branches change the same line

The branch `today` rewords the printed line:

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

Meanwhile, somebody on `main` changes that very line in another way:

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

This is a conflict. To merge, Git finds the nearest commit both sides share, here "Add the bus fare", and checks what each side has changed since. Where only one side changed something, it takes that side. This line was changed in two ways, and Git cannot know which version to keep, so it writes both into the file for you to choose:

```text same="Main.java"
<<<<<<< HEAD
    IO.println("Total: " + (coffee + lunch + bus) + " dong");
=======
    IO.println("Total today: " + (coffee + lunch + bus));
>>>>>>> today
```

Above `=======` is the version from the branch you are on (`HEAD`), below it is the version from the branch being merged in. Rewrite it into what you want, here both changes together, and delete the three marker lines:

```java file="Main.java"
void main() {
    int coffee = 35_000;
    int lunch = 60_000;
    int bus = 7_000;
    IO.println("Total today: " + (coffee + lunch + bus) + " dong");
}
```

Run the program before you commit. If you forget to delete the `<<<<<<<` markers, Git still commits them, and only the Java compiler reports an error. Once it runs properly, `git add` tells Git the conflict is resolved:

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

This time `main` had a commit of its own, so a fast-forward was not possible. Git created a merge commit. An ordinary commit has one parent, the commit before it; a merge commit has two:

```mermaid
flowchart RL
    M["Merge commit"] --> D["Show the currency"]
    M --> H["Say the total is for today"]
    D --> B["Add the bus fare"]
    H --> B
    N(["main"]) -.-> M
    T(["today"]) -.-> H
```

When a merge like this has no conflict, Git opens a text editor, usually Vim, to ask for a message. Type `:wq` and press `Enter` to accept the one already there. If you are not ready to resolve a conflict, `git merge --abort` undoes the merge.

## A Git branch is a name that points to a commit

See what Git stores for `main` and `HEAD`:

```bash
git rev-parse main
git symbolic-ref HEAD
```

```output
f1373e704494d3fa134bb4f13f437932afd3c364
refs/heads/main
```

A branch is only a name together with the id of one commit. When you commit, Git creates a commit whose parent is the current one, then points the branch name at the new commit. `HEAD` tells you which branch you are on.

Creating a branch is fast and takes almost no space, so use one for every job. Just remember to commit before you switch. Add a line and try to switch without committing:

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

Git stops so that it does not overwrite changes you have not committed. (`stash` puts changes aside; you do not need it yet.) But if the file is the same on both branches, Git lets you switch, and your unfinished edits come with you. So look at `git status` before you switch.

In older guides you will see `git checkout`, which does the work of `git switch` (change branch) and `git restore` (discard changes in a file).

## Your turn

Cause a conflict in your own expense tracker, then resolve it.

1. `git status` must be clean and say `On branch main`.
2. Create a branch `new-message`, change what the program prints after saving an expense, and commit.
3. Back on `main`, change that same message to something else, and commit.
4. Merge the branch, and when the conflict appears run `git merge --abort`. `git status` says `working tree clean` again.
5. Merge again, resolve the conflict, run the program, `git add`, commit.

You have it right when `git log --oneline --graph` shows two lines that split and join again, and `git grep "<<<<<<<"` (search the files Git tracks) prints nothing.

## Check yourself

::::deep[Why is creating a branch almost instant, even with thousands of files?]
Git only writes down one name and one commit id. No file is copied.
::::

::::deep[One branch edits the top of a file, another edits the bottom. Will the merge conflict?]
Usually not, because only one side changed each place. The program can still be wrong: one side renames a method while the other keeps calling the old name. Run the program after every merge.
::::

::::deep[After merging, you delete the branch `today`. Are any commits lost?]
No. The merge commit has two parents, so the commits of that branch are still part of the history of `main`.
::::

## When an interviewer asks

:::interview[What is the difference between a fast-forward and a merge commit?]{level=junior}
**A fast-forward only moves the branch name to a newer commit. A merge commit is a new commit with two parents.**

If the target branch has no new commits since the split, moving the name is enough. If both sides have new commits, one more commit is needed to join the two branches.
:::
