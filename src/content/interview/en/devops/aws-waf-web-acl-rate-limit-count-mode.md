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

WAF reads the HTTP content (layer 7): URL, headers, body. A security group looks only at IP, port and protocol.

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

## 1. WAF blocks SQL injection at layer 7

The security group sees `?id=1' OR '1'='1` on port 443 and lets it through. WAF on the ALB reads the URL too, and its SQL injection rule answers with a 403.

## 2. Rule priority and rate-based rules

Rules in a web ACL run by priority, lowest number first. The first Allow or Block wins; if no rule decides, the default action applies.

Start with managed rule groups, which AWS maintains. Then add a rate-based rule for `/login`: an IP over the limit within a 1, 2, 5 or 10 minute window is blocked until its rate drops.

## 3. Running new rules in Count mode before Block

A managed rule may block a harmless post that contains HTML. Roll out new rules in this order:

1. Add the rule in Count mode, which counts matches and blocks nothing.
2. Turn on logging and read the matches at peak hours.
3. If a rule matches valid traffic, keep it in Count or add a narrow exception.
4. Switch to Block and watch the number of 403s.

## 4. WAF on CloudFront and blocking direct calls to the ALB

Attach WAF to CloudFront to block early; that web ACL must be created in `us-east-1`. If the ALB still accepts requests straight from the internet, attackers call its own hostname and avoid WAF.

## Follow-up questions

- **Does WAF stop DDoS?** Rate rules help at layer 7. AWS Shield Standard covers layers 3 and 4 for free.
- **A customer reports an odd 403?** Find the request in the WAF log and see which rule blocked it.
- **Trap:** Leaving string-built SQL in place because WAF is on. An unusual payload can get through, so the code still needs parameterised queries.
