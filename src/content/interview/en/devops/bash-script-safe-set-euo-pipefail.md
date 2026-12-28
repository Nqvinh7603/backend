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

Put `set -euo pipefail` under the shebang so an error stops the script, quote every variable, and write it so a second run gives the same result (idempotent).

| Flag | Without it | With it |
|---|---|---|
| `-e` | a failed command, script carries on | stops at the failure |
| `-u` | unset variable becomes empty | stops and names it |
| `-o pipefail` | `a \| b` only checks `b` | a failure in `a` counts |

**3 points to say:**

1. `set -euo pipefail` at the top.
2. Block empty variables with `${VAR:?}`.
3. `mkdir -p`, `ln -sfn` make reruns safe.

## 1. `set -e` and `pipefail` stop the script on errors

The disk is full and the `cp` line below fails. Without `-e`, Bash carries on, `current` points at a directory with no usable jar, and the app can't start again. With `-e` the script stops at `cp`.

```bash
#!/usr/bin/env bash
set -euo pipefail
RELEASE_DIR="/opt/order-api/releases/${1:?version required}"
mkdir -p "$RELEASE_DIR"                          # no error if it exists
cp app.jar "$RELEASE_DIR/"
ln -sfn "$RELEASE_DIR" /opt/order-api/current    # swap symlink, safe to rerun
```

In `pg_dump shop | gzip > shop.sql.gz`, `pg_dump` can fail while `gzip` succeeds, and without `pipefail` the whole line counts as fine.

## 2. Blocking empty variables to avoid `rm -rf /*`

With `DIR` empty, `rm -rf $DIR/*` deletes from the root of the machine. GNU `rm` only refuses a bare `/`, so `/*` gets through. `set -u` catches a variable that was never set; `"${DIR:?}"/*` also catches one that is set but empty.

Missing quotes delete the wrong things too: after `f="my file"`, `rm $f` removes two files, `my` and `file`. Run ShellCheck in CI and it points out each of these.

## 3. Writing idempotent scripts that are safe to rerun

A deploy that died halfway has to be safe to run again:

| Breaks on a rerun | Safe on a rerun |
|---|---|
| `mkdir /opt/app` | `mkdir -p /opt/app` |
| `echo "x" >> config` | `grep -qx "x" config \|\| echo "x" >> config` |
| `useradd app` | `id app \|\| useradd --system app` |

For many hosts, move to [Ansible](https://steelreed.com/en/interview/devops/ansible-playbook-idempotency-vs-terraform/).

## Follow-up questions

- **Cleaning up temp files on failure?** `trap 'rm -rf "$TMP"' EXIT`.
- **Which errors does `set -e` miss?** A command that fails in an `if` condition or before `||` doesn't stop the script.
- **Two deploys running at once?** Wrap the script in `flock -n /var/lock/deploy.lock`; the second run exits at once.
- **Trap:** Adding `|| true` to quiet a red script silences the real failure too, and you find out the day you need that backup.
