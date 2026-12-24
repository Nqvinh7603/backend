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

DNS answers are **cached** for **TTL** seconds. For a smooth move: **lower the TTL to 60** one old TTL ahead, **run both servers**, change the record, and shut the old one down only once it **gets no traffic**.

| Record | Points to | Notes |
|---|---|---|
| A / AAAA | IPv4 / IPv6 | EC2 with an Elastic IP |
| CNAME | another name | not allowed at the root domain |
| Alias (AWS only) | ALB, CloudFront, S3 | allowed at the root, no query charges |

**3 points to say:**

1. Lower the TTL early enough.
2. Both servers run on the same database.
3. Watch the old server's logs until requests stop.

## 1. What does the timeline look like?

Like moving a shop: tell customers the new address, but keep the old shop open until nobody walks in.

1. **T−1 day**: TTL 86400 → 60.
2. **T−1 hour**: new server running, tested with `curl --resolve api.example.com:443:<new IP> https://api.example.com/actuator/health`.
3. **T**: point the A record at the new IP.
4. **T+30 min**: no requests in the old server's logs, shut it down; raise TTL to 3600.

## 2. How do you check DNS?

```bash
dig +short api.example.com              # the IP being returned
dig api.example.com @8.8.8.8            # ask Google's resolver, see the remaining TTL
dig api.example.com @ns-123.awsdns-15.com   # ask Route 53's name server directly
```

## 3. Want a gradual move?

- **Weighted routing**: 10% to the new server, watch errors, increase.
- Put a **load balancer** in front: next time you only swap targets and DNS never changes.
- Both servers write to one DB; if the DB moves too, that is a separate migration.

## Follow-up questions

- **Does a lower TTL apply at once?** No; resolvers that cached the old record keep it until the old TTL expires.
- **Does Java cache DNS?** Yes, per `networkaddress.cache.ttl`; Java clients of your API may hold the old IP longer.
- **Trap:** shutting the old server right after changing the record, so users with the cached IP hit errors.
