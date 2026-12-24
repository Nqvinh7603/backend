---
title: "What is a VPC? How do public and private subnets differ, and how is a security group different from a NACL?"
level: junior
access: free
order: 1220
subtopic: aws
tags: [aws, vpc, network]
related: [docker-network-drivers-dns]
quiz:
  question: "An EC2 instance in a private subnet must call APIs on the internet, but nobody from outside may reach it. What do you do?"
  options:
    - "Give the instance a public IP and open its security group to everyone"
    - "Move the instance to a public subnet for convenience"
    - "Route `0.0.0.0/0` of the private subnet through a NAT gateway in a public subnet"
    - "Add a deny rule to the subnet's NACL"
  answer: 2
  why: "A NAT gateway allows outbound connections only; nothing from outside can open a connection in. A public IP or public subnet exposes the instance, and a NACL deny does not give it internet access."
  wrong:
    - "Opening the security group to everyone invites the outside in, the opposite of the requirement."
    - "In a public subnet the instance is directly reachable from the internet, with only its security group in the way."
    - "A deny rule only blocks more. The instance still has no path out to the internet."
---

## Short answer

A VPC is your private network on AWS, split into subnets. A subnet with a route to an **internet gateway** is public; without one it is private.

```mermaid
flowchart TD
  N["Internet"] --> I["Internet gateway"]
  I --> A["ALB: public subnet"]
  A --> B["App: private subnet"]
  B --> D["RDS: private subnet"]
  B -.->|"outbound"| T["NAT gateway: public subnet"]
  T --> I
```

**3 points to say:**

1. The ALB is public; app and DB are private.
2. Private instances reach the internet through a NAT gateway.
3. A security group guards an instance, a NACL guards a subnet.

## 1. Public and private subnets

- Public: the route table sends `0.0.0.0/0` to the internet gateway, and instances have public IPs.
- Private: no such route, so nobody on the internet can reach them.
- Each subnet lives in exactly one AZ, so you need subnets in several AZs.

## 2. NAT gateway

Apps in a private subnet still need to call out (updates, third-party APIs). A NAT gateway in a public subnet allows outbound traffic and blocks inbound. It is billed per hour and per GB.

## 3. Security group vs NACL

| | Security group | NACL |
|---|---|---|
| Attached to | instance (network interface) | subnet |
| State | stateful: allowed in means allowed back | stateless: open both directions |
| Rules | allow only | allow and deny, evaluated by number |

## Follow-up questions

- **How do you let only the app reach the DB?** Inbound 5432 with the app's security group as source, not an IP range.
- **Do security group rules have an order?** No, one matching rule is enough.
- **Trap:** opening `0.0.0.0/0` on port 22 or a DB port. The whole internet scans it within minutes.
