---
title: "An app on EC2 cannot connect to RDS. In what order do you check things?"
level: senior
access: max
order: 1360
subtopic: aws
tags: [aws, rds, vpc, troubleshooting]
related: [aws-vpc-subnet-security-group, aws-rds-multi-az-vs-read-replica]
quiz:
  question: "From EC2, `nc -zv <rds-endpoint> 5432` hangs and then times out. What is the most likely cause?"
  options:
    - "Wrong password for the database user"
    - "A table is missing in the schema"
    - "The app's connection pool is exhausted"
    - "The RDS security group has no inbound 5432 from the EC2 instance (or a route is missing)"
  answer: 3
  why: "A timeout means packets never arrive or are silently dropped: security group, NACL or route. A wrong password, a missing table or an exhausted pool only happen after the TCP connection succeeds."
  wrong:
    - "With a wrong password TCP still connects and `nc` reports success. The error only shows at login."
    - "A missing table is an SQL error after login. `nc` only tries to open a TCP connection."
    - "`nc` does not go through the app's pool; it opens its own TCP connection straight to RDS."
---

## Short answer

Go from the outside in: DNS, route, security group, then the database. A timeout means the network blocks you; connection refused means you reached the host but nothing listens on that port; auth failed means you reached the DB.

```mermaid
flowchart LR
  D["DNS"] --> R["Route"] --> S["Security group / NACL"] --> P["DB port"] --> A["Auth"]
```

**3 points to say:**

1. Timeout: suspect security group, NACL, route.
2. Refused: wrong port or DB down. Auth failed: you reached the DB.
3. Verify each step with one command.

## 1. DNS and network location

- `nslookup <endpoint>`: does it return a private IP?
- Are the app and RDS in the same VPC? Different VPCs need peering or Transit Gateway, with routes on both sides.

## 2. Security group and NACL

- Does the RDS security group allow inbound 5432 from the EC2 security group?
- NACLs are stateless: do they block 5432 or the ephemeral return ports?
- Run `nc -zv <endpoint> 5432` from EC2 to test the network. VPC Reachability Analyzer shows where traffic is blocked.

## 3. Once TCP works

Check the username and password (was the secret just rotated?), mandatory SSL, `too many connections` when the pool exceeds `max_connections`, and the database name.

## Follow-up questions

- **Works from a laptop but not from the app?** The two sources have different security groups and subnets.
- **It worked yesterday, now times out?** Someone changed a security group or route; check CloudTrail.
- **Trap:** opening the DB security group to `0.0.0.0/0` "just to test" and forgetting to close it.
