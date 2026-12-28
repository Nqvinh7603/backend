---
title: "What's in the OWASP Top 10, and how do you apply it to a Spring Boot project?"
level: mid
access: pro
order: 240
subtopic: web-attacks
tags: [owasp, ssrf, spring-boot]
posts: [tan-cong-web-va-owasp-top-10]
related: [idor-object-level-authorization, sql-injection-prevention-java, xss-vs-csrf-and-csp, csrf-protection-when-to-disable]
quiz:
  question: "A Spring Boot app exposes `/actuator/env` and `/actuator/heapdump` to the internet. What is the right fix?"
  options:
    - "Leave it, Actuator masks every sensitive value by default"
    - "Change the base path to `/manage` so it is harder to guess"
    - "Block only `heapdump`, since `env` is just configuration"
    - "Expose only `health`, `info`; keep the rest behind auth or an internal port"
  answer: 3
  why: "A heap dump contains secrets and tokens from memory, and `env` leaks configuration: this is Security Misconfiguration. Changing the path is only obscurity; expose just `health` and `info`."
  wrong:
    - "A heap dump is a raw copy of memory with nothing masked: secrets and tokens can be read from it."
    - "Scanners try the common paths, and the endpoints stay open to whoever finds them. Hiding a path is not access control."
    - "`env` shows the whole configuration: internal hosts, property names, sometimes secrets. That is plenty for an attacker to go on."
---

## Short answer

The OWASP Top 10 ranks ten common categories of web security risk. The 2025 edition still puts Broken Access Control first. In Spring Boot, start with permission checks, parameterized queries, Actuator settings and dependency scanning.

```mermaid
flowchart TD
  C["Write code"] -->|"ownership, PreparedStatement"| P["PR review"]
  P -->|"SAST"| B["Build"]
  B -->|"SCA: Dependency-Check, SBOM"| D["Deploy to staging"]
  D -->|"DAST: ZAP"| R["Production"]
  R -->|"logs, alerts"| C
```

**3 points to say:**

1. Access control defaults to deny.
2. Expose only `health`, `info` on Actuator.
3. Always parameterize queries, never concatenate.

## 1. Four risk categories to check in a pull request

A PR that adds `GET /invoices/{id}` already touches at least two categories: who may see this invoice, and whether the query concatenates strings. The table lists what to do, using the 2025 codes:

| Risk | What to do in Spring Boot |
|---|---|
| A01 Broken Access Control | `@PreAuthorize`, owner checks in queries |
| A02 Security Misconfiguration | close sensitive Actuator endpoints, never return stack traces |
| A03 Software Supply Chain Failures | scan dependencies, pin versions |
| A05 Injection | `PreparedStatement`, JPA parameters |

## 2. `/actuator/heapdump` leaks tokens from memory

A heap dump is a copy of the JVM's memory, so tokens and passwords in use can be read from it. `/actuator/env` reveals configuration names, and values too if someone turned on `show-values`; since Boot 3 values are masked by default.

The usual cause is an `include: "*"` added while debugging. List the open endpoints explicitly:

```yaml
management.endpoints.web.exposure.include: health,info
```

Moving `/actuator` to another path isn't enough, because anyone who finds it can still call it.

## 3. Block SSRF when the server fetches a user's URL

A feature that imports an image from a link will call whatever address the user sends, including `http://169.254.169.254`, where cloud VMs serve temporary credentials. Allow only domains you have listed, block internal IPs after DNS resolution, and don't follow redirects automatically. The 2025 edition folds SSRF into A01.

## Follow-up questions

- **What's new in 2025?** Software Supply Chain Failures, expanded from the outdated components item, and Mishandling of Exceptional Conditions: if a permission check errors out, deny.
- **What about logging?** Never log tokens, passwords or personal data.
- **Trap:** Going through all ten items and declaring the app safe. The list only covers common categories; business logic flaws, such as using one coupon twice, are still yours to find.
