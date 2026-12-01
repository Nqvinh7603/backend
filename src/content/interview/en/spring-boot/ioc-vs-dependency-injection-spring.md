---
title: "What is the difference between IoC and Dependency Injection? What are a bean and the ApplicationContext?"
level: junior
access: free
order: 110
subtopic: ioc-beans
tags: [ioc, di, bean]
posts: [ioc-va-dependency-injection]
related: [spring-component-vs-bean-annotation, spring-constructor-injection-circular-dependency, spring-bean-lifecycle-beanpostprocessor]
quiz:
  question: "`OrderService` receives `PaymentClient` through its constructor instead of calling `new VnpayClient()` itself. What is the biggest practical benefit?"
  options:
    - "The app runs faster because Spring caches objects up front"
    - "Unit tests now require a Spring container to run"
    - "Every method call receives a fresh `PaymentClient`"
    - "A unit test just does `new OrderService(mockClient)`, no container needed"
  answer: 3
  why: "DI moves the choice of implementation out of the class, so a test passes a mock straight into the constructor. Speed is not the point, and beans are singletons by default, not new per call."
---

## Short answer

**IoC** is the principle: your code no longer creates its dependencies, the framework does. **DI** is how you get IoC: dependencies are passed in; **`ApplicationContext`** is the container that creates and manages the **beans**.

```mermaid
flowchart TD
  C["ApplicationContext"] -->|"creates"| R["OrderRepository bean"]
  C -->|"creates"| S["OrderService bean"]
  R -->|"injected via constructor"| S
  T["Unit test"] -->|"new with mocks"| S
```

**3 points to say:**

1. **IoC** is the principle, **DI** is the technique: dependencies passed in via constructor, setter or field.
2. A **bean** is an object Spring manages; **`ApplicationContext`** is the container: eager singletons, events, profiles, i18n.
3. The real benefit of DI: **tests without a container**, and a domain that stays independent of the framework.

## 1. What happens without DI?

The class `new`s its dependency and is tied to one implementation:

```java
// Tightly coupled: can't swap in a mock or another implementation
class OrderService { private final PaymentClient client = new VnpayClient(); }

// DI: the container decides which implementation to pass in
@Service
class OrderService {
    private final PaymentClient client;
    OrderService(PaymentClient client) { this.client = client; }
}
```

## 2. Are IoC and DI the same thing?

**IoC is broader.** Template methods, event listeners, a servlet container calling your code are all IoC. DI is only the "who supplies the dependency" part. Service Locator is another way to get IoC, but it hides dependencies inside the class.

## 3. How does BeanFactory differ from ApplicationContext?

| Criterion | BeanFactory | ApplicationContext |
|---|---|---|
| Role | Root interface: create and look up beans | Extends BeanFactory |
| Singletons | Created on demand (lazy) | Created at startup, so config errors show early |
| Extras | | Events, i18n, `Environment`/profiles, auto-registered `BeanPostProcessor`s |

Spring Boot almost always uses an `ApplicationContext`. To defer a singleton, use `@Lazy`.

## 4. What is the real benefit of DI?

- **Testing**: `new OrderService(mockClient)`, no Spring startup needed.
- **Architecture**: the domain depends on interfaces (ports), and infrastructure adapters can be swapped without touching business logic (hexagonal architecture).

## Follow-up questions

- **When are beans created?** Singletons at startup (eager); `@Lazy` to defer.
- **What's wrong with Service Locator?** Dependencies are hidden; you must read the code to know what a class needs, and testing is harder.
- **How does DI help architecture?** The domain doesn't know Spring or a specific DB, only interfaces.
- **Constructor, setter or field injection?** Constructor for required dependencies (the field can be `final`, tests just call `new`); setter for optional ones; avoid field injection (`@Autowired` on a field) because it can't be `final` and tests need reflection.
- **Trap:** "Using Spring means good DI." Injecting 12 dependencies into one class is still bad design; DI just makes the problem more visible.
