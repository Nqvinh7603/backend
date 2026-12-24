---
title: "What does AWS WAF block that a security group can't? How do you roll out a new rule without blocking real customers?"
level: mid
order: 1460
subtopic: aws-deep
access: pro
tags: [aws, waf, security, alb, cloudfront]
related: [aws-vpc-subnet-security-group, aws-alb-vs-nlb-vs-api-gateway, cloudfront-alb-s3-oac-caching-invalidation]
quiz:
  question: "You're adding a managed rule group to the web ACL of a production ALB. What is the safest step?"
  options:
    - "Turn on Block at once, since AWS-written rules never block by mistake"
    - "Set the default action to Block and open up gradually"
    - "Replace every security group with WAF"
    - "Run it in Count mode, read logs and metrics, then switch to Block"
  answer: 3
  why: "Ready-made rules can still match valid requests, such as a form that contains HTML. Count only counts, so you see which requests would be blocked before you turn blocking on."
  wrong:
    - "Managed rules can still match valid requests, such as a form containing HTML. Blocking at once blocks real customers too."
    - "A default action of Block rejects every request that matches no Allow rule, which is nearly the whole site at once."
    - "WAF only filters HTTP at the ALB. Security groups are still needed to filter all other traffic by IP and port."
---

## Short answer

**WAF** reads the HTTP content (layer 7): URL, headers, body. A **security group** looks only at IP, port and protocol.

| | Security group | AWS WAF |
|---|---|---|
| Looks at | IP, port | HTTP request |
| Blocks SQL injection | no | yes |
| Limits request rate | no | yes, rate-based rules |
| Attached to | EC2, ALB, RDS... | CloudFront, ALB, API Gateway REST... |

**3 points to say:**

1. Layer 7; it doesn't replace security groups.
2. Managed rules first, your own after.
3. Count first, then Block.

## 1. How does a web ACL work?

Like a guard with a checklist: read from the top, stop at the first Allow or Block.

- Rules run by **priority**, lowest number first. If none decides, the **default action** applies.
- **Managed rule groups**: rules AWS maintains for common web flaws and SQL injection.
- **Rate-based rules**: an IP over the limit within a 1, 2, 5 or 10 minute window is blocked until its rate drops.

## 2. How do you roll out a new rule safely?

1. Add it in **Count** mode.
2. Turn on logging and read the matches at peak hours.
3. If a rule matches valid traffic, keep it in Count or add a narrow exception.
4. Switch to Block and watch the number of 403s.

## 3. Where do you put it?

With CloudFront, attach it there to block early; that web ACL must be created in `us-east-1`. Also close the direct path to the ALB, or attackers simply go around WAF.

## Follow-up questions

- **Does WAF stop DDoS?** Rate rules help at layer 7. Layers 3 and 4 are for AWS Shield; Standard is included at no cost.
- **A customer reports an odd 403?** Find the request in the WAF log and see which rule blocked it.
- **Trap:** treating WAF as a patch. The code still needs parameterised queries.
