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

Three layers: **SSH with keys only** and **no root login**; **ufw** (Ubuntu's simple firewall) opening only 22, 80, 443; **fail2ban** banning IPs that keep guessing. Always keep **one SSH session open** while you change things.

```mermaid
flowchart TD
  K["Add key, sudo user"] --> T["Test login in a 2nd window"]
  T --> S["Disable passwords and root"]
  S --> U["ufw: allow OpenSSH, 80, 443"]
  U --> F["fail2ban: sshd jail"]
```

**3 points to say:**

1. Keys instead of passwords; root cannot SSH in.
2. Firewall denies by default, opens port by port.
3. Test in a second session before closing the first.

## 1. How do you lock down SSH?

Like changing a door lock: make sure the new key opens it before throwing away the old one.

```bash
# /etc/ssh/sshd_config.d/00-hardening.conf   (sshd keeps the FIRST value: a 99-... file loses to 50-cloud-init.conf)
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
# sudo sshd -t && sudo systemctl reload ssh   (check syntax, then reload)
# sudo sshd -T | grep -i passwordauthentication   (must print "no")
```

## 2. Which ports do you open?

```bash
sudo ufw default deny incoming
sudo ufw allow OpenSSH            # 22, do this BEFORE enabling
sudo ufw allow 80,443/tcp
sudo ufw enable && sudo ufw status verbose
```

On EC2 there is also a **Security Group** outside the machine; keep both layers in line.

## 3. What does fail2ban do?

- It reads login logs; an IP failing `maxretry` times within `findtime` is banned for `bantime`.
- Install with `sudo apt install fail2ban` and enable the `[sshd]` jail in `/etc/fail2ban/jail.local`.
- Check it with `sudo fail2ban-client status sshd`.
- With passwords off, fail2ban mostly cuts log noise; keys remain the main defence.

## Follow-up questions

- **Does moving SSH off port 22 help?** It cuts bot scans but does not replace keys. Ubuntu 24.04 starts sshd through `ssh.socket`: after changing `Port`, run `systemctl daemon-reload` and `systemctl restart ssh.socket`.
- **No SSH key on your new laptop?** `ssh-keygen -t ed25519`, then `ssh-copy-id deploy@server`.
- **Passwords still work after you turned them off?** sshd keeps the first value it reads; the provider's `50-cloud-init.conf` sorts before a `99-...` file. Name yours `00-...` and verify with `sshd -T`.
- **Trap:** trusting ufw to block everything while Docker's `-p 5432:5432` bypasses it; bind to `127.0.0.1`.
