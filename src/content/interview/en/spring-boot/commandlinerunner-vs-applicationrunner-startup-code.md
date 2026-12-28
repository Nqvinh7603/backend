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

Both run once when the context is ready, before `SpringApplication.run()` returns. They differ only in the type of argument they receive.

| | `CommandLineRunner` | `ApplicationRunner` |
|---|---|---|
| Parameter | `String... args` | `ApplicationArguments` |
| Reading `--mode=fast` | Split the string yourself | `getOptionValues("mode")` |

**3 points to say:**

1. They run once when the app has started.
2. They differ in the parameter type.
3. An exception makes startup fail.

## 1. Loading sample data with `java -jar app.jar --seed`

```java
@Component @Order(1)
class SeedData implements ApplicationRunner {
    public void run(ApplicationArguments args) {
        if (args.containsOption("seed")) { /* load sample data */ }
    }
}
```

With the `--seed` flag it loads the data, without it nothing happens. A `CommandLineRunner` can do this too, but you'd hold a raw string array and have to search it for `"--seed"` yourself. So pick `ApplicationRunner` whenever you read options; if you read no arguments, either one will do. With several runners, the lower `@Order` number goes first.

## 2. `@PostConstruct` runs when other beans may not be ready

`@PostConstruct` runs as soon as that one bean has been injected, when many other beans may not exist yet. It suits work internal to the bean, such as checking a config value. Seeding data or warming a cache touches several beans, so leave it to a runner, when every singleton is ready.

## 3. A 40-second runner makes the app ready 40 seconds later

Runners run on the main thread, and `ApplicationReadyEvent` fires only after the last one finishes. Actuator's readiness state also waits until then before it reports accepting traffic. Slow work the app doesn't need in order to serve requests belongs on another thread.

## Follow-up questions

- **What if a runner throws?** Startup fails and the app exits.
- **How do you run code after the app is ready?** Listen for `ApplicationReadyEvent`.
- **Trap:** Assuming Tomcat opens its port only after the runners finish. The port opened during the context refresh, so a request can arrive while the cache is still empty.
