---
title: "What are the steps of a bean's lifecycle? How do BeanPostProcessor and BeanFactoryPostProcessor differ?"
level: mid
access: free
order: 170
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
---

## Short answer

A bean goes **definition** → **instantiation** → **injection** → callbacks → **`postProcessAfterInitialization`** (where AOP proxies are made) → ready → `@PreDestroy`. **`BeanFactoryPostProcessor`** edits metadata before any bean exists; **`BeanPostProcessor`** handles each instance.

```mermaid
flowchart TD
  D["Bean definition"] -->|"BeanFactoryPostProcessor"| I["Instantiate + inject"]
  I --> A["*Aware callbacks"]
  A --> B["BPP before-init<br/>@PostConstruct"]
  B --> P["BPP after-init<br/>AOP proxy created"]
  P --> R["Ready, then @PreDestroy"]
```

**3 points to say:**

1. Order: definition → instance → inject → Aware → before-init → `@PostConstruct` → **after-init (proxy)**.
2. **BFPP** edits definitions before any bean exists; **BPP** modifies or wraps each instance.
3. `@PostConstruct` runs on the **raw object, before the proxy**; heavy startup work goes in a runner or **`ApplicationReadyEvent`**.

## 1. What are the steps, in order?

1. Load `BeanDefinition`s; `BeanFactoryPostProcessor`s may edit them.
2. Call the constructor, inject dependencies.
3. `BeanNameAware`, `ApplicationContextAware`…
4. `BeanPostProcessor.postProcessBeforeInitialization`.
5. `@PostConstruct` → `afterPropertiesSet()` → `init-method` (fixed order).
6. `postProcessAfterInitialization`: auto-proxies for `@Transactional`/`@Async` are created here.
7. Context close: `@PreDestroy` → `destroy()`.

## 2. How do the two post processors differ?

| Criterion | BeanFactoryPostProcessor | BeanPostProcessor |
|---|---|---|
| When | After definitions load, before beans are created | Around each bean's init step |
| Works on | `BeanDefinition` (class, scope, properties) | The real object; may return another (a proxy) |
| Examples | `PropertySourcesPlaceholderConfigurer` (`${...}`), `ConfigurationClassPostProcessor` | `AutowiredAnnotationBeanPostProcessor`, `CommonAnnotationBeanPostProcessor`, auto-proxy creator |

## 3. Does calling a `@Transactional` method in `@PostConstruct` get a transaction?

**No.** The proxy is created in step 6, while `@PostConstruct` runs in step 5 on the **raw object**.

```java
@PostConstruct
void init() { this.loadDefaults(); }   // loadDefaults is @Transactional: no transaction
```

## 4. Where does heavy startup work go?

| Hook | Runs when |
|---|---|
| `@PostConstruct` | The bean just initialized; the context isn't done |
| `CommandLineRunner`/`ApplicationRunner` | After the whole context refreshes |
| `ApplicationReadyEvent` | After the runners, when the app is ready for traffic |

Cache warm-up or a small migration: put it in a runner or a listener.

## Follow-up questions

- **Declaring a BPP with `@Bean`?** Make the method `static`; otherwise some beans get created early and are "not eligible for auto-proxying".
- **Why write your own BPP?** For example, wrap every bean annotated `@Timed` in a timing proxy.
- **An exception in a `CommandLineRunner`?** Startup stops; useful for mandatory checks.
- **Trap:** "`@PostConstruct` runs when the app is ready." It runs in the middle of bean creation, before proxies exist and before the web server takes requests.
