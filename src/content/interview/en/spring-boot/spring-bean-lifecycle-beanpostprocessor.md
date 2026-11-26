---
title: "What are the steps of a bean's lifecycle? How do BeanPostProcessor and BeanFactoryPostProcessor differ?"
level: mid
access: free
order: 60
tags: [bean-lifecycle, beanpostprocessor, startup]
posts: [ioc-va-dependency-injection, spring-aop-proxy-advice-va-bean-post-processor, spring-boot-auto-configuration-va-vong-doi]
related: [ioc-vs-dependency-injection-spring, spring-jdk-dynamic-proxy-vs-cglib, spring-boot-auto-configuration-how-it-works]
---

## Short answer

Main steps: load bean definitions → `BeanFactoryPostProcessor`s modify definitions → instantiate → inject dependencies → `*Aware` callbacks → `BeanPostProcessor.postProcessBeforeInitialization` → `@PostConstruct`, `afterPropertiesSet()`, `init-method` → `postProcessAfterInitialization` (where AOP proxies are created) → bean ready → on context close: `@PreDestroy`, `destroy()`. A `BeanFactoryPostProcessor` works on metadata before any bean exists; a `BeanPostProcessor` works on each instance after it is created.

## Deep dive

| | BeanFactoryPostProcessor | BeanPostProcessor |
|---|---|---|
| When | After definitions are loaded, before beans are created | Around each bean's init step |
| Acts on | `BeanDefinition` (class, scope, properties) | The real object; may return a different one (a proxy) |
| Examples | `PropertySourcesPlaceholderConfigurer` resolving `${...}`, `ConfigurationClassPostProcessor` handling `@Configuration` | `AutowiredAnnotationBeanPostProcessor`, `CommonAnnotationBeanPostProcessor` (`@PostConstruct`), the auto-proxy creator for `@Transactional`/`@Async` |

The three init callbacks always run in this order: `@PostConstruct` → `InitializingBean.afterPropertiesSet()` → `init-method`. Because the proxy is created in `postProcessAfterInitialization`, inside `@PostConstruct` you are working with the raw object: calling one of its own `@Transactional` methods there gives you no transaction.

At application startup: `@PostConstruct` runs as soon as that bean is initialised, while the context is still being built. `CommandLineRunner`/`ApplicationRunner` run after the whole context has refreshed, and `ApplicationReadyEvent` fires after the runners, when the app is ready for traffic. Heavy work (cache warm-up, small data fixes) belongs in a runner or listener, not in `@PostConstruct`.

## Tips & follow-ups

- Follow-up: a `BeanPostProcessor` declared via a non-static `@Bean` method can force early initialisation and leave beans "not eligible for auto-proxying"; declare the method `static`.
- Scoring point: describe writing your own BPP, e.g. wrapping every bean annotated `@Timed` in a timing proxy.
- An exception in a `CommandLineRunner` aborts startup, which is what you want for mandatory checks.
- **Common misconception:** "@PostConstruct runs once the app is ready". It runs in the middle of bean creation, before proxies are applied and before the web server accepts requests.
