---
title: "How do you split CIDR ranges for a VPC and its subnets? How many IPs can you use in a /24 on AWS?"
level: junior
order: 1230
subtopic: aws
access: pro
tags: [aws, vpc, network, cidr]
related: [aws-vpc-subnet-security-group, aws-multi-az-high-availability, aws-site-to-site-vpn-vs-client-vpn-direct-connect]
quiz:
  question: "In a `10.0.1.0/26` subnet on AWS, how many IPs at most can go to EC2, ALB and RDS?"
  options:
    - "64"
    - "59"
    - "62"
    - "26"
  answer: 1
  why: "/26 leaves 32 − 26 = 6 bits, so 2^6 = 64 addresses. AWS keeps 5 per subnet (the first 4 and the last), leaving 59. 62 is the usual network answer, minus only the network and broadcast addresses."
  wrong:
    - "64 is the total number of addresses in a /26, before removing the 5 that AWS reserves in every subnet."
    - "Subtracting 2 (network and broadcast) is the rule for ordinary networks. AWS reserves 5 addresses per subnet."
    - "26 is the number of fixed prefix bits, not an IP count. The address count is 2^(32 − 26) = 64 before subtracting."
---

## Short answer

The number after `/` is how many bits are fixed. Addresses = 2^(32 − that number), then subtract the 5 AWS keeps in every subnet.

| CIDR | Total IPs | Usable on AWS |
|---|---|---|
| /28 (smallest) | 16 | 11 |
| /26 | 64 | 59 |
| /24 | 256 | 251 |
| /20 | 4,096 | 4,091 |
| /16 (largest) | 65,536 | 65,531 |

**3 points to say:**

1. 2^(32 − prefix), minus 5.
2. Each AZ gets its own subnets.
3. Never overlap other VPCs or the office network.

## 1. Why a /24 subnet has only 251 IPs

You create `10.0.0.0/24`, start nothing in it, and the console already says 251 addresses are available. Eight free bits give 256, minus the five AWS keeps: `.0` is the network address, `.1` the VPC router, `.2` is for DNS, `.3` is held for the future and `.255` is broadcast. AWS doesn't support broadcast but reserves the address anyway.

## 2. Splitting a /16 VPC into subnets for two AZs

The app needs the most IPs, so it gets a `/20`. A `/24` is plenty for the ALB and RDS:

```text
VPC             10.0.0.0/16
public  AZ a    10.0.0.0/24     ALB, NAT gateway
public  AZ b    10.0.1.0/24
private AZ a    10.0.16.0/20    app: needs many IPs
private AZ b    10.0.32.0/20
DB      AZ a    10.0.48.0/24    RDS
DB      AZ b    10.0.49.0/24
```

A `/20` steps by 16 in the third number: 0, 16, 32, 48. Everything from `10.0.50.0` up is still free, kept for a third AZ. If you aren't sure where a range ends, ask Python:

```bash
python3 -c "import ipaddress as i; print(i.ip_network('10.0.16.0/20')[-1])"   # 10.0.31.255
```

## 3. Overlapping CIDRs with the office or another VPC

If the office also uses `10.0.0.0/16`, the VPN can't tell which side a packet for `10.0.1.5` belongs to. With two VPCs whose CIDRs overlap, AWS won't create the peering at all.

It is hard to fix because a subnet's CIDR can't change after creation: you build new subnets and move the machines. Running out of room in a VPC is easier. Add a secondary CIDR and create subnets there.

## Follow-up questions

- **What uses IPs besides EC2?** ALB, RDS, NAT gateways, interface endpoints, and one per Fargate task.
- **What happens when a subnet runs out?** New instances or tasks fail with an address error; Auto Scaling can't add machines.
- **Trap:** 254 for a `/24` is the ordinary network answer, which subtracts 2. AWS subtracts 5, leaving 251.
