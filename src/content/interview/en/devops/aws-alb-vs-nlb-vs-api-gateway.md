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

An ALB balances HTTP by path and host. An NLB forwards TCP/UDP and has static IPs. API Gateway handles auth and request limits, and bills per request.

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

## 1. API Gateway and ALB timeouts

Take a report that runs for 40 seconds. Behind API Gateway the client gets a 504 at second 29 while the service is still working (a Regional REST API can request a higher limit). Behind an ALB it gets through, because the default idle timeout is 60 seconds. For anything longer, return a job id right away and do the work asynchronously.

## 2. Static IPs with an NLB and Elastic IPs

When a partner must allowlist your IPs, use an NLB with an Elastic IP in each AZ and give the partner that list. ALB and API Gateway addresses change over time, so anyone who hardcodes them will lose the connection one day.

If you still need to route `/api/*` and `/admin/*`, put the NLB in front and point it at an ALB. WAF and OIDC login also attach to the ALB.

## 3. Comparing ALB and API Gateway costs

For a Spring Boot service running all day under heavy, steady traffic, an ALB is far cheaper. API Gateway pays off with few requests, with Lambda behind it, or when you need usage plans per customer. It can also reach a private ALB through a VPC link.

## Follow-up questions

- **Which supports WebSocket?** ALB and API Gateway both do; long-lived connections usually fit ALB better, since API Gateway cuts each one after 2 hours.
- **How do health checks differ?** ALB checks an HTTP path; an NLB checks TCP by default and can also use HTTP or HTTPS.
- **Trap:** Sending large uploads through API Gateway hits the 10 MB payload limit. Let clients upload straight to S3 with a presigned URL.
