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

A VPC is your private network on AWS, split into subnets. A subnet with a route to an internet gateway is public; without one it is private.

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

## 1. The route table makes a subnet public or private

AWS doesn't ask whether you want a public or private subnet when you create one. The route table decides: with a `0.0.0.0/0` line pointing at an internet gateway the subnet is public, and if you remove that line it becomes private.

A machine in a public subnet also needs a public IP to talk to the internet. A machine in a private one can't be reached from outside, so the app and RDS go there. Each subnet belongs to exactly one AZ, so create subnets in at least two.

## 2. Private subnets reach the internet through a NAT gateway

The app still has to call outside APIs. Point the private subnet's `0.0.0.0/0` at a NAT gateway in a public subnet: the app can open connections out, while nobody outside can open one in. NAT is billed per hour and per GB.

## 3. Stateful security groups, stateless NACLs

A NACL is stateless. After letting the request in on port 443, you also have to open the way out for the reply. A security group is stateful, so whatever it lets in may answer.

A security group attaches to a network interface and has only allow rules. A NACL covers the whole subnet, has deny rules too, and is evaluated by rule number. Use security groups day to day and leave the NACL at its default until you need to block a whole IP range.

## Follow-up questions

- **How do you let only the app reach the DB?** Inbound 5432 with the app's security group as source, not an IP range.
- **Do security group rules have an order?** No, one matching rule is enough.
- **Trap:** Opening port 22 or a DB port to `0.0.0.0/0` "just for a while" is long enough for internet scanners to find it.
