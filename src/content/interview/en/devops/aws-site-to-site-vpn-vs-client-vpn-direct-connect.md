---
title: "Connecting an office to a VPC: Site-to-Site VPN, Client VPN or Direct Connect? The VPN is Up but ping fails, what do you check?"
level: mid
order: 1470
subtopic: aws-deep
access: pro
tags: [aws, vpn, network, hybrid]
related: [aws-subnet-cidr-sizing, ssm-session-manager-vs-ssh-bastion, aws-vpc-subnet-security-group]
quiz:
  question: "A Site-to-Site VPN tunnel shows UP, but office machines can't reach a private EC2 instance. What do you suspect first?"
  options:
    - "The instance has no public IP"
    - "You must also buy Direct Connect"
    - "The subnet route table has no route back to the office range, or the security group doesn't allow it"
    - "The tunnel only works in one direction"
  answer: 2
  why: "UP only says the tunnel is connected. Packets still need routes on both sides and a security group that allows the office range. VPN traffic uses private IPs, so no public IP is needed."
  wrong:
    - "Over the VPN both sides talk on private IPs, so the instance needs no public IP."
    - "Direct Connect is a private line used instead of VPN over the internet, not something a VPN needs in order to work."
    - "The tunnel carries traffic both ways. Replies fail to return because a route is missing or a security group blocks them."
---

## Short answer

**Site-to-Site VPN** joins a whole office network to a VPC. **Client VPN** joins single laptops. **Direct Connect** is a private line that avoids the internet.

| | Connects | Path | Encryption |
|---|---|---|---|
| Site-to-Site | network to network | internet | IPsec |
| Client VPN | laptop to VPC | internet | TLS |
| Direct Connect | network to AWS | private line | none by default |

**3 points to say:**

1. Two tunnels, configure both.
2. Routes are needed on both sides.
3. IP ranges must not overlap.

## 1. What makes up a Site-to-Site VPN?

Like a tunnel between two buildings: a door at each end, and signs on both sides.

- **Customer gateway**: describes the device on the office side.
- **Virtual private gateway** (one VPC) or **Transit Gateway** (many VPCs).
- Each connection has **2 tunnels** for redundancy; a standard tunnel carries up to 1.25 Gbps.
- Static routes or **BGP** (both sides announce their routes).

## 2. The tunnel is Up but nothing gets through?

Check in order:

1. Subnet route table: does the office range point to the VPN gateway?
2. Office side: is there a route to the VPC CIDR?
3. Security group and NACL: is the office range allowed? Ping needs ICMP.
4. Do the two sides overlap?

## 3. When do you pick Direct Connect?

When you need high bandwidth and steady latency, and can wait for the line to be set up. For encryption, run a VPN over it or use MACsec.

## Follow-up questions

- **Only need to reach one EC2 instance?** Use [Session Manager](https://steelreed.com/en/interview/devops/ssm-session-manager-vs-ssh-bastion/), no VPN needed.
- **The tunnel is Down?** Check the pre-shared key, IKE settings, and that the firewall allows UDP 500 and ESP (UDP 4500 behind NAT).
- **Trap:** configuring only one tunnel. When AWS maintains it, the connection drops.
