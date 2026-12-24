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

Every file has an **owner (user)**, a **group** and **r/w/x** permissions for three classes: owner, group, others. Give the app its **own user** and `chown` its folders to that user; **777** means anyone can write.

| Number | Permissions | Use for |
|---|---|---|
| `750` | owner all, group read + enter, others none | app folder |
| `640` | owner read/write, group read | config file |
| `600` | owner read/write only | secrets, SSH keys |

**3 points to say:**

1. The app runs as its own user, never root.
2. Fix the owner with `chown` instead of loosening modes.
3. 777 lets any process modify your files.

## 1. How do you read permissions?

Like keys to a shared flat: the landlord (user) has every key, flatmates (group) can come in and look, strangers (others) get none. Each digit is a sum: **r**ead = 4, **w**rite = 2, e**x**ecute = 1.

```bash
ls -l /opt/order-api
# -rw-r----- 1 app app  52M app.jar   → 640: app reads/writes, group app reads
```

## 2. How do you create the app user and grant access?

```bash
sudo useradd --system --shell /usr/sbin/nologin app   # cannot log in
sudo mkdir -p /opt/order-api /var/log/order-api
sudo chown -R app:app /opt/order-api /var/log/order-api
sudo chmod 750 /opt/order-api
sudo chmod 600 /etc/order-api/app.env                  # DB password
```

Add the deploy user to the group with `sudo usermod -aG app deploy` (without `-a` it loses its other groups; it takes effect at the next login).

## 3. Why is 777 dangerous?

- Every user and every process **can modify** the file, including one an attacker took over.
- Someone replaces `app.jar` and foreign code runs with the app's rights.
- SSH refuses keys with loose permissions; many tools do the same.

## Follow-up questions

- **`sudo` vs logging in as root?** `sudo` is per command and logs who ran what; a root login hides who it was.
- **Why does a folder need `x`?** To enter it (`cd`) and open files inside.
- **Modes look right but still Permission denied?** A parent folder lacks `x` (`namei -l <file>`), or SELinux/AppArmor blocks it.
- **Trap:** "Permission denied? Just `chmod 777`." Find the user actually running it (`ps -o user= -p <pid>`) and `chown`.
