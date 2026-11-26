---
title: "What is the difference between IoC and Dependency Injection? What are a bean and the ApplicationContext?"
level: junior
access: free
order: 10
tags: [ioc, di, bean]
posts: [ioc-va-dependency-injection]
related: [spring-component-vs-bean-annotation, spring-constructor-injection-circular-dependency, spring-bean-lifecycle-beanpostprocessor]
---

## Short answer

IoC (Inversion of Control) is the principle: your code no longer creates and wires its own dependencies, it hands that control to a framework. DI is one way to implement IoC: dependencies are injected through a constructor, setter or field. A bean is an object whose creation and lifecycle are managed by the Spring container; the `ApplicationContext` is that container, plus events, i18n, environment and resource loading.

## Deep dive

Without IoC, a class calls `new` on its dependencies and is tied to a concrete implementation:

```java
// Tightly coupled: cannot swap in a mock or another implementation
class OrderService { private final PaymentClient client = new VnpayClient(); }

// DI: the container decides which implementation is passed in
@Service
class OrderService {
    private final PaymentClient client;
    OrderService(PaymentClient client) { this.client = client; }
}
```

IoC is broader than DI: template methods, event listeners and a servlet container calling your code are all IoC. DI is only the "who supplies the dependency" part.

`BeanFactory` is the root interface that just creates and looks up beans (lazily). `ApplicationContext` extends it: it eagerly creates singletons at startup (so config errors surface early), publishes events, exposes `Environment`/profiles, and registers `BeanPostProcessor`s automatically. In Spring Boot you almost always work with an `ApplicationContext`.

The real payoff of DI is testing and architecture: a unit test can simply call `new OrderService(mockClient)` without starting Spring, and the domain depends on interfaces (ports) while infrastructure adapters can be replaced without touching business logic.

## Tips & follow-ups

- Say clearly that IoC is the principle and DI the technique; Service Locator is another way to achieve IoC but hides dependencies.
- Common follow-ups: `BeanFactory` vs `ApplicationContext`, when beans are created (eager singletons by default, `@Lazy` to defer).
- Senior point: DI lets you test without a container and keeps the domain independent of the framework (hexagonal).
- **Common misconception:** "using Spring means good DI". Injecting 12 dependencies into one class is still bad design; DI just makes it more visible.
