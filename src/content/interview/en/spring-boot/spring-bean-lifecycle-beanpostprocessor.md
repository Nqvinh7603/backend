---
title: "What are the steps of a bean's lifecycle? How do BeanPostProcessor and BeanFactoryPostProcessor differ?"
level: mid
access: pro
order: 200
subtopic: ioc-beans
tags: [bean-lifecycle, beanpostprocessor, startup]
posts: [ioc-va-dependency-injection, spring-aop-proxy-advice-va-bean-post-processor, spring-boot-auto-configuration-va-vong-doi]
related: [ioc-vs-dependency-injection-spring, spring-jdk-dynamic-proxy-vs-cglib, spring-boot-auto-configuration-how-it-works]
quiz:
  question: "In `ReportService`'s `@PostConstruct`, you call `this.rebuild()`, a `@Transactional` method of the same bean. Is there a transaction?"
  options:
    - "No: `@PostConstruct` runs on the raw object, before the proxy exists"
    - "Yes: Spring creates the proxy before calling `@PostConstruct`"
    - "Yes, but only if the bean is singleton-scoped"
    - "No, because `@PostConstruct` always runs on a separate thread"
  answer: 0
  why: "The AOP proxy is created in `postProcessAfterInitialization`, after `@PostConstruct`, and a call through `this` skips the proxy anyway. Startup work that needs a transaction goes in a runner or `ApplicationReadyEvent`."
  wrong:
    - "The order is the reverse: the proxy is created in `postProcessAfterInitialization`, after `@PostConstruct` has run."
    - "Scope does not change the creation order. Singleton or not, a call through `this` still goes straight to the raw object."
    - "`@PostConstruct` runs on the thread that creates the bean. There is no transaction because the call does not go through a proxy."
---

## Short answer

A bean is created, injected, runs `@PostConstruct`, and only then gets its proxy. `BeanFactoryPostProcessor` edits definitions before any bean exists; `BeanPostProcessor` handles each object.

```mermaid
flowchart TD
  D["Bean definition"] -->|"BeanFactoryPostProcessor"| I["Instantiate + inject"]
  I --> A["*Aware callbacks"]
  A --> B["BPP before-init<br/>@PostConstruct"]
  B --> P["BPP after-init<br/>AOP proxy created"]
  P --> R["Ready, then @PreDestroy"]
```

**3 points to say:**

1. The proxy is created after `@PostConstruct`.
2. BFPP edits definitions, BPP edits objects.
3. Heavy startup work goes in a runner.

## 1. From bean definition to context close

When the context starts, `ReportService` is only a bean definition: a class name, a scope and its dependencies. From there Spring goes step by step:

1. `BeanFactoryPostProcessor` edits the definitions.
2. Spring calls the constructor and injects dependencies.
3. `BeanPostProcessor` runs its before-init step, which calls `@PostConstruct`.
4. `BeanPostProcessor` runs its after-init step and creates the proxy for `@Transactional` and `@Async`.
5. When the context closes, `@PreDestroy` runs.

## 2. Calling `@Transactional` from `@PostConstruct` gives no transaction

```java
@PostConstruct
void init() { this.loadDefaults(); }   // loadDefaults is @Transactional: no transaction
```

`init()` runs at step 3 and the proxy only appears at step 4, so the code is running on the raw object. A call through `this` never goes through the proxy anyway.

## 3. Loading startup data with an `ApplicationRunner`

An `ApplicationRunner` runs once the whole context is ready. Calling `loadDefaults()` on a bean injected into the runner gives you a transaction. Work that must wait until the app is ready for requests goes in `ApplicationReadyEvent`, published after the runners. Keep `@PostConstruct` for light work that belongs to the bean itself.

## Follow-up questions

- **A `BeanFactoryPostProcessor` example?** `PropertySourcesPlaceholderConfigurer` resolves `${...}`.
- **Declaring a BPP with `@Bean`?** Make the method `static` to avoid creating other beans too early.
- **Trap:** Treating `@PostConstruct` as the moment the app is ready. Other beans may not exist yet at that point, and this bean has no proxy.
