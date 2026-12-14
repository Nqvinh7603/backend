---
status: hidden
title: "A network debugging toolkit for DevOps: dig, curl, ss, openssl"
description: "When a client says \"the site is down\", walk the layers DNS, TCP, TLS, HTTP and then the app with four commands, dig, ss, openssl and curl: one question per layer, how to read the output and where the usual faults hide."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [linux, networking, dns, tls, troubleshooting]
---

:::summary
```mermaid
flowchart TD
  D["DNS: dig +short"] --> T["TCP: ss, curl -v"]
  T --> S["TLS: openssl s_client"]
  S --> H["HTTP: curl -v, status"]
  H --> A["App: logs, journalctl"]
```

- Debug the network **by layer**: DNS → TCP → TLS → HTTP → app; if a lower layer is broken, skip the ones above.
- **`dig +short`** answers "which IP does the name point to"; compare it with the real server IP.
- **`ss -ltnp`** on the server answers "is anyone listening on this port, and on which address".
- **`openssl s_client`** shows the certificate: expired, wrong name, missing intermediate chain.
- **`curl -v`** shows all four layers in one command; `--resolve` tests one IP without touching DNS.

**Read on if:** you usually start by reading app logs while the request never reached the app.
:::

## 1. The problem

Monday, 9 a.m., the client writes "the site is down". The server sits at 5% CPU, the app log has no errors. It takes 40 minutes to spot that the DNS record was just changed to the old server's IP.

## 2. Key idea

A request travels like a letter: look up the address (DNS), reach the right house (TCP), unlock the door (TLS), hand over the letter (HTTP), and only then does someone inside read it (the app). Debugging goes **bottom up**, one yes/no question per layer.

| Layer | Question | Command | Usual fault |
| --- | --- | --- | --- |
| DNS | Where does the name point? | `dig +short`, `dig @8.8.8.8` | old IP, TTL (cache time) not expired, `/etc/hosts` override |
| TCP | Is the port open? | `ss -ltnp`, `curl -v` | app listens on `127.0.0.1`, firewall/security group blocks |
| TLS | Is the certificate right? | `openssl s_client` | expired, wrong name, missing chain |
| HTTP | What does the proxy return? | `curl -v` | 502 (app down), 504 (app slow) |
| App | What does the app say? | `journalctl -u`, `docker logs` | exception, DB connections exhausted |

### 2.1 How do you read curl's errors?

- `Could not resolve host`: a **DNS** fault.
- `Connection refused`: the machine was reached but **nothing listens** on that port.
- `Connection timed out`: packets are **blocked or lost** (firewall, security group, wrong IP).
- `SSL certificate problem`: a **TLS** fault; the app has not even received the request.

### 2.2 When do you use this kit?

| Use when | Don't use when |
| --- | --- |
| "Can't reach it", SSL errors, timeouts | the app log already shows a 500 with a stack trace |
| right after a DNS change, server move or certificate renewal | only one feature fails while other pages work |
| only some users fail (DNS cache, private networks) | you need performance numbers: use k6, not curl |

### 2.3 What catches people out?

- **Works in the browser, fails in `curl` and Java**: the server sends only its own certificate, without the intermediate. Browsers fetch or cache the missing one; `curl` and the JVM don't. `openssl s_client` prints `Verify return code: 21 (unable to verify the first certificate)`. Fix: serve `fullchain.pem`, not `cert.pem`.
- **`dig` shows the new IP but the app still calls the old one**: `dig` asks DNS directly; the app goes through `/etc/hosts`, a local cache, or a connection pool opened before the change. Check with `getent hosts`, then recycle the pool.
- **Works on the server, times out from outside**: a test run on the server never crosses the firewall or security group. Repeat it from where the user is.

## 3. Four commands in order

```bash
dig +short api.example.com              # 203.0.113.10 -> is it the server's IP?
getent hosts api.example.com            # what the OS resolver returns, /etc/hosts included (dig skips it)
dig api.example.com @8.8.8.8 | grep -A1 'ANSWER SECTION'   # 2nd column is the remaining TTL
sudo ss -ltnp | grep ':443'             # LISTEN 0.0.0.0:443 users:(("nginx",...))
sudo ss -ltnp | grep ':8080'            # 127.0.0.1:8080 -> only accepts local traffic
openssl s_client -connect api.example.com:443 -servername api.example.com </dev/null 2>/dev/null \
  | openssl x509 -noout -dates -subject -ext subjectAltName   # notAfter=..., DNS:api.example.com
curl -v https://api.example.com/health  # * Connected to ... port 443; < HTTP/1.1 200
curl -v --resolve api.example.com:443:203.0.113.20 https://api.example.com/health
                                        # test the new server before switching DNS
```

Other platforms: Windows has `nslookup` and `Test-NetConnection -Port 443`; if a container lacks the tools, run a `nicolaka/netshoot` container on the same network.

## 4. Working with AI

**Delegate to AI:** reading long `curl -v` or `openssl s_client` output and pointing at the broken layer.

**Check yourself:**

- [ ] You compared the IP from `dig` with the server's real public IP.
- [ ] `ss -ltnp` shows the port bound to the intended address (`0.0.0.0` or `127.0.0.1`).
- [ ] The certificate's `notAfter` is more than 14 days away and its `subject` or SAN has the right name.
- [ ] You retried from outside the server (your machine), not only `curl localhost` on the server.

## 5. Exercises

### Exercise 1: Read the incident

After moving the app to a new server, `curl -v http://localhost:8080/health` on the new server returns 200. From your machine, `curl -v https://api.example.com` says `Connection timed out`. `dig +short api.example.com` returns the new server's IP. The AI says: "the app is broken, restart it". What do you do?

::::deep[Solution to Exercise 1]
- DNS is right and the app answers 200 locally: the app is fine, a restart changes nothing.
- **Timed out** (not refused) means packets are dropped before reaching the machine: check the **security group** (AWS) or `ufw status` for port 443.
- If it is open and still failing: `ss -ltnp | grep :443` to see whether Nginx runs and listens on `0.0.0.0:443`; with nobody listening the error would be `refused`.
- After the fix, retry from outside with `curl -v`, then tell the client.
::::

## Summary

- Go bottom up: DNS → TCP → TLS → HTTP → app.
- `dig` gives the IP and TTL; `ss -ltnp` tells you who listens on which port.
- `refused` means nobody listens; `timed out` means blocked.
- `openssl s_client ... | openssl x509 -noout -dates` gives the certificate's expiry.
- `curl --resolve` tests a new server without touching DNS.

Further reading: [Networking for backend engineers: DNS, TCP, TLS and debugging connections](/en/posts/mang-may-tinh-cho-backend-tcp-dns-tls).

## Useful phrases for interviews

- "First I check what the domain resolves to with dig."
- "Connection refused means nothing is listening on that port."
- "A timeout usually points to a firewall or a security group."
- "The server was missing the intermediate certificate in the chain."
- "I debug layer by layer, from DNS up to the app."

---

Self-compiled notes from official documentation and hands-on practice.
