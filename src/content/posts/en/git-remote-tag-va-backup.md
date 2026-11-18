---
title: "Git: remotes, cloning, release tags and a daily push habit"
description: "Working with remotes and GitHub, cloning a repo onto a new machine, a commit-and-push habit that makes Git a real backup, Semantic Versioning, and marking releases with tags."
date: 2026-11-17
area: devops-tooling
level: junior
kind: concept
series: backend-fundamentals
tags: [git-remote, git-clone, gitignore, semantic-versioning, git-tag]
---

> **Git** series: [1. Commits and the object model](/en/posts/git) · **2. Remotes, tags and backups** · [3. Branching, merge, rebase and PRs](/en/posts/git-branching-merge-rebase)

[Part 1](/en/posts/git) was about what happens on your own machine: Git's three areas, the object model and how to write commits. This part takes the repo off your machine: adding a remote and pushing to GitHub, cloning onto another machine, turning commit-and-push into a daily habit (and knowing exactly what is **not** backed up), then numbering versions with Semantic Versioning and marking releases with tags.

Read part 1 first, especially the section on commit conventions, because the versioning scheme at the end builds on it.

## 1. GitHub and remotes

A repo that only lives on your laptop dies with your laptop, and nobody else can see it. You need a safe copy somewhere else: a **remote**. **GitHub** is a platform for hosting and sharing Git repos (others: GitLab, Bitbucket, Gitea). Keep the distinction clear: Git is the tool, GitHub is a service.

```bash
# 1. Create an empty repo on GitHub (web UI, or: gh repo create booking-service --private)
# 2. Add the remote
git remote add origin git@github.com:<user>/booking-service.git
git remote -v
# 3. Push the branch; -u lets you just type "git push" next time
git push -u origin main
# Get other people's changes
git fetch origin            # download only, your branches are untouched
git pull --rebase origin main
```

:::pitfall[The default branch may be `main`, not `master`]{level=junior}
The slides use `git push origin master`. Since around 2020, GitHub and many organisations default to `main`, so check which name your repo uses.
:::

`git pull` is `git fetch` followed by `git merge` (or `rebase` if `pull.rebase=true`). Seniors often `fetch` first to see what's new, then decide how to integrate it.

### Clone: getting a repo onto a new machine

The GitHub slide has two pictures: the first machine pushes its commit history to GitHub, then a **different** laptop downloads that same history. The command for the second step is `git clone`:

```bash
git clone git@github.com:<user>/booking-service.git           # creates booking-service/
git clone git@github.com:<user>/booking-service.git my-dir    # pick a different folder name
git clone -b develop git@github.com:<user>/booking-service.git # check out develop straight away
```

`git clone` does several things at once: it creates the folder, runs `git init`, adds a remote called `origin` pointing at the URL, downloads **all** objects and history, creates remote-tracking branches (`origin/main`, `origin/develop`, ...), then creates a local `main` that tracks `origin/main` and checks it out. Other branches have no local copy yet, but `git switch develop` creates a local branch tracking `origin/develop` for you.

| Command | Use it when | What it does |
| --- | --- | --- |
| `git clone <url>` | The machine **doesn't have** the repo yet | Creates a new repo, once |
| `git fetch` | You already have the repo | Downloads new commits, updates only `origin/*` |
| `git pull` | You already have the repo | `fetch` + integrate into the current branch |

In short: clone once, then fetch and pull. Re-cloning every time you want updates wastes time and throws away any unpushed branches and stashes in the old copy.

:::tradeoff[Full clone vs shallow clone (`--depth 1`) in CI]{level=mid}
`git clone --depth 1 <url>` fetches only the latest commit without the history, so it's much faster and lighter on a long-lived repo. It suits CI jobs that only build and test the current code (GitHub Actions' `actions/checkout` defaults to `fetch-depth: 1`).

The cost: history is cut off, so `git log`, `git blame` and `git bisect` are incomplete, `git describe` finds no tags ("No names found"), and tools that derive things from commits (semantic-release, diff-based coverage, SonarQube) can get it wrong. Jobs that need history should clone fully (`fetch-depth: 0`) or backfill with `git fetch --unshallow`. A middle ground for huge repos is `git clone --filter=blob:none`: full commit history, with file contents downloaded only when needed.
:::

## 2. A daily habit: commit, push, and Git as a backup

A very practical piece of advice for learners: **every time you finish a lesson (or a piece of work), commit it and push it to GitHub/GitLab right away**. The habit buys you two things at once:

1. **Practice.** Running `git add`, `git commit` and `git push` every day turns them into reflexes. Whether you join as an intern or a hire, Git is something people assume you already know.
2. **A copy that lives off your machine.** Laptop broken, stolen, disk dead: `git clone` on another machine and carry on, instead of rewriting everything from scratch.

### One-time setup on a new machine

```bash
git config --global user.name  "Nguyen Van A"
git config --global user.email "a@example.com"       # match your GitHub email so commits are attributed to you
git config --global init.defaultBranch main
git config --global pull.rebase true                 # pull = fetch + rebase for personal branches
git config --global core.excludesFile ~/.gitignore_global   # OS/IDE junk, not the project's business

ssh-keygen -t ed25519 -C "a@example.com"             # create an SSH key, paste ~/.ssh/id_ed25519.pub into GitHub
ssh -T git@github.com                                # check the connection
```

The project's `.gitignore` lists what the *project* generates (`target/`, `build/`, `.env`). `.DS_Store`, `.idea/` and `*.iml` are about your machine, so they belong in the global gitignore instead of being repeated in every repo.

:::pitfall[Adding a file to .gitignore doesn't stop Git tracking it once committed]{level=junior}
`.gitignore` only applies to **untracked** files. If `application-local.yml` was ever committed, adding it to `.gitignore` changes nothing: Git keeps tracking it and keeps reporting changes. Remove it from the index with `git rm --cached application-local.yml` (the file stays on disk) and commit. If the file holds a password, that password is still in the history: treat it as leaked and rotate it.
:::

### Git is a backup, but only for what's committed and pushed

"I pushed it to Git, so it's backed up" is only partly true. None of the following lives on the remote:

| What | Why it isn't backed up | What to do |
| --- | --- | --- |
| Uncommitted changes, files never `git add`-ed | They only exist in the working directory | Commit early, even "wip" commits on your own branch |
| Commits not yet pushed | They only exist in your local repo | `git status -sb` shows `[ahead 2]`; push at the end of every session |
| Local branches never pushed | `git push` won't push a branch with no upstream | `git push -u origin <branch>` as soon as you create it |
| `git stash` | Stashes only exist locally | Don't use the stash as long-term storage; commit to a branch |
| Ignored files (`.env`, a local DB, large test data) | Deliberately kept out of Git | Secrets go in a password or secret manager; data gets a script that regenerates it |

```bash
git status -sb                       # ## main...origin/main [ahead 2]  -> 2 commits not pushed yet
git log --oneline origin/main..main  # exactly the commits the remote doesn't have
git branch -vv                       # which branch tracks which remote, and which has no upstream
```

The senior view: for company code, "it's on GitHub" isn't a backup policy. Remotes get lost too: a repo deleted by mistake, a locked account, someone force-pushing over history. Organisations usually turn on branch protection to forbid force pushes to main, and mirror the repos somewhere else on a schedule:

```bash
git clone --mirror git@github.com:acme/booking-service.git   # a full copy of every ref
git -C booking-service.git remote update --prune             # refresh it on a schedule (cron)
git bundle create booking-2026-11-17.bundle --all            # pack the whole repo into one file
git clone booking-2026-11-17.bundle restored                 # restore from the bundle
```

:::til[git bundle packs a whole repository, history included, into one file]{level=mid}
`git bundle create repo.bundle --all` packs every branch, tag and the complete history into **a single file**. That file works like a remote (`git clone repo.bundle`, `git fetch repo.bundle`), which makes it handy for backups to an external drive, moving a repo across a network that can't reach GitHub, or archiving a finished project.
:::

Two more notes on the daily push habit:

- **Don't commit large or generated files** (`.jar`, `target/`, videos, database dumps). Git keeps every version of every file forever, so the repo grows and everyone who clones it downloads all of it. For large binaries that genuinely need versioning, use Git LFS.
- **"wip" commits on your own branch are fine.** The goal is not to lose work; clean them up with an interactive rebase before you open a pull request (see [part 3](/en/posts/git-branching-merge-rebase)).

## 3. Version numbers (Semantic Versioning) and tags

The version-control slide has a picture of a release timeline: a few `0.9.x` betas during development, then `1.0.0`, patch releases `1.0.1` to `1.0.3`, `1.1`, `1.2.x`, and finally a jump to `2.0.0`. The way to read those numbers is **Semantic Versioning (SemVer)**, written `MAJOR.MINOR.PATCH`:

| Part | Bump it when | Example |
| --- | --- | --- |
| `MAJOR` | You make a **breaking change** (change or remove an API, change a data format) | `1.4.2` → `2.0.0` |
| `MINOR` | You add a feature that stays **backward compatible** | `1.4.2` → `1.5.0` |
| `PATCH` | You only fix bugs, with no API change | `1.4.2` → `1.4.3` |

- Bumping a higher part resets the lower ones to zero (`1.4.2` → `2.0.0`, not `2.4.2`).
- `0.y.z` means **unstable**: the API can change at any time, so the `0.9` "beta" on the slide promises nothing yet. `1.0.0` is the first public API commitment.
- Pre-release suffixes such as `2.0.0-rc.1` or `1.0.0-beta.2` sort **before** the matching final release.

This ties back to Conventional Commits from [part 1](/en/posts/git): `fix` bumps PATCH, `feat` bumps MINOR, and `!` or `BREAKING CHANGE:` bumps MAJOR. Tools like semantic-release read the commit history and pick the next number for you.

In Git you mark a release with a **tag**: a fixed pointer to one commit. Unlike a branch, it doesn't move when new commits arrive.

```bash
git tag -a v1.2.0 -m "Release 1.2.0: hotel search by price"   # annotated tag
git tag                                  # list tags
git show v1.2.0                          # tagger, date, message, and the tagged commit
git push origin v1.2.0                   # push a single tag
git push --follow-tags                   # push commits plus the annotated tags pointing at them
git checkout v1.2.0                      # look at exactly what shipped (detached HEAD)
git describe                             # v1.2.0-3-g8a6504e: three commits past the nearest tag
```

:::tradeoff[Annotated tags vs lightweight tags]{level=mid}
Git has two kinds of tag:

- **Lightweight** (`git tag v1.2.0`): just a ref pointing straight at a commit, like a branch that never moves. No tagger, date or message.
- **Annotated** (`git tag -a v1.2.0 -m "..."`): a separate `tag` object in Git with a tagger, a timestamp, a message, and optionally a signature (`-s`) proving who cut the release.

Use annotated tags for releases: `git describe` and `git push --follow-tags` only look at annotated tags by default. Lightweight tags are fine as private, temporary bookmarks.
:::

:::pitfall[`git push` doesn't push tags to the remote]{level=junior}
You create a tag, run `git push`, and the tag still isn't on GitHub: by default, push only sends branches. Push tags explicitly with `git push origin v1.2.0`, or with `git push --follow-tags` (annotated tags only; lightweight ones are skipped). `git push --tags` pushes **every** local tag, including scratch tags you never meant to publish. And once a tag is public, don't delete it and recreate it on a different commit: machines that already fetched the old one won't update it, so the same "v1.2.0" ends up meaning two different commits. If a release is broken, ship `v1.2.1`.
:::

## Exercises

### Exercise 1: A learning repo with a "finish a lesson, push it" habit

**Task (paraphrased):** Create a GitHub (or GitLab) repo for your course code. After each lesson, commit that lesson's code and push it to the remote. Two goals: practise Git commands every day, and always have a copy of the code off your machine.

**Solution:**

```bash
mkdir java-core-notes && cd java-core-notes
git init
cat > .gitignore <<'EOF'
target/
out/
*.class
.env
EOF
echo "# Java Core - code per lesson" > README.md
git add .gitignore README.md
git commit -m "chore: init repository"
gh repo create java-core-notes --private --source=. --remote=origin --push

# --- After each lesson ---
mkdir -p lesson15-hello-world   # write HelloWorld.java in here
git add lesson15-hello-world
git commit -m "feat(lesson15): print hello world and compile with javac"
git push

# --- End of the day: make sure nothing lives only on this machine ---
git status -sb                        # no [ahead N], no stray files
git log --oneline origin/main..main   # empty means everything is pushed

# --- "Lost laptop" drill: clone elsewhere and run it ---
git clone git@github.com:<user>/java-core-notes.git /tmp/restore-test
java /tmp/restore-test/lesson15-hello-world/HelloWorld.java
```

Why: the `.gitignore` exists from the very first commit, so `.class` files and `.env` never sneak in. One commit per lesson with a Conventional Commits message (`feat(lesson15): ...`) turns `git log --oneline` into a progress log. The restore drill matters more than it looks: a backup you've never restored may not actually work.

What a senior would add: an alias to run before shutting the laptop, `git config --global alias.unpushed "log --branches --not --remotes --oneline"`, which lists unpushed commits on **every** branch, not just the current one; a pre-commit hook that scans for secrets (gitleaks) so `.env` never gets pushed; and `git push --all origin` when the repo has many exercise branches.

## Interview questions

### Junior

:::interview[git fetch vs git pull?]{level=junior}
`fetch` downloads new commits from the remote and updates the remote-tracking branches (`origin/main`) without touching your branches or files. `pull` is `fetch` plus integration (merge, or rebase with `--rebase`) into the current branch.
:::

:::interview[`.gitignore` already lists `.env`, yet Git still reports changes to `.env`. Why, and how do you fix it?]{level=junior}
`.gitignore` only applies to untracked files. `.env` was committed at some point, so Git keeps tracking it. Remove it from the index with `git rm --cached .env` and commit; the file stays on disk. If `.env` holds secrets, they're already in the history, so rotate them right away.
:::

:::interview[How is `git clone` different from `git pull`?]{level=junior}
`clone` is a one-off for a machine that doesn't have the repo: it creates the folder, adds the `origin` remote, downloads the whole history and checks out the default branch. `pull` is for a repo you already have: it fetches the remote's new commits and integrates them into your current branch.
:::

:::interview[How do you read version `2.3.1` under Semantic Versioning?]{level=junior}
`MAJOR.MINOR.PATCH`: 2 is the major (bumped for breaking changes), 3 the minor (new backward-compatible features), 1 the patch (bug fixes only). Moving to `2.4.0` gives you new features and is safe to upgrade; moving to `3.0.0` means reading the changelog, because something breaks. A `0.x` version is considered unstable.
:::

### Mid

:::interview[Is pushing to GitHub every day enough of a backup?]{level=mid}
Only for what's committed and pushed. Uncommitted changes, unpushed commits, local branches without an upstream, stashes and ignored files all stay on your machine (`git status -sb` and `git log --branches --not --remotes` show what hasn't gone out). For an organisation's code the remote can be lost as well (a deleted repo, a force push over history), so you want branch protection, scheduled mirrors or `git bundle` copies elsewhere, and an occasional real restore test.
:::

:::interview[What's the difference between annotated and lightweight tags, and which should a release use?]{level=mid}
A lightweight tag is just a ref pointing at a commit. An annotated tag is its own object with a tagger, a date, a message and an optional GPG signature. Releases should use annotated tags: you get traceability, and `git describe` and `git push --follow-tags` only use annotated tags by default. Remember that a plain `git push` doesn't send tags, and never move a published tag to another commit; cut a new patch release instead.
:::

### Senior

:::interview[How would you automate releasing versions from commit history, and what tends to go wrong?]{level=senior}
Enforce Conventional Commits (commitlint in CI), then on the main branch let semantic-release or release-please read the commits since the last tag, work out the next SemVer version, generate the changelog, create an annotated tag and build the artifact from exactly that commit. What goes wrong: the CI job uses a shallow clone and can't see the previous tags (it needs `fetch-depth: 0`); squash merges lose each commit's type if PR titles don't follow the convention; someone deletes and recreates a tag so one version points at two commits (turn on protected tags and treat tags as immutable); and a breaking change isn't marked with `!`, so it only bumps the minor.
:::

## Useful phrases for interviews

- "I commit and push at the end of every session, so nothing important lives only on my laptop."
- "Adding a file to .gitignore doesn't untrack it; you have to remove it from the index with git rm --cached."
- "Pushing to GitHub isn't a complete backup: stashes, unpushed branches and ignored files stay local."
- "On a new machine I clone once, and from then on I just fetch and pull."
- "We follow semantic versioning, so a breaking change means a new major version, and every release is an annotated tag."
- "Our CI uses a shallow clone for speed, but the release job fetches the full history so version detection works."

---

*Notes based on the Fundamentals of Backend course (Ronin Engineer) and the Hỏi Dân IT Java Core material, plus my own research, rewritten in my own words.*
