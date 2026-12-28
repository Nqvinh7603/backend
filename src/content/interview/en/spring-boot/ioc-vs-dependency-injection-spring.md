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

IoC is the principle: a class leaves creating its dependencies to the framework. DI is how it's done: dependencies are passed in. `ApplicationContext` creates and keeps the beans.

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

## 1. Constructor injection lets a test swap the real client for a mock

A test for the order total only needs to check some addition, but `OrderService` calls `new VnpayClient()` itself, so every test drags the real client along.

```java
// Tightly coupled: cannot swap in a mock
class OrderService { private final PaymentClient client = new VnpayClient(); }
// DI: the container passes the implementation in
@Service class OrderService {
    private final PaymentClient client;
    OrderService(PaymentClient client) { this.client = client; }
}
```

The second version takes `PaymentClient` through its constructor. The test writes `new OrderService(mockClient)` and is done, with no Spring startup to wait for. If you change payment provider later, you write another class that implements `PaymentClient` and leave `OrderService` alone.

## 2. `ApplicationContext` creates beans and passes dependencies in

In the running app, `ApplicationContext` calls that constructor. At startup it finds `@Service` on `OrderService`, looks at what the constructor needs, finds the `PaymentClient` bean and passes it in. An object it creates and keeps this way is called a bean, by default one shared object per definition.

The job of creating objects has moved from `OrderService` to the container, and that is the "inversion" in IoC. You'll also meet the name `BeanFactory`: it is the core that creates and looks up beans. `ApplicationContext` extends it, creates singletons at startup and adds events, profiles and i18n. Spring Boot uses `ApplicationContext`.

## Follow-up questions

- **Constructor, setter or field injection?** Constructor for required dependencies; avoid `@Autowired` on fields.
- **Is IoC broader than DI?** Yes: event listeners and template methods are IoC too.
- **Trap:** A class with 12 injected dependencies runs fine under Spring, but its test has to build 12 mocks. That's the time to split the class.
