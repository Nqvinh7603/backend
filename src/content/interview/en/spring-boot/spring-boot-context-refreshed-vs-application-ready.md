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

Scanning, auto-configuration, bean creation and opening the port all happen while the context refreshes. Spring then publishes `ContextRefreshedEvent`, runs the runners, and finally publishes `ApplicationReadyEvent`, when the app can take traffic.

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

1. Component scan and auto-configuration run during refresh.
2. At `ContextRefreshedEvent` the port is open, but no runner has run.
3. Post-startup work goes in a runner or `ApplicationReadyEvent`.

## 1. Component scan runs before auto-configuration

`main()` calls `SpringApplication.run`, which refreshes the context. Spring first reads classes marked `@Service`, `@Repository` and so on, from the `@SpringBootApplication` package down ([component scan](https://steelreed.com/en/interview/spring-boot/spring-component-scan-base-package/)).

Only then does it look at [auto-configuration](https://steelreed.com/en/interview/spring-boot/spring-boot-auto-configuration-how-it-works/). Thanks to that order, `@ConditionalOnMissingBean` knows whether you declared your own `DataSource` before it creates the default. With all definitions in place, Spring creates the singleton beans and opens the port.

## 2. Runners run between `ContextRefreshedEvent` and `ApplicationReadyEvent`

Say an `ApplicationRunner` takes 20 seconds to load a cache. `ContextRefreshedEvent` comes before those 20 seconds: the beans exist and Tomcat is listening, but the cache is empty. `ApplicationReadyEvent` comes after the runner finishes, and only then does readiness switch to accepting traffic.

`ContextRefreshedEvent` can also arrive more than once if the app has child contexts, so code placed there may run repeatedly.

## 3. Choosing where startup code goes

Work that must finish before traffic arrives, such as loading a cache, belongs in an `ApplicationRunner`. Work that should wait until the app is ready, such as notifying another system, belongs in an `ApplicationReadyEvent` listener.

Keep `@PostConstruct` for checks and setup inside the bean. A network call there holds up the whole refresh, and a call back into the app itself fails because the port isn't open yet.

## Follow-up questions

- **Which event signals a failed startup?** `ApplicationFailedEvent`; run with `--debug` to see the auto-configuration condition report.
- **What does `spring.main.lazy-initialization=true` change?** Beans are created on first use; startup is faster but the first request is slower.
- **Trap:** If you send traffic as soon as the port opens, requests can arrive before the runners have loaded their data. Rely on readiness instead.
