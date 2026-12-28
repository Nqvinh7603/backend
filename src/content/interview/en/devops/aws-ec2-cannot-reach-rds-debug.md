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

Work from the outside in: DNS, route, security group, then the database. A timeout means the network is blocking you, refused means you reached the host but nothing listens on that port, and auth failed means you got as far as the DB.

```mermaid
flowchart LR
  D["DNS"] --> R["Route"] --> S["Security group / NACL"] --> P["DB port"] --> A["Auth"]
```

**3 points to say:**

1. Timeout: suspect security group, NACL, route.
2. Refused: wrong port or DB down.
3. Verify each step with one command.

## 1. Telling timeout, refused and auth failed apart

`Connect timed out` means packets went out and nobody answered, so leave the password alone for now. With `Connection refused` a machine did answer: check the port and the state of the RDS instance. `password authentication failed` means the network is fine, so go straight to section 4.

## 2. Checking DNS and the route to RDS

On the EC2 instance, run `nslookup <endpoint>`; you want a private IP back. If the app and RDS sit in different VPCs, you need peering or a Transit Gateway, with routes on both sides.

## 3. Checking the RDS security group and the NACL

Run `nc -zv <endpoint> 5432` from EC2. If it hangs, open the RDS security group and look for an inbound 5432 rule whose source is the EC2 security group.

If the rule is there, look at the NACL. NACLs are stateless, so besides 5432 they must allow the ephemeral return ports. Still stuck, let VPC Reachability Analyzer find the block.

## 4. Login and configuration errors once the network works

If `nc` connects but the app still fails, check:

- Username and password: was the secret just rotated?
- RDS requires SSL and the app hasn't turned it on.
- `too many connections`: the pools of all instances add up to more than `max_connections`.
- The database name in the URL is wrong.

## Follow-up questions

- **Works from a laptop but not from the app?** The two sources have different security groups and subnets, so test from the EC2 instance itself.
- **It worked yesterday and times out today?** Usually someone changed a security group or route; check CloudTrail.
- **Trap:** Opening the DB security group to `0.0.0.0/0` for a quick test and forgetting to close it. If RDS has a public IP, anyone can now guess passwords.
