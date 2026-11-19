---
title: "AWS VPC: public and private subnets, route tables, NAT gateways and security groups"
description: "AWS networking for backend developers: VPC and CIDR, public and private subnets, route tables, the internet gateway, NAT gateways, security groups (stateful) versus network ACLs (stateless), a 3-tier layout across 2 AZs, bastion or Session Manager, and VPC endpoints."
date: 2026-11-20
area: devops-tooling
level: mid
kind: concept
series: backend-advanced
tags: [aws, vpc, networking, security-group, subnet]
---

"The app can't reach the database on AWS" is usually a network problem: wrong subnet, missing route, or a security group that isn't open. After this post you can draw the 3-tier network layout and explain each piece. The IP, TCP and DNS basics are in [computer networking for backend](/en/posts/mang-may-tinh-cho-backend-tcp-dns-tls).

:::summary
- A **VPC** is your private network in one region with a CIDR range (`10.0.0.0/16`); a **subnet** is a slice of that range living in exactly one AZ.
- A subnet is **public** when its route table has a `0.0.0.0/0` route to an **internet gateway**; otherwise it is private.
- Machines in a private subnet reach the Internet through a **NAT gateway** (outbound only).
- A **security group** attaches to each machine, is stateful, and only has allow rules; a **network ACL** attaches to a subnet, is stateless, and can deny.
- Standard layout: load balancer in public subnets, app and database in private subnets, across at least 2 AZs.
- Trap #1: opening port 22 or a database port to `0.0.0.0/0`.

**Picture it:** a VPC is a gated apartment complex, subnets are the buildings, the internet gateway is the main gate; a security group is the lock on each flat, a network ACL is the guard in each lobby.
:::

**At a glance:**

```mermaid
flowchart TD
  U["Users"] --> IGW["Internet gateway"]
  subgraph VPC["VPC 10.0.0.0/16"]
    subgraph PUB["Public subnets (AZ a, AZ b)"]
      ALB["Load balancer"]
      NAT["NAT gateway"]
    end
    subgraph APP["Private app subnets (AZ a, AZ b)"]
      S["Spring Boot"]
    end
    subgraph DB["Private data subnets (AZ a, AZ b)"]
      R[("RDS")]
    end
  end
  IGW --> ALB
  ALB -->|"8080"| S
  S -->|"5432"| R
  S -.->|"external API calls"| NAT
  NAT -.-> IGW
```

::::sheet
### VPC, CIDR and subnets
A **VPC** is a private network in one region. The **CIDR** `10.0.0.0/16` fixes the first 16 bits, leaving 65,536 addresses. A **subnet** is a slice of that range in one AZ.

- AZ (Availability Zone): an independent group of data centers
- A `/24` has 256 addresses; AWS reserves 5
- One subnet per tier in each AZ
- VPCs you connect must not overlap in CIDR

### Public and private subnets
The difference is the **route table**: public has a `0.0.0.0/0` route to the **internet gateway**; private goes out through a **NAT gateway** and can't be called from outside.

```mermaid
flowchart TD
  I["Internet"] <--> G["Internet gateway"]
  G <--> P["Public subnet: ALB, NAT"]
  P --> A["Private subnet: app"]
  A --> D["Private subnet: database"]
  A -.->|"outbound"| P
```

### Security groups and network ACLs
A **security group** is a firewall per machine; a **network ACL** is a firewall per subnet. Day-to-day work mostly needs security groups only.

| | Security group | Network ACL |
| --- | --- | --- |
| Attached to | Each machine (ENI) | A whole subnet |
| State | Stateful: replies pass automatically | Stateless: open both directions |
| Rules | Allow only | Allow and deny, by rule number |

### Chaining security groups across tiers
Each tier accepts traffic only from the tier before it: the rule's source is that tier's **security group**, not an IP range.

```text
sg-alb : 443  from 0.0.0.0/0
sg-app : 8080 from sg-alb
sg-db  : 5432 from sg-app
```

### Reaching private machines and AWS services
Don't open SSH to the Internet. **Session Manager** opens a shell through IAM; a **VPC endpoint** reaches S3 or SQS without the NAT.

- Bastion: a jump host in a public subnet you must patch
- Session Manager: no inbound port, sessions are logged
- Gateway endpoint: S3 and DynamoDB
- Interface endpoint: most other services

### Remember
- Public or private is decided by the route table.
- A NAT gateway allows outbound only, never inbound.
- Security groups are stateful, network ACLs stateless.
- App and database always in private subnets, across 2 AZs.
### Interview points
- Public vs private subnet? → Whether it routes to an internet gateway.
- Security group vs network ACL? → Stateful per machine versus stateless per subnet.
- How does a private subnet download libraries? → Through a NAT gateway in a public subnet.
### Common mistakes
- Opening port 22 or 5432 to `0.0.0.0/0`.
- Putting RDS in a public subnet to reach it from a laptop.
- A single NAT gateway: its AZ fails, every AZ loses outbound access.
::::

## 1. VPC, CIDR and subnets

**Key idea:** a VPC (Virtual Private Cloud) is an isolated virtual network in one region, with an IP range you choose. Subnets split that range into parts, each living in exactly one AZ.

- **CIDR**: `10.0.0.0/16` fixes the first 16 bits: 65,536 addresses. A VPC takes a block from `/16` to `/28`.
- **AZ** (Availability Zone): a group of data centers in the region with independent power and networking. One AZ can fail while the others keep running, so every tier needs subnets in at least 2 AZs.
- **Subnet**: `10.0.1.0/24` has 256 addresses; AWS reserves 5, leaving 251.
- Pick a range that doesn't overlap other VPCs or the office network: overlapping networks can't be connected.

## 2. Public and private subnets: route table, internet gateway, NAT gateway

**Key idea:** "public" or "private" is a result of the route table: a `0.0.0.0/0` route to an internet gateway makes a subnet public, its absence makes it private.

A **route table** says where packets for each destination range go. Every subnet is associated with one route table, which always has a `local` route for traffic inside the VPC.

| Route table of | Destination | Target |
| --- | --- | --- |
| Public subnet | `10.0.0.0/16` | local |
| | `0.0.0.0/0` | internet gateway |
| Private subnet | `10.0.0.0/16` | local |
| | `0.0.0.0/0` | NAT gateway |

- **Internet gateway**: the two-way door between the VPC and the Internet. To accept connections from outside, a machine must be in a public subnet **and** have a public IP.
- **NAT gateway**: sits in a public subnet and lets private machines go out (download libraries, call a payment API); nothing outside can open a connection in. You pay per hour and per GB processed.

:::tradeoff[One NAT gateway or one per AZ]{level=senior}
- **One NAT gateway**: cheaper. The price: if its AZ fails, every private subnet loses outbound access, and traffic from other AZs pays cross-AZ data transfer.
- **One per AZ**: each AZ stands alone. The price: the hourly charge multiplies by the number of AZs.
- Production usually runs one per AZ; dev runs one.
:::

:::pitfall[An app in a private subnet hangs on outbound calls]{level=mid}
If a private subnet has no `0.0.0.0/0` route to a NAT gateway, outbound packets are dropped with no error: the app hangs until its timeout. Symptoms: an ECS task can't pull its image, or calls to S3 or a third-party API fail with `connect timed out`.
:::

## 3. Security groups and network ACLs

**Key idea:** a security group is a firewall per machine that remembers connection state and only has allow rules. A network ACL is a firewall per subnet with no state and with deny rules. Security groups do most of the work.

| | Security group | Network ACL |
| --- | --- | --- |
| Attached to | The network interface (ENI) of EC2, RDS, a load balancer | A subnet |
| State | **Stateful**: if the request is allowed in, the response goes out | **Stateless**: you must open the return path (ephemeral ports 1024–65535) |
| Rule types | Allow only, all rules combined | Allow and deny, lowest matching rule number wins |
| Default | Blocks inbound, allows outbound | The default ACL allows everything |

A rule's source can be **another security group**. "`sg-db` accepts port 5432 from `sg-app`" holds for every app machine, including new ones created by auto scaling, without knowing their IPs.

:::pitfall[Opening port 22 or a database port to 0.0.0.0/0]{level=junior}
`0.0.0.0/0` is the whole Internet: ports 22, 3306, 5432 or 6379 opened that way get password-guessing bots very quickly. A database needs no public IP: put it in a private subnet with the app's security group as the source. To get onto a machine, use Session Manager (section 5).
:::

A security group blocks by **dropping packets**, so the caller sees a *connection timeout*, not *connection refused*. In Spring Boot, [HikariCP](/en/posts/connection-pool-hikaricp) reports it can't get a connection after `connectionTimeout`; "refused" means you reached the machine but nothing listens on that port.

## 4. A 3-tier layout across 2 AZs

**Key idea:** the load balancer sits in public subnets, the app and the database in two separate tiers of private subnets; every tier has subnets in 2 AZs. Only the load balancer faces the Internet.

| Tier | Subnets (AZ a / AZ b) | Security group accepts from |
| --- | --- | --- |
| Load balancer | public `10.0.0.0/24`, `10.0.1.0/24` | `0.0.0.0/0` on port 443 |
| Spring Boot | private `10.0.10.0/24`, `10.0.11.0/24` | `sg-alb` on port 8080 |
| RDS | private `10.0.20.0/24`, `10.0.21.0/24` | `sg-app` on port 5432 |

The app connects to the database by the RDS DNS name, which resolves to a private IP inside the VPC:

```yaml
spring:
  datasource:
    url: jdbc:postgresql://orders.abc123.ap-southeast-1.rds.amazonaws.com:5432/orders
```

The load balancer and auto scaling are in [EC2, load balancers and auto scaling](/en/posts/aws-ec2-load-balancer-auto-scaling); database Multi-AZ is in [RDS, Aurora and DynamoDB](/en/posts/aws-rds-aurora-va-dynamodb).

## 5. Reaching private machines and AWS services: bastion, Session Manager, VPC endpoints

**Key idea:** don't open SSH to the Internet. Session Manager opens a shell through IAM with no inbound port; a VPC endpoint lets the app call AWS services without crossing the Internet.

- **Bastion host**: a small EC2 in a public subnet that accepts SSH only from the office IP, from which you hop to private machines. You patch it and manage SSH keys yourself.
- **Session Manager**: an agent on the machine opens an **outbound** connection to AWS. No port 22, no SSH keys; [IAM](/en/posts/aws-iam-user-role-policy) decides who gets in, and every session is logged. The machine needs a role with SSM permissions and a path out to the SSM service.

A **VPC endpoint** is a private path from the VPC to an AWS service that skips the NAT. A *gateway endpoint* (S3 and DynamoDB only) is a route table entry with no separate charge. An *interface endpoint* (SQS, ECR, Secrets Manager...) is a network interface with a private IP in your subnet, billed per hour and per GB.

## Exercise

**Task.** Design the network for the `orders` service (Spring Boot on EC2, PostgreSQL on RDS, calls an external payment API and reads/writes S3) in VPC `10.20.0.0/16`, surviving the loss of one AZ. List the subnets, route tables and security group rules.

::::deep[Solution: subnets, route tables and security groups]
**Subnets** (6, across 2 AZs):

| Subnet | CIDR | AZ | Holds |
| --- | --- | --- | --- |
| public-a / public-b | `10.20.0.0/24`, `10.20.1.0/24` | a, b | ALB, NAT gateway |
| app-a / app-b | `10.20.10.0/24`, `10.20.11.0/24` | a, b | EC2 running Spring Boot |
| data-a / data-b | `10.20.20.0/24`, `10.20.21.0/24` | a, b | RDS (primary and standby) |

**Route tables:**

- `rt-public` (both public subnets): `10.20.0.0/16` → local, `0.0.0.0/0` → internet gateway.
- `rt-app-a`, `rt-app-b`: local, `0.0.0.0/0` → the NAT gateway of the same AZ, plus a gateway endpoint for S3.
- `rt-data`: local only. The database doesn't need the Internet.

**Security groups:**

| Group | Inbound | Source |
| --- | --- | --- |
| `sg-alb` | 443 | `0.0.0.0/0` |
| `sg-app` | 8080 | `sg-alb` |
| `sg-db` | 5432 | `sg-app` |

Outbound on `sg-app` can be tightened to 5432 towards `sg-db` and 443 to the outside. There is no SSH rule: use Session Manager.

What to explain in an interview:

- Two subnets per tier in two AZs, so losing one AZ leaves the other half; each AZ has its own NAT, so outbound access doesn't depend on the other AZ.
- S3 traffic uses the gateway endpoint, not the NAT, so it avoids NAT data processing charges.
- Security group sources are other groups, so auto scaling adds machines without rule changes.
- `/24` gives 251 addresses per subnet and leaves plenty of room in the `/16` for more tiers.

This design was not built on a real AWS account.
::::

## Remember

- Explain VPC, CIDR, subnet, and why every tier needs subnets in 2 AZs.
- Say what makes a subnet public, and how a NAT gateway differs from an internet gateway.
- Compare security groups with network ACLs.
- Draw the 3-tier layout and the security group chain ALB → app → database.
- Know why a blocking security group shows up as a timeout, not a refusal.

## Interview questions

### Junior

:::interview[What is the difference between a public and a private subnet?]{level=junior}
**A public subnet has a `0.0.0.0/0` route to an internet gateway; a private subnet doesn't, so nothing outside can reach it directly.**

The difference is in the route table, not a flag on the subnet. A machine in a public subnet also needs a public IP to accept Internet connections. Load balancers and NAT gateways go in public subnets; apps and databases in private ones.
:::

:::interview[What is the difference between a security group and a network ACL?]{level=junior}
**A security group attaches to each machine, is stateful and only has allow rules; a network ACL attaches to a subnet, is stateless, has allow and deny rules, and is evaluated by rule number.**

Stateful means that once a request is allowed in, its response is allowed out. With a network ACL you must open the return path on the ephemeral ports. In practice security groups do the main job; network ACLs explicitly block an IP range at subnet level.
:::

### Mid

:::interview[How does a machine in a private subnet reach the Internet?]{level=mid}
**Through a NAT gateway in a public subnet: the private subnet's route table sends `0.0.0.0/0` to the NAT gateway.**

The NAT gateway rewrites the source IP to its own public IP and goes out through the internet gateway. Outbound only: nothing outside can open a connection in. For AWS services such as S3 you can use a VPC endpoint and skip the NAT.
:::

:::interview[Why spread subnets across multiple AZs?]{level=mid}
**Because a subnet lives in exactly one AZ; to survive an AZ failure, every tier needs subnets and machines in at least two.**

The load balancer sends traffic to the remaining AZ, auto scaling launches replacements there, and RDS Multi-AZ fails over to its standby. Per-AZ components such as NAT gateways need duplicating too.
:::

:::interview[Spring Boot on EC2 can't connect to RDS and gets a connection timeout. What do you check?]{level=mid}
**A timeout means packets are dropped on the way, so check the network first: security groups, then routes and network ACLs.**

- Does the RDS security group allow port 5432 from the app's security group?
- Are the app and RDS in the same VPC? If not, you need peering and routes.
- Does a network ACL on either subnet block the return path?
- Does the RDS DNS name resolve to a private or a public IP?
- If the error is *refused* or a bad password, the network works and the problem is the port or the credentials.
:::

### Senior

:::interview[How would you design the network for a 3-tier web system on AWS?]{level=senior}
**One VPC, three tiers of subnets across at least 2 AZs: public for the load balancer and NAT, private for the app, separate private for the database; security groups chained tier to tier.**

- Only the load balancer has a public IP; the app and database don't.
- `sg-db` accepts only `sg-app`, `sg-app` accepts only `sg-alb`.
- One NAT gateway per AZ in production; a gateway endpoint for S3.
- Session Manager for shell access, no open SSH.
- A CIDR that doesn't overlap other networks, so you can connect them later.
:::

:::interview[The NAT gateway bill has jumped. What are the usual causes and fixes?]{level=senior}
**A NAT gateway bills per GB processed, so the culprit is usually heavy traffic to AWS services taking the long way through the NAT.**

- S3 reads and writes, ECR image pulls, log shipping: move them to VPC endpoints (the S3 gateway endpoint has no separate charge).
- Traffic from one AZ through a NAT in another: extra cross-AZ charges; place a NAT per AZ.
- Find the source with VPC Flow Logs before changing anything; don't guess.
:::

## Useful phrases for interviews

- "Each tier has a subnet in two Availability Zones."
- "A subnet is public because its route table points to an internet gateway."
- "Private instances reach the Internet through a NAT gateway, outbound only."
- "Security groups are stateful, so return traffic is allowed automatically."
- "The database's inbound rule only allows the app's security group."
- "We replaced the bastion host with Session Manager, so port 22 is closed."
- "With a network ACL you must open the ephemeral ports for replies."
- "S3 traffic goes through a gateway endpoint instead of the NAT."

---

Self-compiled notes from official documentation and hands-on practice.
