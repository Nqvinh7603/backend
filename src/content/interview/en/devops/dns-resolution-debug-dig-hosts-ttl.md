---
status: hidden
title: "You changed a DNS record but the server still calls the old IP: how do you check with dig, /etc/hosts and TTL?"
level: mid
access: pro
order: 1610
subtopic: net-debug
tags: [dns, linux, networking, troubleshooting]
posts: [go-loi-mang-dig-curl-ss-openssl]
related: [route53-records-ttl-server-migration, linux-server-troubleshooting-disk-cpu-port]
quiz:
  question: "`dig +short api.example.com @8.8.8.8` returns the new IP, but `curl` on the same server still hits the old one. First suspect?"
  options:
    - "Route 53 has not finished propagating the new record"
    - "`curl` uses its own DNS-over-HTTPS, so it lags behind `dig`"
    - "The record's TTL is too low, so the resolver ignores it"
    - "An `/etc/hosts` line overrides it; `dig @8.8.8.8` asks that server and misses it"
  answer: 3
  why: "`dig @server` asks that DNS server and skips `/etc/hosts`; `curl` and apps use the system resolver, which reads `/etc/hosts` first. Compare it with `getent hosts`."
  wrong:
    - "`8.8.8.8` already returns the new IP, so the new record has reached public resolvers."
    - "By default `curl` uses the system resolver; it uses DNS-over-HTTPS only when you pass `--doh-url`."
    - "A low TTL only makes caches expire sooner, so the new IP shows up faster. Resolvers do not skip records over TTL."
---

## Short answer

A name goes through several caches before it reaches the authoritative name server. Ask each layer to find the one still holding the old IP. The TTL is how long a record may stay in a cache.

```mermaid
flowchart TD
  A["App, curl"] --> H["/etc/hosts"]
  H -->|"not found"| L["Machine cache: systemd-resolved"]
  L --> R["ISP / VPC resolver"]
  R --> N["Authoritative NS (Route 53)"]
  D["dig @8.8.8.8"] -.->|"skips /etc/hosts"| R
```

**3 points to say:**

1. `dig @server` skips `/etc/hosts`; `getent hosts` reads it.
2. Ask the authoritative server for the real record.
3. Caches keep the old IP until the TTL ends.

## 1. Find the DNS layer that still holds the old IP

Route 53 has the new IP, yet the `Trying` line from `curl -v` shows the old one. `curl` and your app go through the system resolver, which reads `/etc/hosts` before DNS. Run these from top to bottom. When one of them returns the new IP, the stale layer sits before it.

```bash
getent hosts api.example.com            # what the app sees, incl. /etc/hosts
dig +short api.example.com              # via the configured resolver (on Ubuntu: systemd-resolved, which also reads /etc/hosts)
dig api.example.com @ns-123.awsdns-15.com  # authoritative: the real record
dig +trace api.example.com              # walk down from the root
```

## 2. Clear the DNS cache at each layer

Open `/etc/hosts` first, since it often has a line someone added for a test and forgot. Then clear the machine's cache, which on Ubuntu is `resolvectl flush-caches`. You can't flush an external resolver, so you wait. The second column of the `dig` output is the number of seconds left.

If `getent` already returns the new IP but a Java app still calls the old one, look at its connection pool or keep-alive: an open connection never asks DNS again. Set a max lifetime on the pool or restart the app. The JVM's own DNS cache lasts only 30 seconds by default (`networkaddress.cache.ttl`), so it is rarely to blame.

## 3. NXDOMAIN and SERVFAIL errors

When `dig` returns no IP, read the word after `status:`

- `NXDOMAIN`: the record doesn't exist, or was created in the wrong hosted zone. Compare `dig NS example.com` with the hosted zone's NS; they must match.
- `SERVFAIL`: usually a DNSSEC error or a name server not answering.

## Follow-up questions

- **What do you do before changing an IP?** Lower the TTL to 60 seconds, wait out the old TTL, then switch.
- **Why does a brand-new record fail at first and work later?** "Does not exist" answers are cached too (negative caching).
- **Trap:** If you stop once `dig @8.8.8.8` shows the new IP, you miss the stale line in `/etc/hosts` and the app keeps calling the wrong server.
