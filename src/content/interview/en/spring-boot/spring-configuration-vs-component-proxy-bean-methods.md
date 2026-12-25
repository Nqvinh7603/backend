---
title: "How does @Bean in @Configuration differ from @Bean in @Component? What is proxyBeanMethods?"
level: mid
access: pro_only
order: 180
subtopic: ioc-beans
tags: [configuration, bean, cglib-proxy]
posts: [ioc-va-dependency-injection]
related: [spring-component-vs-bean-annotation, spring-jdk-dynamic-proxy-vs-cglib]
quiz:
  question: "In a default `@Configuration` class, two `@Bean` methods `a()` and `b()` both call `pool()`, also a `@Bean` method. How many `HttpPool` objects are created?"
  options:
    - "Three: one for the container and one per call"
    - "One: the proxy returns the existing singleton bean"
    - "Two: one for `a()` and one for `b()`"
    - "None, because `@Bean` methods may not call each other"
  answer: 1
  why: "A `@Configuration` class is wrapped in a CGLIB proxy. The call to `pool()` is intercepted and returns the singleton from the container, so there is only one object."
  wrong:
    - "That is what happens in lite mode (`@Component` or `proxyBeanMethods = false`), where each call is a plain `new`."
    - "The proxy intercepts every call to `pool()`, so `a()` and `b()` get the same bean."
    - "Calling each other is allowed in `@Configuration`; the proxy exists to support exactly that."
---

## Short answer

A `@Configuration` class is wrapped in a **CGLIB proxy**: `@Bean` methods calling each other still get the **same singleton**. In a `@Component` (lite mode) it is a plain Java call, and every call creates a **new object**.

| | `@Configuration` | `@Component` or `proxyBeanMethods = false` |
|---|---|---|
| Calling another `@Bean` method | Returns the container's bean | Creates a new object |
| CGLIB proxy | Yes | No |

**3 points to say:**

1. `@Configuration` is proxied and keeps singletons.
2. Lite mode: calling the method creates a new object.
3. Safest: take dependencies as method parameters.

## 1. What does the bug look like?

```java
@Component                         // lite mode
class ClientConfig {
    @Bean HttpPool pool() { return new HttpPool(); }
    @Bean PayClient pay()  { return new PayClient(pool()); }  // a second pool
}
```

The container holds one `HttpPool`, while `PayClient` holds another that Spring does not manage.

## 2. How do you fix it?

Take the bean as a **parameter**, which is correct in both modes:

```java
@Bean PayClient pay(HttpPool pool) { return new PayClient(pool); }
```

## 3. What is `proxyBeanMethods = false` for?

No proxy means a faster, lighter startup. Spring Boot's `@AutoConfiguration` turns the proxy off already.

## Follow-up questions

- **Why can't a `@Configuration` class be `final`?** CGLIB creates a subclass to intercept the calls.
- **Is `@SpringBootApplication` proxied?** Yes, `proxyBeanMethods = true` by default.
- **Trap:** "`@Bean` gives a singleton anywhere." The bean in the container is a singleton, but calling the method directly in lite mode still creates another object.
