---
status: hidden
title: "Moving an app to a new server with near-zero downtime: what do you do with Route 53 records (A, CNAME, alias) and TTL?"
level: senior
access: pro_only
order: 1380
subtopic: aws-ops
tags: [aws, route53, dns, migration]
posts: []
related: [aws-ec2-resize-instance-safely, vps-docker-compose-blue-green-rollback, blue-green-vs-canary-deployment]
quiz:
  question: "An A record has a TTL of 86400 (1 day). You move servers tonight. Which step must happen the day before?"
  options:
    - "Lower the TTL to 60 seconds at least 1 day before changing the IP"
    - "Delete and recreate the A record so resolvers forget the old IP"
    - "Switch to a CNAME record because CNAMEs are never cached"
    - "Shut the old server early so users are forced to query DNS again"
  answer: 0
  why: "Resolvers keep the old IP until the old TTL runs out, so lower it at least one old TTL ahead. CNAMEs are cached too; shutting the old server early only causes errors."
  wrong:
    - "Resolvers that cached the answer keep the old IP until its TTL ends; deleting the record only adds a gap where the name does not resolve."
    - "A CNAME has a TTL and is cached just like an A record."
    - "Resolvers cannot know the server is off and keep returning the old IP until the TTL ends; users just get errors."
---

## Short answer

Resolvers keep a DNS answer for TTL seconds. Lower the TTL to 60 one old TTL ahead, run both servers, change the record, and shut the old one down only once it gets no traffic.

| Record | Points to | Notes |
|---|---|---|
| A / AAAA | IPv4 / IPv6 | EC2 with an Elastic IP |
| CNAME | another name | not allowed at the root domain |
| Alias (AWS only) | ALB, CloudFront, S3 | allowed at the root, no query charges |

**3 points to say:**

1. Lower the TTL early enough.
2. Both servers run at the same time.
3. Shut the old one down once requests stop.

## 1. Lower the TTL before changing the record

With a TTL of 86400, a resolver that asked for `api.example.com` at 21:59 remembers the old IP until 21:59 tomorrow. Change the record at 22:00 and users behind it keep hitting the old server for almost a day. So lower the TTL the day before:

1. T−1 day: change the TTL from 86400 to 60.
2. T−1 hour: the new server is running, tested with `curl --resolve api.example.com:443:<new IP> https://api.example.com/actuator/health`.
3. T: point the A record at the new IP.
4. T+30 min: once the old server's log shows no requests, shut it down and raise the TTL to 3600.

During the move both servers write to one DB. Moving the DB is a separate migration.

## 2. Checking DNS with `dig`

```bash
dig +short api.example.com              # the IP being returned
dig api.example.com @8.8.8.8            # ask Google's resolver, see the remaining TTL
dig api.example.com @ns-123.awsdns-15.com   # ask Route 53's name server directly
```

If Route 53 returns the new IP while `8.8.8.8` still returns the old one, wait for the cache to expire.

## 3. Shifting traffic gradually with weighted routing

Weighted routing can point 10% of answers at the new server; if errors don't rise, increase it step by step. If you expect to change servers again, put a load balancer in front and only swap targets.

## Follow-up questions

- **Does a lower TTL apply at once?** No. Resolvers keep a cached record until the old TTL expires.
- **Does Java cache DNS?** Yes, per `networkaddress.cache.ttl`, 30 seconds by default in the JDK. Clients that set it longer, or hold keep-alive connections, keep calling the old IP.
- **Trap:** Shut the old server down right after changing the record and anyone with the old IP cached gets errors, even though your own `dig` shows the new one.
