---
title: "How do CommandLineRunner and ApplicationRunner differ? How do you run code at startup?"
level: junior
access: pro
order: 240
subtopic: boot-config
tags: [commandlinerunner, applicationrunner, startup]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [spring-boot-context-refreshed-vs-application-ready, springbootapplication-and-starters]
quiz:
  question: "The app starts with `java -jar app.jar --mode=fast`. Which way gives you the value `fast` without splitting strings yourself?"
  options:
    - "`CommandLineRunner`, reading `args[0]`"
    - "`ApplicationRunner`, calling `args.getOptionValues(\"mode\")`"
    - "`@PostConstruct`, reading the method parameters"
    - "There is none; you must write a parser"
  answer: 1
  why: "`ApplicationRunner` receives `ApplicationArguments`, which already parses `--key=value` options. `CommandLineRunner` only gets the raw string array."
  wrong:
    - "`args[0]` is the whole string `--mode=fast`; you still have to split out the value."
    - "A `@PostConstruct` method takes no parameters, and it runs when the bean is built, not when the app is ready."
    - "`ApplicationArguments` already parses the options, so no parser is needed."
---

## Short answer

Both run **once after the context is ready**, just before `SpringApplication.run()` returns. Only the parameter differs: `CommandLineRunner` gets `String...`, `ApplicationRunner` gets parsed `ApplicationArguments`.

| | `CommandLineRunner` | `ApplicationRunner` |
|---|---|---|
| Parameter | `String... args` | `ApplicationArguments` |
| Reading `--mode=fast` | Split the string yourself | `getOptionValues("mode")` |

**3 points to say:**

1. They run once when the app has started.
2. They differ in the parameter type.
3. An exception makes startup fail.

## 1. How is it written?

```java
@Component @Order(1)
class SeedData implements ApplicationRunner {
    public void run(ApplicationArguments args) {
        if (args.containsOption("seed")) { /* load sample data */ }
    }
}
```

With several runners, order them with `@Order`.

## 2. How is it different from `@PostConstruct`?

| | `@PostConstruct` | Runner |
|---|---|---|
| Runs when | That bean has just been injected | Every bean is ready |
| Used for | Setup inside the bean | Seed data, cache warm-up |

## 3. What should you watch for?

Runners run on the **main thread**. A slow runner delays `ApplicationReadyEvent`, so the app is seen as ready for traffic later.

## Follow-up questions

- **What if a runner throws?** Startup fails and the app exits.
- **How do you run code after the app is ready?** Listen for `ApplicationReadyEvent`.
- **Trap:** "Runners run before Tomcat opens its port." The web server already started during the context refresh, before the runners.
