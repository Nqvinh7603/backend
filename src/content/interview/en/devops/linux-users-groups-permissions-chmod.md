---
status: hidden
title: "Users, groups, chmod and chown on Linux: how do you grant a Spring Boot app access, and why not chmod 777?"
level: junior
access: pro
order: 210
subtopic: linux-server
tags: [linux, permissions, chmod, security]
posts: [deploy-spring-boot-vps-systemd-nginx]
related: [spring-boot-systemd-service, ssh-hardening-ufw-fail2ban]
quiz:
  question: "The app cannot write to `/var/log/order-api`. A colleague suggests `chmod -R 777` to move fast. What is the right fix?"
  options:
    - "Run the app as root so folder permissions stop mattering"
    - "Keep 777 because the log folder holds nothing important"
    - "`chown -R app:app` that folder; mode 750 is enough"
    - "Delete the folder and let the app recreate it on startup"
  answer: 2
  why: "Making the app's user the owner lets it write while nobody else can. 777 lets every user (including a hijacked process) write and replace files; running as root is worse."
  wrong:
    - "If an app running as root is taken over, the attacker has root on the whole machine. One folder's permissions are not worth that."
    - "777 lets every user and process on the machine edit or delete logs. Logs often hold sensitive data and are evidence in an investigation."
    - "The `app` user usually may not create folders under `/var/log`, so after the delete the app still cannot write."
---

## Short answer

Every file has an owner, a group, and read, write and execute permissions for each of them and for everyone else. Create a separate user for the app and `chown` its folders to that user.

| Number | Permissions | Use for |
|---|---|---|
| `750` | owner all, group read + enter, others none | app folder |
| `640` | owner read/write, group read | config file |
| `600` | owner read/write only | secrets, SSH keys |

**3 points to say:**

1. The app runs as its own user, never root.
2. Fix the owner with `chown`; don't loosen modes.
3. 777 lets any process modify your files.

## 1. Converting `-rw-r-----` to the number 640

Skip the first character and split the other nine into three groups: owner, group, others. In each group `r` is 4, `w` is 2 and `x` is 1, and they add up to one digit.

```bash
ls -l /opt/order-api
# -rw-r----- 1 app app  52M app.jar   → 640: app reads/writes, group app reads
```

Here the owner has `rw-`, which is 6, the group has `r--`, which is 4, and others have nothing, so 0.

## 2. Creating the `app` user and running `chown` on its folders

```bash
sudo useradd --system --shell /usr/sbin/nologin app   # cannot log in
sudo mkdir -p /opt/order-api /var/log/order-api
sudo chown -R app:app /opt/order-api /var/log/order-api
sudo chmod 750 /opt/order-api
sudo chmod 600 /etc/order-api/app.env                  # DB password
```

The app can write its logs because it owns the folder, and nobody else needed wider access. If the person deploying has to look inside, add them to the group with `sudo usermod -aG app deploy`; it takes effect at the next login. Forget the `a` and that user drops out of their other supplementary groups, possibly losing `sudo` too.

## 3. Why you should not use `chmod 777`

With 777, every user and process on the machine can write there, including some other service that was just taken over. It overwrites `app.jar`, and after the next restart foreign code runs with the app's rights and reads the DB password. SSH goes further and refuses any private key that others can read.

## Follow-up questions

- **Why does a folder need `x`?** So you can `cd` into it and open files inside.
- **Modes look right but still Permission denied?** A parent folder lacks `x` (check with `namei -l <file>`), or SELinux/AppArmor blocks it.
- **Trap:** Typing `chmod 777` at the first Permission denied means you don't know which user the app runs as. Check `ps -o user= -p <pid>`, then `chown`.
