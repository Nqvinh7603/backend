---
title: "What is a Spring profile? How do you configure dev, staging and prod separately?"
level: junior
access: pro
order: 230
subtopic: boot-config
tags: [profiles, configuration, environment]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [spring-boot-property-precedence-configurationproperties, springbootapplication-and-starters]
quiz:
  question: "`application.yml` has `server.port: 8080` and `app.name: shop`. `application-prod.yml` only has `server.port: 80`. With the `prod` profile, what are the values?"
  options:
    - "Port 8080, `app.name` is shop: the shared file always wins"
    - "Port 80, no `app.name`: the profile file replaces the shared file"
    - "Port 80, `app.name` is shop"
    - "Startup fails because `server.port` is declared twice"
  answer: 2
  why: "Boot reads `application.yml` first, then the file of the active profile overrides the keys they share. Keys that are not repeated still come from the shared file."
  wrong:
    - "The profile file is read later and wins over the shared file for the same key."
    - "The profile file only overrides matching keys. `app.name` still comes from `application.yml`."
    - "Declaring the same key in both files is the normal way to use profiles, not an error."
---

## Short answer

A **profile** names an environment (`dev`, `prod`). Boot reads `application.yml` first, then `application-{profile}.yml` of the active profile **overrides** it. Activate one with `spring.profiles.active`.

| File | Read when |
|---|---|
| `application.yml` | Always |
| `application-dev.yml` | Profile `dev` is active |
| `application-prod.yml` | Profile `prod` is active |

**3 points to say:**

1. One `application-{profile}.yml` per environment.
2. The profile file overrides matching keys of the shared file.
3. Activate with `spring.profiles.active` or an environment variable.

## 1. How do you activate a profile?

```bash
java -jar app.jar --spring.profiles.active=prod
export SPRING_PROFILES_ACTIVE=prod
```

With nothing active, Spring uses the profile named `default`.

## 2. What is `@Profile` for?

The bean is created only when the profile matches.

```java
@Service @Profile("dev")
class FakeEmailSender implements EmailSender { }

@Service @Profile("!dev")
class SesEmailSender implements EmailSender { }
```

## 3. Where do secrets go?

Never commit a password in `application-prod.yml`. Leave a placeholder `${DB_PASSWORD}` and pass the value through an environment variable or a secret manager.

## Follow-up questions

- **Can several profiles be active?** Yes: `prod,metrics`; on a shared key the later profile wins.
- **Which profile do tests use?** Put `@ActiveProfiles("test")` on the test class.
- **Trap:** "The profile file replaces `application.yml`." It only overrides matching keys; the rest still come from the shared file.
