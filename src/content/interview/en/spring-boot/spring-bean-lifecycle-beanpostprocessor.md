---
title: "What are the steps of a bean's lifecycle? How do BeanPostProcessor and BeanFactoryPostProcessor differ?"
level: mid
access: free
order: 170
subtopic: ioc-beans
tags: [bean-lifecycle, beanpostprocessor, startup]
posts: [ioc-va-dependency-injection, spring-aop-proxy-advice-va-bean-post-processor, spring-boot-auto-configuration-va-vong-doi]
related: [ioc-vs-dependency-injection-spring, spring-jdk-dynamic-proxy-vs-cglib, spring-boot-auto-configuration-how-it-works]
---

## Short answer

A bean goes through: read the **definition** → **instantiate** → **inject dependencies** → `*Aware` callbacks → **`postProcessBeforeInitialization`** → `@PostConstruct` → **`postProcessAfterInitialization`** (where AOP proxies are made) → ready → `@PreDestroy` when the context closes. A **`BeanFactoryPostProcessor`** edits metadata before any bean exists; a **`BeanPostProcessor`** handles each instance after it is created.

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

## Summary

- Definition → instance → inject → Aware → before-init → init callbacks → after-init (proxy).
- A BFPP edits definitions; a BPP edits or wraps instances.
- `@PostConstruct` runs on the raw object, before the proxy.
- Heavy work: a runner or `ApplicationReadyEvent`.

## Follow-up questions

- **Declaring a BPP with `@Bean`?** Make the method `static`; otherwise some beans get created early and are "not eligible for auto-proxying".
- **Why write your own BPP?** For example, wrap every bean annotated `@Timed` in a timing proxy.
- **An exception in a `CommandLineRunner`?** Startup stops; useful for mandatory checks.
- **Trap:** "`@PostConstruct` runs when the app is ready." It runs in the middle of bean creation, before proxies exist and before the web server takes requests.
