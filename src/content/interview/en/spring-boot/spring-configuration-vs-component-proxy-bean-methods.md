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

A `@Configuration` class is wrapped in a CGLIB proxy, so `@Bean` methods calling each other still get the same singleton. In a `@Component` (lite mode) it is a plain Java call, and every call creates a new object.

| | `@Configuration` | `@Component` or `proxyBeanMethods = false` |
|---|---|---|
| Calling another `@Bean` method | Returns the container's bean | Creates a new object |
| CGLIB proxy | Yes | No |

**3 points to say:**

1. `@Configuration` is proxied and keeps singletons.
2. Lite mode: calling the method creates a new object.
3. Safest: take dependencies as method parameters.

## 1. Lite mode creates a second `HttpPool`

Put a breakpoint in the `HttpPool` constructor and start the app. It stops twice:

```java
@Component                         // lite mode
class ClientConfig {
    @Bean HttpPool pool() { return new HttpPool(); }
    @Bean PayClient pay()  { return new PayClient(pool()); }  // a second pool
}
```

The first stop is Spring calling `pool()` to create the bean. The second is `pay()` calling `pool()` itself. `PayClient` keeps that second object, which Spring knows nothing about, so nobody closes it at shutdown, and metrics taken from the `HttpPool` bean miss `PayClient`'s connections.

Change `@Component` to `@Configuration` and the proxy intercepts the call in `pay()` and returns the existing bean. However many methods call `pool()`, there is one object.

## 2. A bean taken as a parameter is right in both modes

```java
@Bean PayClient pay(HttpPool pool) { return new PayClient(pool); }
```

Spring finds the `HttpPool` bean and passes it in, so nothing calls `pool()` directly any more. Write it this way even inside `@Configuration`: if someone changes the annotation later, the code still works.

## 3. `proxyBeanMethods = false` drops the proxy for a lighter startup

Spring no longer generates a subclass for each configuration class, which adds up when an app has hundreds of auto-configurations. Boot's `@AutoConfiguration` has it off already. Once it is off the class runs in lite mode, so its `@Bean` methods must not call each other.

## Follow-up questions

- **Why can't a `@Configuration` class be `final`?** CGLIB has to create a subclass to intercept the calls. With `proxyBeanMethods` off, `final` is fine.
- **Is `@SpringBootApplication` proxied?** Yes, `proxyBeanMethods = true` by default.
- **Trap:** Lite mode raises no error. The app runs with two pools until someone notices twice as many connections as planned.
