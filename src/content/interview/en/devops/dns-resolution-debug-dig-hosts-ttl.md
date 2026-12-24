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

A name passes through **several caches** before the **authoritative name server**. Ask each layer which one still holds the old IP; caches keep it until the **TTL** (the record's time to live) runs out.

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

## 1. Which command checks each layer?

Like asking for directions: ask the nearest person first, and if they are wrong, go all the way to the map maker.

```bash
getent hosts api.example.com            # what the app sees, incl. /etc/hosts
dig +short api.example.com              # via the configured resolver (on Ubuntu: systemd-resolved, which also reads /etc/hosts)
dig api.example.com @ns-123.awsdns-15.com  # authoritative: the real record
dig +trace api.example.com              # walk down from the root
```

## 2. Which layer usually holds the old IP?

- **`/etc/hosts`**: a line someone added for a test and forgot.
- **Machine cache**: `resolvectl flush-caches` on Ubuntu.
- **External resolver**: you cannot flush it; wait for the TTL (second column in `dig` output).
- **JVM**: caches for only 30 seconds by default (`networkaddress.cache.ttl`). The usual culprit is a **connection pool** or keep-alive still holding connections to the old IP: set a max lifetime or restart the app.

## 3. The domain does not resolve at all?

- `dig` returns `NXDOMAIN`: the record does not exist, or it is in the wrong **hosted zone**.
- The domain's name servers (`dig NS example.com`) must match the hosted zone's NS.
- `SERVFAIL`: usually a DNSSEC error or a name server not answering.

## Follow-up questions

- **Before changing an IP?** Lower the TTL to 60 seconds, wait out the old TTL, then switch.
- **Why "failed once, works later"?** "Does not exist" answers are cached too (negative caching).
- **Trap:** seeing `dig @8.8.8.8` correct and concluding "DNS is fine", forgetting the app reads `/etc/hosts` first.
