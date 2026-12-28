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
  wrong:
    - "Abstract Factory creates a family of related products. Here you only pick one provider by key."
    - "The gap between `switch` and a `Map` is negligible next to one payment gateway call."
    - "That describes the GoF Factory Method. A factory that picks by key is a valid form, common in Spring."
---

## Short answer

Factory Method lets a subclass decide which one product to create. Abstract Factory creates a whole family of products that go together. In Spring you mostly meet a factory that picks by key.

```mermaid
flowchart TD
  L["Spring injects list of Impl"] --> F["Map key → Impl<br/>validated at startup"]
  R["Request with a key"] --> F
  F -->|"key found"| I["Matching Impl"]
  F -->|"key missing"| E["Throw, fail fast"]
```

**3 points to say:**

1. Factory Method: the subclass decides what to create.
2. Abstract Factory: a matching family of products.
3. An unknown key throws immediately.

## 1. Factory Method creates one product, Abstract Factory a family

The email job and the SMS job run the same steps and differ only in their `Sender`. Each subclass of `NotificationJob` overrides `createSender()` to return its own kind. That is Factory Method.

```java
abstract class NotificationJob { abstract Sender createSender(); }   // Factory Method
interface CloudFactory { BlobClient blob(); QueueClient queue(); }  // Abstract Factory
class AwsFactory implements CloudFactory { ... }                    // S3 + SQS together
```

`CloudFactory` returns two things that have to match: if files live in S3, the queue is SQS and never another vendor's. If all you need is one implementation picked by key, you don't need it yet.

## 2. A `default` branch in a factory hides wrong keys

```java
default: return vnpay;   // dangerous: a wrong key still runs
```

The key `"MOMO "`, with a trailing space, matches no `case`, so it falls to `default`. The customer chose MoMo, the money goes through the wrong gateway, and the log says nothing. Returning an empty provider is just as bad, because the error is swallowed.

In review, ask for an `IllegalArgumentException` carrying the received value, and for an `enum` in place of the `String` so the compiler catches typos in code. In Spring, inject `List<PaymentGateway>`, build a `Map` by key and check for duplicate or missing keys at startup.

## 3. Telling four kinds of factory apart

| Kind | Example |
|---|---|
| Static factory method | `List.of`, `Integer.valueOf` |
| Simple factory by key | `PaymentGatewayFactory.of(type)` |
| Factory Method (GoF) | `NotificationJob.createSender()` |
| Abstract Factory (GoF) | `CloudFactory` |

## Follow-up questions

- **What does a factory give you over `new`?** Callers know only the interface; complex setup (config, credentials) lives in one place.
- **Why validate at startup?** Config errors show up at deploy instead of on the first request.
- **Trap:** An `abstract` method doesn't make something an Abstract Factory, since Factory Method has one too. Look at whether it creates one product or a family.
