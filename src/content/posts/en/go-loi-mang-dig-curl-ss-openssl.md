---
status: hidden
title: "A network debugging toolkit for DevOps: dig, curl, ss, openssl"
description: "A client says \"the site is down\", the server is idle, the app log is clean, and it takes 40 minutes to find that DNS points at the old server. Walk from the domain name to the app with dig, ss, openssl and curl, and read the error text to know where you are stuck."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [linux, networking, dns, tls, troubleshooting]
---

:::summary
When someone says the site won't open, the request often hasn't reached the app at all, so the app log can't help. Follow the request's own path: where the name points, whether anyone listens on the port, whether the certificate is fine, and only then HTTP and the app. Each stretch has one command, and curl's error text tells you which one you are stuck on.
:::

Nine o'clock on Monday morning, a client writes "the site is down". The server's CPU is at 5% and the app log has no errors. 40 minutes later someone checks DNS: the record had just been changed to the old server's IP, so no request had reached the app. Check in the order a request travels; when one stage is broken the next never runs:

```mermaid
flowchart TD
  D["DNS: dig +short"] --> T["TCP: ss, curl -v"]
  T --> S["TLS: openssl s_client"]
  S --> H["HTTP: curl -v, status"]
  H --> A["App: logs, journalctl"]
```

## Check the domain's DNS with dig

**Compare the IP from `dig` with the server's real IP first. The incident above would have been found at this step.**

```bash
dig +short api.example.com              # 203.0.113.10 -> is it the server's IP?
dig api.example.com @8.8.8.8 | grep -A1 'ANSWER SECTION'   # 2nd column is the remaining TTL
getent hosts api.example.com            # what the OS resolver returns, /etc/hosts included (dig skips it)
```

| What you see | Possible cause |
| --- | --- |
| DNS just fixed, still the old IP | The old answer is cached; the TTL is the seconds left |
| `dig` shows the new IP, the app calls the old one | `/etc/hosts` overrides it, because the app goes through the OS. Or the app holds connections opened earlier; refresh the connection pool |

## Check the port with ss and read curl's error text

**`ss` shows whether anything listens on the port. To know if outsiders can reach it, run `curl` from another machine.**

```bash
sudo ss -ltnp | grep ':443'             # LISTEN 0.0.0.0:443 users:(("nginx",...))
sudo ss -ltnp | grep ':8080'            # 127.0.0.1:8080 -> only accepts local traffic
```

A Spring Boot app behind Nginx should listen only on `127.0.0.1`. If Nginx does the same, nobody outside gets in.

A command run on the server doesn't pass the firewall or security group, so run `curl` from your own machine as well:

| curl says | Where you are stuck |
| --- | --- |
| `Could not resolve host` | DNS |
| `Connection refused`, `Could not connect to server` (immediately) | TCP: the machine was reached, but nothing listens on that port |
| `Connection timed out` (after hanging) | TCP: packets are blocked, or the IP is wrong |
| `SSL certificate problem` | TLS: the certificate is bad, the request hasn't reached the app |
| HTTP 502, 504 | HTTP: Nginx was reached, the app is down or slow |

## Check the TLS certificate with openssl s_client

**When browsers are fine but curl and Java apps fail, the server is usually not sending the intermediate certificate.**

```bash
openssl s_client -connect api.example.com:443 -servername api.example.com </dev/null 2>/dev/null \
  | openssl x509 -noout -dates -subject -ext subjectAltName   # notAfter=..., DNS:api.example.com
```

- Expired (`notAfter` is in the past) or wrong name (not in the `DNS:` list): browsers complain too.
- Missing intermediate: unfiltered `openssl s_client` shows `Verify return code: 21 (unable to verify the first certificate)`. In Nginx, change `cert.pem` to `fullchain.pem` and reload.

The intermediate certificate links the server's own to the root CA. Browsers can usually find the missing piece; curl and the JVM can't.

## Test a new server with curl --resolve before changing DNS

**`--resolve` lets you test a new server under its real domain name. Change DNS only after you see a 200.**

```bash
curl -v https://api.example.com/health  # * Connected to ... port 443; < HTTP/1.1 200
curl -v --resolve api.example.com:443:203.0.113.20 https://api.example.com/health
                                        # test the new server before switching DNS
```

The certificate is still checked as in real life. `curl -v` goes through all four stages, so once you are used to it, type it first.

- Containers usually lack these tools: start a `nicolaka/netshoot` container on the same network.
- The app log already has a stack trace: read that first, no need to start from DNS.

## Exercises

### Exercise 1: curl says Connection timed out after a server move

You have just moved the app to a new server. On the new server, `curl -v http://localhost:8080/health` returns 200. From your machine, `curl -v https://api.example.com` says `Connection timed out`. `dig +short api.example.com` shows the new server's IP. An AI says the app is broken, restart it. What do you do?

::::deep[Solution to Exercise 1]
DNS is right and the app returns 200 on the spot, so a restart won't help.

It timed out and wasn't refused, which means the packets are blocked on the way. Check whether the security group (on AWS) and `ufw status` allow 443. New servers often miss this step.

If you open it and the error changes to refused, you are reaching the machine but no process listens on port 443. Run `ss -ltnp | grep ':443'` to see whether Nginx is up.

When it is fixed, test again from your own machine, not from the server, and only then tell the client.
::::

To understand where those error messages come from, read [Networking for backend engineers](https://steelreed.com/en/posts/mang-may-tinh-cho-backend-tcp-dns-tls/).

## Useful phrases for interviews

- "First I check what the domain resolves to with dig."
- "Connection refused means nothing is listening on that port."
- "A timeout usually points to a firewall or a security group."
- "The server was missing the intermediate certificate in the chain."
- "I debug layer by layer, from DNS up to the app."
