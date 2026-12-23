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
  wrong:
    - "Receiving an object through the constructor does not make code run faster."
    - "The other way round: a test passes a mock to the constructor, so it needs no container."
    - "`PaymentClient` is passed once, when `OrderService` is created; every later call reuses it."
---

## Short answer

**IoC** is the principle: code **doesn't create its own dependencies**, it hands that job to the framework. **DI** is how IoC is done: dependencies are **passed in**. **`ApplicationContext`** is the container that creates and manages **beans**.

```mermaid
flowchart TD
  C["ApplicationContext"] -->|"creates"| R["OrderRepository bean"]
  C -->|"creates"| S["OrderService bean"]
  R -->|"injected via constructor"| S
  T["Unit test"] -->|"new with mocks"| S
```


**3 points to say:**

1. IoC is the principle, DI the technique.
2. A bean is an object Spring manages.
3. Real payoff: tests without a container.

## 1. What happens without DI?

Like a restaurant growing its own vegetables and raising its own chickens: changing supplier means tearing everything down. DI lets someone else deliver to the door.

```java
// Tightly coupled: cannot swap in a mock
class OrderService { private final PaymentClient client = new VnpayClient(); }
// DI: the container passes the implementation in
@Service class OrderService {
    private final PaymentClient client;
    OrderService(PaymentClient client) { this.client = client; }
}
```

## 2. What is the real benefit of DI?

- **Testing**: `new OrderService(mockClient)`, no Spring startup needed.
- **Architecture**: business code depends only on interfaces, so changing infrastructure doesn't touch it.

## 3. BeanFactory vs ApplicationContext?

| | BeanFactory | ApplicationContext |
|---|---|---|
| Role | Core: create and look up beans | Extends BeanFactory |
| Singletons | Created on demand | Created eagerly at startup |
| Extras | | Events, profiles, i18n |

Spring Boot almost always uses `ApplicationContext`.

## Follow-up questions

- **Constructor, setter or field injection?** Constructor for required dependencies; avoid `@Autowired` on fields.
- **Is IoC broader than DI?** Yes: event listeners and template methods are IoC too.
- **Trap:** "Using Spring means good DI." Injecting 12 dependencies into one class is still bad design.
