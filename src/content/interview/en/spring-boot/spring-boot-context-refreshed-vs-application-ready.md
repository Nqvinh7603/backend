---
title: "How do `ContextRefreshedEvent` and `ApplicationReadyEvent` differ? When does scan and auto-configuration run?"
level: mid
access: pro
order: 300
subtopic: boot-config
tier: extended
tags: [spring-boot, startup, lifecycle, component-scan]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [springbootapplication-and-starters, spring-boot-auto-configuration-how-it-works, spring-component-scan-base-package, spring-bean-lifecycle-beanpostprocessor]
quiz:
  question: "You need to run code once, after Tomcat is listening and every `ApplicationRunner` has finished. Which hook fits?"
  options:
    - "`ContextRefreshedEvent`, because every bean is ready then"
    - "`ApplicationReadyEvent`, because it fires after the web server and the runners"
    - "`BeanPostProcessor.postProcessAfterInitialization`, because that is the last bean step"
    - "`@PostConstruct` on `@Configuration`, because it runs before auto-configuration"
  answer: 1
  why: "`ApplicationReadyEvent` fires last, after the web server and the runners. At `ContextRefreshedEvent` the port is already open, but no runner has run, and it may fire again for a child context."
  wrong:
    - "The beans are ready, true, but no runner has run yet, and this event can fire more than once with child contexts."
    - "It is called for each bean during creation, so many times and before the web server or any runner starts."
    - "`@PostConstruct` runs when that bean is created, mid-refresh, before Tomcat listens and before any runner."
---

## Short answer

Spring Boot startup: **refresh the context** (scan + auto-config + create beans + start the embedded server), then **run the runners**. `ContextRefreshedEvent` means the container is done; `ApplicationReadyEvent` means the app can **take traffic**.

```mermaid
flowchart TD
  M["main()"] --> R["refresh(): scan @Component,<br/>@EnableAutoConfiguration"]
  R --> B["Create beans, @Transactional proxies..."]
  B --> L["SmartLifecycle.start()<br/>Tomcat binds port"]
  L --> C["ContextRefreshedEvent"]
  C --> N["ApplicationRunner,<br/>CommandLineRunner"]
  N --> D["ApplicationReadyEvent"]
```

**3 points to say:**

1. `@ComponentScan` and auto-configuration run during **refresh**, not when `main` returns.
2. At `ContextRefreshed` the port is open, but the runners have not run.
3. Post-startup init: `ApplicationRunner` / `ApplicationReadyEvent`, not heavy network calls in `@PostConstruct`.

## 1. In what order are beans “found”?

Like opening a shop: stock your own shelves (`@Component` in the scan package) first; automatic suppliers (`AutoConfiguration`) only fill gaps.

- **Component scan**: picks up `@Service`, `@Repository`, etc. under the `@SpringBootApplication` package; see [component scan](https://steelreed.com/en/interview/spring-boot/spring-component-scan-base-package/).
- **Auto-configuration**: runs after application beans, creates defaults only with `@ConditionalOnMissingBean`; see [auto-configuration](https://steelreed.com/en/interview/spring-boot/spring-boot-auto-configuration-how-it-works/).
- **`@SpringBootApplication`** only enables both mechanisms; it does not register each bean by hand.

## 2. How do the two events differ?

| Event | At this point |
|---|---|
| `ContextRefreshedEvent` | All singleton beans are initialized and the web server has **started**; may fire again on child context refresh |
| `ApplicationReadyEvent` | `SpringApplication.run` is almost done; the runners have **finished** |

`CommandLineRunner` / `ApplicationRunner` run **between** the two: after refresh, **before** ready.

## 3. Common in interviews / production?

- Warm caches, register with discovery: use `ApplicationRunner` or listen for `ApplicationReadyEvent`.
- Avoid calling APIs in `@PostConstruct` on early beans: Tomcat may not be listening yet.
- Integration tests: `@SpringBootTest(webEnvironment = RANDOM_PORT)` is only safe to hit after the context is **ready**.

## Follow-ups

- **Which event signals a scan failure?** `ApplicationFailedEvent` with `ConditionEvaluationReport` when using `--debug`.
- **What about lazy init (`spring.main.lazy-initialization=true`)?** Beans are created on **first use**, not at refresh; faster startup, slower first request.
- **Trap:** “`ContextRefreshed` means the app is ready.” The port is open, but runners have not finished and readiness does not accept traffic yet.