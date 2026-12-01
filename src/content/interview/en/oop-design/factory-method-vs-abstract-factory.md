---
title: "How does Factory Method differ from Abstract Factory, and how would you review a switch-based factory?"
level: mid
access: pro
order: 330
subtopic: creational-patterns
tags: [factory, creational-pattern, spring]
posts: [adapter-va-factory-pattern]
related: [static-factory-vs-builder, strategy-pattern-spring]
quiz:
  question: "A factory picks a `PaymentProvider` by key with a `switch` that has `default -> new NoopProvider()`. In review, what is the main issue?"
  options:
    - "It should become an Abstract Factory since there are many providers"
    - "A wrong key is silently swallowed; fail fast and validate at startup"
    - "`switch` is slower than a `Map`, which hurts performance noticeably"
    - "A factory must be a subclass overriding a create method, not use keys"
  answer: 1
  why: "A silent `default` turns a bad key into a provider that does nothing, so the bug surfaces very late. Abstract Factory is for a family of related products, not this case."
---

## Short answer

**Factory Method**: a subclass overrides a creation method to decide **one product** (inheritance-based). **Abstract Factory**: one object creates **a whole family of products that go together** (composition-based). In Spring the most common one is a **simple factory picking an implementation by key**.

```mermaid
flowchart TD
  L["Spring injects list of Impl"] --> F["Map key → Impl<br/>validated at startup"]
  R["Request with a key"] --> F
  F -->|"key found"| I["Matching Impl"]
  F -->|"key missing"| E["Throw, fail fast"]
```

**3 points to say:**

1. **Factory Method**: one product, **the subclass decides** what to create.
2. **Abstract Factory**: **a family of products** that go together (button + checkbox in one theme, connection + statement for one DB).
3. Key-based factory: **fail fast**, no silent `default`; Spring builds the map from `List<Impl>` and **validates it at startup**.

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

## Follow-up questions

- **What does a factory buy you over a direct `new`?** Callers know only the interface (`PaymentGateway`), not `MomoGateway`; complex construction (config, credentials) lives in one place, so services stay small and testable.
- **A simple factory breaks OCP; should you avoid it?** Not when the set of types is small and stable: one `switch` on an enum reads better than a dozen factory classes. When types are added often or plugged in by other modules, move to a registry/Factory Method.
- **Which factories does Spring have?** `FactoryBean`, `BeanFactory`.
- **Why validate at startup?** Configuration errors show up at deploy time, not on the first request.
- **Trap:** "An Abstract Factory is a factory with abstract methods." The point is creating a family of mutually compatible objects.
