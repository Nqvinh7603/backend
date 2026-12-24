---
status: hidden
title: "ALB, NLB or API Gateway: which one goes in front of a service on AWS? How do timeouts, static IPs and cost differ?"
level: mid
access: pro
order: 1420
subtopic: aws-deep
tags: [aws, alb, nlb, api-gateway, networking]
posts: []
related: [aws-ec2-auto-scaling-alb-spring-boot, api-gateway-vs-load-balancer, cloudfront-alb-s3-oac-caching-invalidation]
quiz:
  question: "A partner needs to allowlist a fixed IP address for your API. What do you put in front?"
  options:
    - "An NLB with an Elastic IP per AZ"
    - "An ALB, since it has a fixed IP per AZ"
    - "API Gateway, since its endpoint has a static IP"
    - "CloudFront with a dedicated IP"
  answer: 0
  why: "An NLB has one static IP per AZ and can take Elastic IPs. ALB and API Gateway IPs change over time; reach them only by DNS. If you also need HTTP routing, put the NLB in front of an ALB."
  wrong:
    - "ALB IPs are managed by AWS and change over time; reach an ALB only by its DNS name."
    - "An API Gateway endpoint is a DNS name, and the IPs behind it change over time."
    - "By default CloudFront answers from a large, changing pool of edge IPs, not one IP of your own."
---

## Short answer

An **ALB** balances HTTP at layer 7 (reads path and host). An **NLB** forwards TCP/UDP at layer 4, very fast, with **static IPs**. **API Gateway** manages APIs: auth, request limits, billing **per request**. A Spring Boot service running all day usually sits behind an ALB.

| | ALB | NLB | API Gateway |
|---|---|---|---|
| Layer | 7, HTTP | 4, TCP/UDP | API, HTTP |
| Static IP | no | yes, Elastic IP | no |
| Timeout | idle 60 s, tunable | idle 350 s, tunable for TCP | 29–30 s |
| Cost | hourly + load | hourly + load | per request |

**3 points to say:**

1. Everyday HTTP: ALB.
2. Static IP, TCP/UDP, TLS passthrough: NLB.
3. Lambda, API keys, low traffic: API Gateway.

## 1. Which question decides?

Like choosing a building entrance: a receptionist who reads papers (ALB), a turnstile that only counts people (NLB), a ticket desk that charges per visit (API Gateway).

- Route `/api/*` and `/admin/*`, attach WAF, OIDC login at the edge: ALB.
- IP allowlists, keeping the client IP, unusual TCP (MQTT, DB proxy): NLB.
- APIs for Lambda, per-customer usage plans, no servers to babysit: API Gateway.

## 2. Common traps

- **Timeout**: API Gateway cuts integrations at 29 s (a Regional REST API can request more). Longer work becomes an async job.
- **Cost**: for steady, heavy traffic, per-request billing costs far more than an ALB.
- **IPs**: ALB IPs change; customers who hardcode them break.

## 3. Can you chain them?

Yes: CloudFront → ALB, or NLB → ALB when you need both a static IP and HTTP routing. API Gateway reaches a private ALB through a **VPC link**.

## Follow-up questions

- **Which supports WebSocket?** ALB and API Gateway (WebSocket API) both do; long-lived connections usually fit ALB better.
- **How do health checks differ?** ALB checks an HTTP path; an NLB checks TCP by default (port open) and can also use HTTP or HTTPS.
- **Trap:** routing large file uploads through API Gateway and hitting the 10 MB payload limit.
