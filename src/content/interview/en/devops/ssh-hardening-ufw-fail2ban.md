---
status: hidden
title: "You get a fresh VPS: how do you lock down SSH, turn on the ufw firewall and fail2ban without locking yourself out?"
level: mid
access: pro
order: 260
subtopic: linux-server
tags: [linux, ssh, firewall, security]
posts: [deploy-spring-boot-vps-systemd-nginx]
related: [linux-users-groups-permissions-chmod, aws-vpc-subnet-security-group, docker-port-mapping-publish]
quiz:
  question: "The VPS runs ufw allowing only 22, 80, 443. A Docker container runs Postgres with `-p 5432:5432`. Is 5432 reachable from the Internet?"
  options:
    - "No, ufw blocks every port that was not `allow`ed"
    - "Yes: Docker adds its own iptables rules that bypass ufw"
    - "No, Docker only opens ports inside the container network"
    - "Yes, but only when the container runs as root"
  answer: 1
  why: "Docker writes its own NAT rules, so ports published on `0.0.0.0` skip ufw. Bind `127.0.0.1:5432:5432` or do not publish the DB port at all."
  wrong:
    - "True for ports opened by host processes. Ports Docker publishes go through its own NAT rules, which ufw never sees."
    - "`-p 5432:5432` publishes the port on every host interface, not only the container network."
    - "Publishing is done by the Docker daemon and does not depend on the user inside the container."
---

## Short answer

SSH takes keys only and refuses root, ufw (Ubuntu's firewall) opens just 22, 80 and 443, and fail2ban bans IPs that keep guessing. Keep one SSH session open the whole time you make changes.

```mermaid
flowchart TD
  K["Add key, sudo user"] --> T["Test login in a 2nd window"]
  T --> S["Disable passwords and root"]
  S --> U["ufw: allow OpenSSH, 80, 443"]
  U --> F["fail2ban: sshd jail"]
```

**3 points to say:**

1. Keys instead of passwords, no root login.
2. Firewall denies by default, opens port by port.
3. Test in a second session first.

## 1. Allowing SSH login with keys only

Keep your current SSH window open. Create a user with sudo, copy your key over, then open a second window and log in as that user. Turn passwords off only once you're in and `sudo` works. If the config is wrong, the first window is still there to fix it.

```bash
# /etc/ssh/sshd_config.d/00-hardening.conf   (sshd keeps the FIRST value: a 99-... file loses to 50-cloud-init.conf)
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
# sudo sshd -t && sudo systemctl reload ssh   (check syntax, then reload)
# sudo sshd -T | grep -i passwordauthentication   (must print "no")
```

After the reload, try logging in from a new window once more.

## 2. Allow port 22 before enabling ufw

Running `ufw enable` before port 22 is open is the quickest way to lock yourself out, so `allow OpenSSH` has to come before `enable`:

```bash
sudo ufw default deny incoming
sudo ufw allow OpenSSH            # 22, do this BEFORE enabling
sudo ufw allow 80,443/tcp
sudo ufw enable && sudo ufw status verbose
```

On EC2 there is also a Security Group outside the machine. A port is reachable only when both layers allow it.

Docker is the exception to remember. It writes its own iptables rules, so `-p 5432:5432` exposes Postgres to the Internet even though ufw never allowed it. Write `-p 127.0.0.1:5432:5432`, or don't publish the DB port.

## 3. fail2ban reads the log and bans IPs

An IP that fails `maxretry` times within `findtime` is banned for `bantime`. Install it with `sudo apt install fail2ban`, enable the `[sshd]` jail in `/etc/fail2ban/jail.local`, and check it with `sudo fail2ban-client status sshd`. With passwords off, it mostly keeps the log cleaner.

## Follow-up questions

- **Does moving SSH off port 22 help?** It cuts bot scans but doesn't replace keys. Ubuntu 24.04 starts sshd through `ssh.socket`, so after changing `Port` run `systemctl daemon-reload`, then `systemctl restart ssh.socket`.
- **No SSH key on a new laptop?** `ssh-keygen -t ed25519`, then `ssh-copy-id deploy@server`.
- **Trap:** Naming your config file `99-hardening.conf`. sshd keeps the first value it reads, so the provider's `50-cloud-init.conf` wins and passwords still work. Check with `sshd -T`.
