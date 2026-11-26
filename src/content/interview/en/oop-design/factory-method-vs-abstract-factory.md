---
title: "How does Factory Method differ from Abstract Factory, and how would you review a switch-based factory?"
level: junior
access: pro
order: 180
tags: [factory, creational-pattern, spring]
posts: [adapter-va-factory-pattern]
related: [static-factory-vs-builder, strategy-pattern-spring]
---

## Short answer

Factory Method: a parent class defines a creation method and subclasses override it to decide which *single* concrete product to create — it relies on inheritance. Abstract Factory: one object offers several creation methods that produce *a family* of products meant to go together (button + checkbox of one theme, or connection + statement for one DB) — it relies on composition. In Spring, the most common form is a "simple factory" picking an implementation by key.

## Deep dive

```java
// Factory Method
abstract class NotificationJob {
    abstract Sender createSender();              // subclass decides
    void run(Message m) { createSender().send(m); }
}

// Abstract Factory: a consistent family of products
interface CloudStorageFactory { BlobClient blob(); QueueClient queue(); }
class AwsFactory implements CloudStorageFactory { ... }   // S3 + SQS
class GcpFactory implements CloudStorageFactory { ... }   // GCS + Pub/Sub
```

### Reviewing a `switch` factory with a `default` branch
```java
PaymentGateway of(String type) {
    switch (type) {
        case "VNPAY": return vnpay;
        case "MOMO":  return momo;
        default:      return vnpay;   // dangerous
    }
}
```
Feedback:
- A `default` returning a "fallback" gateway silently swallows bad data (a typo like `"MOMO "`, a new type) and routes money to the wrong gateway. Fail fast: throw `IllegalArgumentException` including the received value.
- Use an `enum` instead of `String` so the compiler checks it; with a switch expression over an enum/sealed type, drop `default` so the compiler flags missing cases.
- Adding a type means editing the factory (an OCP violation). In Spring, inject `List<PaymentGateway>` and build a `Map<PaymentMethod, PaymentGateway>`, checking for duplicate keys at startup.

## Tips & follow-ups

- Distinguish three things: static factory method, simple factory, the GoF Factory Method pattern.
- JDK: `Calendar.getInstance()`, `DocumentBuilderFactory`; Spring: `FactoryBean`, `BeanFactory`.
- Senior angle: stress fail-fast and validating configuration at startup rather than on the first request.
- **Common misconception:** "Abstract Factory is a factory with abstract methods." The core idea is creating a family of mutually compatible objects.
