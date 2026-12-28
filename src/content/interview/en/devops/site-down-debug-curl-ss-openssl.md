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

Work from the outside in: DNS, TCP, TLS, HTTP, app, and stop at the first broken layer. A timeout usually means blocked, refused means nobody listens on the port, 502 means the app behind the proxy is down.

```mermaid
flowchart TD
  D["DNS: dig +short"] --> T["TCP: curl -v, nc -vz"]
  T -->|"timeout"| F["Firewall, security group"]
  T --> S["TLS: openssl s_client"]
  S --> H["HTTP: curl -v, status"]
  H -->|"502"| A["App: ss -ltnp, logs"]
```

**3 points to say:**

1. One command per layer.
2. Timeout, refused and 502 mean different things.
3. Bypass layers to narrow it down.

## 1. Finding the broken layer with `curl -v`

`curl -v` reports each step in order: resolve the name, connect TCP, do the TLS handshake, then send HTTP. Where it stops is the broken layer, and everything before it has passed.

| You see | It means |
| --- | --- |
| `Could not resolve host` | DNS |
| hangs at `Trying ...`, then timeout | firewall, SG or routing blocks |
| `Connection refused` | reached the box, nothing listens on the port |
| SSL error | certificate, chain, SNI |
| `502` / `504` | proxy up; app down / slow |

For an SSL error, continue with `openssl s_client -connect shop.example.com:443 -servername shop.example.com`, which prints the chain and the certificate.

## 2. Testing each layer separately with `curl`, `nc` and `ss`

```bash
curl -v --resolve shop.example.com:443:1.2.3.4 https://shop.example.com/  # skip DNS
nc -vz 1.2.3.4 443                       # TCP only
sudo ss -ltnp | grep -E ':443|:8080'     # who listens on the port
curl -s localhost:8080/actuator/health   # skip Nginx, call the app
```

If the last command says `UP` while clients get 502, the app is alive, so check the Nginx config for something like a wrong port. If `ss` shows Nginx on 443 but `nc` times out from outside, look at the firewall and the security group. When only one ISP's customers are affected, add `mtr` or `traceroute` from their side.

## 3. Updating the client during the incident

Tell them right away that you have it, what is affected, and when the next update comes. Roll back or reopen the rule so the site is up first, and look for the root cause afterwards. When it's over, add an uptime check for the layer that broke.

## Follow-up questions

- **Only some users fail?** Suspect DNS caches, a broken AAAA (IPv6) record, or one ISP.
- **No ping reply means the box is dead?** Not necessarily, many servers block ICMP. Test TCP with `nc`.
- **Trap:** Rebooting the server as soon as the report comes in. The state at the time of failure is gone, and if the fault was in DNS or the firewall nothing has changed.
