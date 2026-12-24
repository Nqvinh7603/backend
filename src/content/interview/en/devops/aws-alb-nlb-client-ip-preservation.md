---
title: "Behind an ALB your app logs only internal IPs, behind an NLB it sees client IPs. Why, and how do you get the real IP?"
level: mid
access: pro
order: 1430
subtopic: aws-deep
tags: [aws, alb, nlb, x-forwarded-for, proxy-protocol, networking]
posts: [resize-ec2-khong-downtime]
related: [aws-alb-vs-nlb-vs-api-gateway, reverse-proxy-vs-forward-proxy, l4-vs-l7-load-balancer]
quiz:
  question: "A Spring Boot app behind an ALB always gets `10.0.x.x` from `request.getRemoteAddr()`. What is the right fix?"
  options:
    - "Switch to an NLB because an ALB can't know the client IP"
    - "Set `server.forward-headers-strategy=native` to read the `X-Forwarded-For` header the ALB adds"
    - "Enable Proxy Protocol v2 on the ALB's target group"
    - "Open the app's security group to 0.0.0.0/0"
  answer: 1
  why: "The ALB ends the client connection and opens a new one to the app, so the source IP is the ALB's. The client IP is in `X-Forwarded-For`; Spring Boot reads it once forward headers are enabled. Proxy Protocol is an NLB feature."
  wrong:
    - "An ALB knows the client IP and writes it to `X-Forwarded-For`. The app only has to read that header, no new load balancer needed."
    - "Proxy Protocol v2 is a target group attribute of an NLB. An ALB does not have it and uses `X-Forwarded-For`."
    - "A security group only decides who may connect. The connection to the app still comes from the ALB, so the IP stays `10.0.x.x`."
---

## Short answer

An **ALB** opens a new connection to the app, so the real IP is in **`X-Forwarded-For`**. An **NLB** forwards packets and **preserves the client IP** (instance targets) or sends it via **Proxy Protocol v2**.

```mermaid
flowchart LR
  C["Client 1.2.3.4"] --> A["ALB"]
  A -->|"source 10.0.1.5<br/>X-Forwarded-For: 1.2.3.4"| S1["App"]
  C --> N["NLB"]
  N -->|"source 1.2.3.4"| S2["App"]
```

**3 points to say:**

1. ALB: read `X-Forwarded-For`, trust only your proxies.
2. NLB: preserve the IP or Proxy Protocol.
3. Preserved IPs mean security groups allow client IPs.

## 1. Getting the IP behind an ALB

Like a letter forwarded by a post office: the new envelope shows the post office, the real sender is written inside.

```properties
# Tomcat RemoteIpValve, trusts internal IP ranges
server.forward-headers-strategy=native
```

Then `getRemoteAddr()` returns the client IP. Read the header **from the right**, skipping your own proxies; the first entry can be forged by the client.

## 2. NLB: preserve the IP or Proxy Protocol?

| Option | When |
|---|---|
| Client IP preservation | instance targets: on by default. IP targets with TCP/TLS: off by default, can be enabled when the target is in the same VPC (or a peered VPC in the same region) |
| Proxy Protocol v2 | the IP can't be preserved: traffic through PrivateLink or a Transit Gateway, or preservation is off |

Proxy Protocol adds a binary header at the start of each connection: the receiver (Nginx `listen 443 proxy_protocol;`) must expect it, or every request fails.

## 3. ALB or NLB?

- **ALB**: HTTP, routing by path/host, WAF, OIDC authentication.
- **NLB**: TCP/UDP, static IPs, gRPC or TLS straight to the app, PrivateLink.
- Need both: an NLB in front (static IPs) pointing at an ALB.

## Follow-up questions

- **Full ALB vs NLB vs API Gateway comparison?** See [ALB, NLB or API Gateway](https://steelreed.com/en/interview/devops/aws-alb-vs-nlb-vs-api-gateway/).
- **Health checks pass after enabling preservation, but clients time out?** The target's security group allows only the VPC range, not client IPs.
- **Trap:** with client IP preservation, an instance calling itself through the NLB hangs (the reply never goes back through the NLB).
