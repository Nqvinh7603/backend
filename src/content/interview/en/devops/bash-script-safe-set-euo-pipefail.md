---
status: hidden
title: "How do you write a safe Bash deploy or backup script: set -euo pipefail, quoting, and safe to run again?"
level: mid
access: pro
order: 250
subtopic: linux-server
tags: [bash, linux, scripting, deployment]
posts: [deploy-spring-boot-vps-systemd-nginx]
related: [cron-vs-systemd-timer, ansible-playbook-idempotency-vs-terraform]
quiz:
  question: "A script has `rm -rf $APP_DIR/*` and `APP_DIR` is empty because of a typo in its name. What prevents the disaster?"
  options:
    - "Run the script with `sh` instead of `bash` to be safer"
    - "Add `|| true` after `rm` so the script does not stop halfway"
    - "`set -u` and `rm -rf \"${APP_DIR:?}\"/*`: an empty variable stops it"
    - "Keep the script in `/root` so only root can run it"
  answer: 2
  why: "`set -u` stops on unset variables and `${APP_DIR:?}` also stops on empty ones; without them the command becomes `rm -rf /*` and wipes the machine. `|| true` only hides errors."
  wrong:
    - "`sh` expands an empty variable just like `bash`; the command still becomes `rm -rf /*`."
    - "`|| true` only hides the exit code of `rm`. By then the files are already gone."
    - "Where the script lives does not change the command, and run as root it can delete everything."
---

## Short answer

Start with **`set -euo pipefail`** so any error **stops the script**, **quote every variable** (`"$file"`), and make it **safe to run again** (idempotent: one run or five, same result).

| Flag | Without it | With it |
|---|---|---|
| `-e` | a failed command, script carries on | stops at the failure |
| `-u` | unset variable becomes empty | stops and names it |
| `-o pipefail` | `a \| b` only checks `b` | a failure in `a` counts |

**3 points to say:**

1. `set -euo pipefail` on the first line.
2. Quote variables; block empty ones with `${VAR:?}`.
3. Idempotent: `mkdir -p`, `ln -sfn`, check before acting.

## 1. What does a safe skeleton look like?

Like a recipe that says "no eggs? stop", instead of cooking on and serving a ruined dish.

```bash
#!/usr/bin/env bash
set -euo pipefail
RELEASE_DIR="/opt/order-api/releases/${1:?version required}"
mkdir -p "$RELEASE_DIR"                          # no error if it exists
cp app.jar "$RELEASE_DIR/"
ln -sfn "$RELEASE_DIR" /opt/order-api/current    # swap symlink, safe to rerun
```

## 2. Why quote?

- File names with spaces: `rm $f` with `f="my file"` deletes **two** files, `my` and `file`.
- Empty variables: `rm -rf $DIR/*` becomes `rm -rf /*` (GNU `rm` only refuses a bare `/`, not `/*`).
- Check with **ShellCheck** (a linter that flags quoting and variable bugs) in CI.

## 3. What does idempotent mean in a script?

| Not idempotent | Idempotent |
|---|---|
| `mkdir /opt/app` | `mkdir -p /opt/app` |
| `echo "x" >> config` | `grep -qx "x" config \|\| echo "x" >> config` |
| `useradd app` | `id app \|\| useradd --system app` |

Once a script passes a few dozen lines or many hosts, move to [Ansible](https://steelreed.com/en/interview/devops/ansible-playbook-idempotency-vs-terraform/).

## Follow-up questions

- **Cleaning up temp files on failure?** `trap 'rm -rf "$TMP"' EXIT`.
- **Does `set -e` have gotchas?** Yes: commands inside `if` or before `||` do not stop it; it is not full error handling.
- **Two deploys running at once?** Wrap the script in `flock -n /var/lock/deploy.lock`: the second run exits at once instead of clobbering the first.
- **Trap:** adding `|| true` to "fix" an error, which also hides the real failures.
