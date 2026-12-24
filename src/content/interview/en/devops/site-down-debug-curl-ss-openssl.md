---
status: hidden
title: "A client says the website is down: how do you work through the layers with curl -v, ss, traceroute and openssl?"
level: senior
access: pro
order: 1630
subtopic: net-debug
tags: [networking, troubleshooting, linux, nginx, incident]
posts: [go-loi-mang-dig-curl-ss-openssl]
related: [dns-resolution-debug-dig-hosts-ttl, tls-certificate-errors-chain-expiry, linux-server-troubleshooting-disk-cpu-port, aws-ec2-cannot-reach-rds-debug]
quiz:
  question: "`curl -v https://shop.example.com` hangs at `Trying 1.2.3.4:443...` (the right server IP) then times out. On the server, `ss -ltnp` shows Nginx on `0.0.0.0:443`. Next suspect?"
  options:
    - "The TLS certificate has expired"
    - "The Spring Boot app behind Nginx is stuck"
    - "A firewall or security group is blocking port 443"
    - "The DNS record points to the wrong domain"
  answer: 2
  why: "The timeout is at the TCP connect step: packets are dropped on the way and never reach Nginx, even though it listens. TLS errors or a stuck app only appear after connecting; wrong DNS would not give the right IP."
  wrong:
    - "The certificate is only checked in the TLS step, after TCP connects. Here the connection never opens."
    - "With a stuck app, TCP to Nginx still connects and Nginx answers 502 or 504; it does not hang at `Trying`."
    - "DNS already resolved to `1.2.3.4`. curl is stuck at the TCP connect, the step after DNS."
---

## Short answer

Go **layer by layer, outside in**: DNS → TCP → TLS → HTTP → app; stop at the **first broken one**. The error names the layer: **timeout** is blocked, **refused** is nobody listening, **502** is the app behind the proxy down.

```mermaid
flowchart TD
  D["DNS: dig +short"] --> T["TCP: curl -v, nc -vz"]
  T -->|"timeout"| F["Firewall, security group"]
  T --> S["TLS: openssl s_client"]
  S --> H["HTTP: curl -v, status"]
  H -->|"502"| A["App: ss -ltnp, logs"]
```

**3 points to say:**

1. Go layer by layer; stop at the first broken one.
2. Timeout, refused and 502 mean different things.
3. Bypass layers to narrow it down.

## 1. How do you read the error type?

Like no water at home: check the main meter, then the pipe, then the tap; don't break the wall first.

| You see | It means |
| --- | --- |
| `Could not resolve host` | DNS |
| hangs at `Trying ...`, then timeout | firewall, SG or routing blocks |
| `Connection refused` | reached the box, nothing listens on the port |
| SSL error | certificate, chain, SNI |
| `502` / `504` | proxy up; app down / slow |

## 2. How do you narrow it down by bypassing layers?

```bash
curl -v --resolve shop.example.com:443:1.2.3.4 https://shop.example.com/  # skip DNS
nc -vz 1.2.3.4 443                       # TCP only
sudo ss -ltnp | grep -E ':443|:8080'     # who listens on the port
curl -s localhost:8080/actuator/health   # skip Nginx, call the app
```

Add `traceroute` (or `mtr`) when you suspect the path between two places, for example only one ISP fails.

## 3. Once it is technical, what do you tell the client?

- Say right away: received, what is affected, when the next update comes.
- Restore first (roll back, reopen the rule), find the root cause later.
- Afterwards: add an uptime check for the layer that just broke.

## Follow-up questions

- **Only some users fail?** Suspect DNS caches, IPv6 (a broken AAAA record), or one ISP.
- **No ping reply means the box is dead?** Not necessarily: many servers block ICMP; test TCP with `nc`.
- **Trap:** rebooting the server first; you lose the evidence, and the fault may be in DNS or the firewall, not the box.
