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

A profile names an environment, such as `dev` or `prod`. Boot reads `application.yml` first, then lets `application-{profile}.yml` of the active profile override it. Activate one with `spring.profiles.active`.

| File | Read when |
|---|---|
| `application.yml` | Always |
| `application-dev.yml` | Profile `dev` is active |
| `application-prod.yml` | Profile `prod` is active |

**3 points to say:**

1. One `application-{profile}.yml` per environment.
2. The profile file overrides matching keys of the shared file.
3. Activate with `spring.profiles.active` or an environment variable.

## 1. Activating `prod` and checking it in the log

The log line `No active profile set, falling back to 1 default profile: "default"` on a prod server means the app is running without reading `application-prod.yml`. Pass the profile name in one of two ways:

```bash
java -jar app.jar --spring.profiles.active=prod
export SPRING_PROFILES_ACTIVE=prod
```

When it works, the log says `The following 1 profile is active: "prod"`. With Docker or Kubernetes the environment variable is handier, since one image then serves every environment.

## 2. `application-prod.yml` holds only the keys that differ

The shared file has `server.port: 8080` and `app.name: shop`; the prod file has only `server.port: 80`. With `prod` active the app runs on port 80 and `app.name` is still `shop`. So don't copy the whole shared file into each environment, or a later change will miss one of the copies.

Passwords are never committed in any of these files. Leave `${DB_PASSWORD}` in the file and pass the value through an environment variable or a secret manager.

## 3. `@Profile` swaps beans per environment

Sometimes the code has to differ too. A dev machine, for example, must not send real email:

```java
@Service @Profile("dev")
class FakeEmailSender implements EmailSender { }

@Service @Profile("!dev")
class SesEmailSender implements EmailSender { }
```

Spring creates only the bean whose profile matches. `!dev` means any case where `dev` is not active.

## Follow-up questions

- **Can several profiles be active?** Yes: `prod,metrics`; on a shared key the later profile wins.
- **Which profile do tests use?** Put `@ActiveProfiles("test")` on the test class.
- **Trap:** Deleting a key from `application-prod.yml` doesn't make it go away. Prod then takes the value in the shared file, which may be one meant for a dev machine.
