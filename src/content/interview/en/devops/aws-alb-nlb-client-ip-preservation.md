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

An ALB opens a new connection to the app, so the real IP is in `X-Forwarded-For`. An NLB can preserve the client IP, or pass it along with Proxy Protocol v2.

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

## 1. Reading the client IP from `X-Forwarded-For` behind an ALB

The `10.0.1.5` in the log is the ALB's address. The ALB accepts the client's connection, reads the HTTP and opens another connection to the app, so `getRemoteAddr()` only ever sees the ALB. Spring Boot needs one line to take the client IP from the header:

```properties
# Tomcat RemoteIpValve, trusts internal IP ranges
server.forward-headers-strategy=native
```

## 2. Guarding against a spoofed `X-Forwarded-For`

A client sends a fake header with `9.9.9.9` and the ALB appends the real address, giving `9.9.9.9, 1.2.3.4`. Code that takes the first entry gets the fake IP. Read from the right and skip your own proxies; the first IP left is the client. `RemoteIpValve` does exactly that.

## 3. NLB client IP preservation and Proxy Protocol v2

With instance targets, preservation is on by default. With IP targets over TCP/TLS it is off by default, and you can enable it when the target is in the same VPC or a peered VPC in the same region.

Traffic through PrivateLink or a Transit Gateway can't keep the IP, so use Proxy Protocol v2 there. It puts a binary header at the start of the connection, so the receiver must expect it too (Nginx: `listen 443 proxy_protocol;`), or every request fails.

Don't pick an NLB just to see the IP. HTTP that needs path routing, WAF or OIDC belongs behind an ALB; an NLB is for TCP/UDP, static IPs and TLS that goes straight to the app.

## Follow-up questions

- **Full ALB vs NLB vs API Gateway comparison?** See [ALB, NLB or API Gateway](https://steelreed.com/en/interview/devops/aws-alb-vs-nlb-vs-api-gateway/).
- **Health checks pass after enabling preservation, but clients time out?** The target's security group allows only the VPC range, not client IPs.
- **Trap:** With client IP preservation, an instance that calls itself through the NLB hangs, because the reply never goes back through the NLB.
