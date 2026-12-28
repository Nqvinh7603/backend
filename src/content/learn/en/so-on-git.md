---
title: "Review sheet: Git"
goal: Go over the Git commands you use every day and what to do about a conflict.
minutes: 6
kind: sheet
---

Cover the right column, read the task on the left and recall the command. If one does not come to mind, type it again in your expense tracker project.

## Git commands for everyday work

| You want to | Type |
| --- | --- |
| See what has changed | `git status`, then `git diff` |
| Save changes as a commit | `git add <file>`, then `git commit -m "…"` |
| See the saved commits | `git log --oneline` |
| Start something without touching `main` | `git switch -c branch-name` |
| Discard changes in a file before `git add` | `git restore <file>` (they cannot be recovered) |
| Send a branch to GitHub | `git push -u origin branch-name`, then open a pull request |
| Get what is new on GitHub | `git switch main`, then `git pull` |

## Common mistakes with Git

| You write | What happens | Do instead |
| --- | --- | --- |
| Committing a password and deleting it in the next commit | It is still in the history | Change the password now and list the file in `.gitignore` |
| Working directly on `main` | Finished and unfinished code get mixed | One branch for each job |

## Review questions on Git

::::deep[Two people changed the same line and Git reports a conflict. What is it telling you?]
Git sees two different changes in one place and cannot tell which is right. Read both, write the correct version, then commit.
::::

::::deep[What does `git pull` do?]
It fetches the new commits from the remote (the repository on GitHub), then merges them into the branch you are on.
::::

## Push the expense tracker to GitHub before the next stage

Move on when the code of your expense tracker is on GitHub with at least one merged pull request. Right now the app still saves its data to a file. In the next stage your Java code will read and write data in PostgreSQL, and other people will reach the app through a web address.
