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

Site-to-Site VPN joins a whole office network to a VPC, and Client VPN joins single laptops. Direct Connect is a private line that avoids the internet.

| | Connects | Path | Encryption |
|---|---|---|---|
| Site-to-Site | network to network | internet | IPsec |
| Client VPN | laptop to VPC | internet | TLS |
| Direct Connect | network to AWS | private line | none by default |

**3 points to say:**

1. Two tunnels, configure both.
2. Routes are needed on both sides.
3. IP ranges must not overlap.

## 1. How a packet travels through a Site-to-Site VPN

A packet for EC2 at `10.0.16.5` leaves the office machine `192.168.1.20` and reaches the company router, which AWS knows as the customer gateway. The router encrypts it and sends it through a tunnel. At the far end sits a virtual private gateway if you have one VPC, or a Transit Gateway if you have many.

Each VPN connection has two tunnels for redundancy, and a standard tunnel carries up to 1.25 Gbps. Routes are either static or announced by both sides over BGP.

## 2. Tunnel is Up but ping fails: what to check

Up only says the two ends finished their handshake. Check the rest in order:

1. Does the subnet's route table send `192.168.1.0/24` back to the VPN gateway?
2. Does the office router have a route to the VPC CIDR?
3. Do the security group and NACL allow the office range? Ping needs ICMP.
4. Do the two sides overlap?

The instance needs no public IP, since both sides talk on private addresses.

## 3. When to use Direct Connect

Start with a VPN because it is quick to set up. Move to Direct Connect when you need high bandwidth and steady latency and can wait for the line to be installed. It is not encrypted by default; if you need that, run a VPN over it or use MACsec.

## Follow-up questions

- **Only need to reach one EC2 instance?** Use [Session Manager](https://steelreed.com/en/interview/devops/ssm-session-manager-vs-ssh-bastion/), no VPN needed.
- **The tunnel is Down?** Check the pre-shared key, IKE settings, and that the firewall allows UDP 500 and ESP (UDP 4500 behind NAT).
- **Trap:** Setting up one tunnel, seeing it work and leaving it there. The day AWS does maintenance on that tunnel, the whole office is cut off.
