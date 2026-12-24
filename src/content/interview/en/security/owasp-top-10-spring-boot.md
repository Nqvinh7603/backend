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

The **OWASP Top 10** lists **the most common web risk categories**; the current edition is **2025**, and **Broken Access Control** is still first. Each item maps to a **coding habit** in Spring Boot.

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

## 1. Which items show up in Spring Boot?

Like a home safety check: lock the doors (access control), don't leave the key under the mat (configuration), don't open the door to strangers (SSRF).

| Risk | Spring Boot habit |
|---|---|
| Broken Access Control | `@PreAuthorize`, owner checks in queries |
| Injection | `PreparedStatement`, JPA parameters |
| Security Misconfiguration | disable sensitive Actuator endpoints, hide stack traces |
| Software Supply Chain (new in 2025) | scan dependencies, pin versions |

## 2. Why is Actuator dangerous?

`/actuator/heapdump` holds tokens and passwords from memory; `/actuator/env` leaks config names, and values too if `show-values` is turned on (Boot 3 masks them by default). Expose only `health`, `info`; renaming the path is just hiding.

```yaml
management.endpoints.web.exposure.include: health,info
```

## 3. How do you prevent SSRF?

If the server fetches a URL the user typed, an attacker points it at internal addresses. Allow only a fixed list of domains and block internal IPs.

## Follow-up questions

- **What's new in 2025?** Software Supply Chain Failures and Mishandling of Exceptional Conditions (fail closed, not open).
- **What about logging?** Never log tokens, passwords or personal data.
- **Trap:** "The OWASP Top 10 is a complete safety checklist." It's just the most common risk categories.
