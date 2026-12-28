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

Nine o'clock on Monday morning, a client writes "the site is down". The server's CPU is at 5% and the app log has no errors. You read the log once more, restart the app to be safe, ask the client to try again, and it still fails. 40 minutes later someone thinks of checking DNS: the record had just been changed to the old server's IP.

The app log was clean because no request had reached the app. It has to pass several stretches first, and when one is broken there is no point looking at the next:

```mermaid
flowchart TD
  D["DNS: dig +short"] --> T["TCP: ss, curl -v"]
  T --> S["TLS: openssl s_client"]
  S --> H["HTTP: curl -v, status"]
  H --> A["App: logs, journalctl"]
```

## Where the name points

```bash
dig +short api.example.com              # 203.0.113.10 -> is it the server's IP?
dig api.example.com @8.8.8.8 | grep -A1 'ANSWER SECTION'   # 2nd column is the remaining TTL
getent hosts api.example.com            # what the OS resolver returns, /etc/hosts included (dig skips it)
```

Compare the first line with the server's real IP, digit by digit, instead of letting it pass because it looks familiar. The case above ends right here. If you have just fixed DNS and still see the old address, look at the TTL: that is how many seconds the old answer stays in the cache.

Sometimes `dig` shows the new IP while the app still calls the old one. `dig` asks DNS directly, but the app goes through the operating system, where `/etc/hosts` may override the answer. The app may also be holding connections opened before the change, and then the connection pool has to be refreshed.

## Whether anyone listens on the port

```bash
sudo ss -ltnp | grep ':443'             # LISTEN 0.0.0.0:443 users:(("nginx",...))
sudo ss -ltnp | grep ':8080'            # 127.0.0.1:8080 -> only accepts local traffic
```

Run both on the server. The second line is the Spring Boot app behind Nginx, and listening on `127.0.0.1` is what you want there. If Nginx also listens only on `127.0.0.1`, nobody outside gets in.

Even with someone listening, it may be out of reach, because a command run on the server doesn't pass through the firewall or the security group. Try from your own machine as well and read what curl complains about:

| curl says | Where you are stuck |
| --- | --- |
| `Could not resolve host` | DNS |
| `Connection refused`, `Could not connect to server` (immediately) | the machine was reached, nobody listens on that port |
| `Connection timed out` (after hanging) | packets are blocked, or the IP is wrong |
| `SSL certificate problem` | the certificate; the app has received nothing |
| HTTP 502, 504 | past Nginx, the app is dead or slow |

Newer versions of curl end with "Could not connect to server". Add `-v` to see the words "Connection refused".

## The browser works but curl reports a certificate error

```bash
openssl s_client -connect api.example.com:443 -servername api.example.com </dev/null 2>/dev/null \
  | openssl x509 -noout -dates -subject -ext subjectAltName   # notAfter=..., DNS:api.example.com
```

Check whether `notAfter` is in the past and whether your domain is in the `DNS:` list. With an expired certificate or a wrong name, browsers complain too, so those are easy to spot.

The harder case is when browsers are fine but curl and a partner's Java app are not. The server sends only its own certificate and leaves out the intermediate one that links it to the root CA. Browsers can usually find the missing piece themselves; curl and the JVM can't. Run `openssl s_client` without filtering its output and you will see `Verify return code: 21 (unable to verify the first certificate)`. In the Nginx config, change `cert.pem` to `fullchain.pem` and it goes away.

## Trying a new server before touching DNS

```bash
curl -v https://api.example.com/health  # * Connected to ... port 443; < HTTP/1.1 200
curl -v --resolve api.example.com:443:203.0.113.20 https://api.example.com/health
                                        # test the new server before switching DNS
```

`curl -v` goes through all four stretches in one command, so once you are used to it you can type it first and then look closely at the broken part. `--resolve` tells curl to use the IP you give for that name, and the certificate is still checked as in real life. Before moving servers, run that line, and change DNS only after you see a 200.

Containers usually don't have these tools. Start a `nicolaka/netshoot` container on the same network and you have them all. And when the app log already has a stack trace, read that first and skip the walk from DNS.

## Exercises

### Exercise 1: Read the incident

You have just moved the app to a new server. On the new server, `curl -v http://localhost:8080/health` returns 200. From your machine, `curl -v https://api.example.com` says `Connection timed out`. `dig +short api.example.com` shows the new server's IP. An AI says the app is broken, restart it. What do you do?

::::deep[Solution to Exercise 1]
DNS is right and the app returns 200 on the spot, so a restart won't help.

It timed out and wasn't refused, which means the packets are blocked on the way. Check whether the security group (on AWS) and `ufw status` allow 443. New servers often miss this step.

If you open it and the error changes to refused, you are reaching the machine but nobody listens on 443. Run `ss -ltnp | grep ':443'` to see whether Nginx is up.

When it is fixed, test again from your own machine, not from the server, and only then tell the client.
::::

To understand where those error messages come from, read [Networking for backend engineers](https://steelreed.com/en/posts/mang-may-tinh-cho-backend-tcp-dns-tls/).

## Useful phrases for interviews

- "First I check what the domain resolves to with dig."
- "Connection refused means nothing is listening on that port."
- "A timeout usually points to a firewall or a security group."
- "The server was missing the intermediate certificate in the chain."
- "I debug layer by layer, from DNS up to the app."
