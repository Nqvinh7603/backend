---
title: "How does Factory Method differ from Abstract Factory, and how would you review a switch-based factory?"
level: junior
access: pro
order: 310
subtopic: creational-patterns
tags: [factory, creational-pattern, spring]
posts: [adapter-va-factory-pattern]
related: [static-factory-vs-builder, strategy-pattern-spring]
---

## Short answer

**Factory Method**: a parent class defines a creation method and **subclasses override it to decide which concrete product to create**; it's based on **inheritance**. **Abstract Factory**: one object offers **several creation methods producing a family of products that belong together** (button + checkbox of one theme, connection + statement of one DB); it's based on **composition**. In Spring, the most common form is **a simple factory** choosing an implementation by key.

## 1. What do the two patterns look like?

```java
// Factory Method
abstract class NotificationJob {
    abstract Sender createSender();              // the subclass decides
    void run(Message m) { createSender().send(m); }
}

// Abstract Factory: a consistent family of products
interface CloudStorageFactory { BlobClient blob(); QueueClient queue(); }
class AwsFactory implements CloudStorageFactory { ... }   // S3 + SQS
class GcpFactory implements CloudStorageFactory { ... }   // GCS + Pub/Sub
```

## 2. How do the kinds of "factory" differ?

| Kind | What it is | Example |
|---|---|---|
| Static factory method | a static method instead of a constructor | `List.of`, `Calendar.getInstance()` |
| Simple factory | one place choosing an implementation by key | `PaymentGatewayFactory.of(type)` |
| Factory Method (GoF) | subclasses override a creation method | `NotificationJob.createSender()` |
| Abstract Factory (GoF) | creates a whole family of compatible objects | `DocumentBuilderFactory`, `CloudStorageFactory` |

## 3. How do you review a factory with a `switch` and a `default`?

```java
PaymentGateway of(String type) {
    switch (type) {
        case "VNPAY": return vnpay;
        case "MOMO":  return momo;
        default:      return vnpay;   // dangerous
    }
}
```

- **`default` returning a fallback gateway**: bad data (a typo like `"MOMO "`, a new type) is silently swallowed and **money goes through the wrong gateway**. Fail fast: throw `IllegalArgumentException` with the received value.
- **Use an `enum` instead of a `String`** so the compiler checks it; a switch expression over an enum/sealed type without `default` makes the compiler flag missing cases.
- **Adding a type means editing the factory** (an OCP violation). In Spring: inject `List<PaymentGateway>`, build a `Map<PaymentMethod, PaymentGateway>`, and **check for duplicate keys at startup**.

## Summary

- Factory Method: one product, the subclass decides.
- Abstract Factory: a family of products that belong together.
- Key-based factories: fail fast, no silent `default`.
- Spring: build the map from `List<Impl>`, validate at startup.

## Follow-up questions

- **What does a factory buy you over a direct `new`?** Callers know only the interface (`PaymentGateway`), not `MomoGateway`; complex construction (config, credentials) lives in one place, so services stay small and testable.
- **A simple factory breaks OCP; should you avoid it?** Not when the set of types is small and stable: one `switch` on an enum reads better than a dozen factory classes. When types are added often or plugged in by other modules, move to a registry/Factory Method.
- **Which factories does Spring have?** `FactoryBean`, `BeanFactory`.
- **Why validate at startup?** Configuration errors show up at deploy time, not on the first request.
- **Trap:** "An Abstract Factory is a factory with abstract methods." The point is creating a family of mutually compatible objects.
