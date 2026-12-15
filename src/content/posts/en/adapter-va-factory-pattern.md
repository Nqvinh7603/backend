---
title: "Adapter and Factory: integrating a payment gateway and picking the right implementation"
description: "Reviewing an Adapter for a payment gateway that takes VND (a cast that drops cents, double for money, int overflow) and rewriting it with Money, a sealed result and currency-aware rounding. Then simple factory vs Factory Method vs Abstract Factory, a Spring bean registry, and two wiring traps: @RequiredArgsConstructor with non-final fields, injecting by a parent class."
date: 2026-11-18
area: oop-design
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [adapter-pattern, abstract-factory, money-rounding, lombok, spring-dependency-injection]
---

> **Design patterns through refactoring** series: [1. Strategy](/en/posts/design-pattern-qua-refactor) · [2. Template Method and composition](/en/posts/template-method-va-composition) · [3. Observer and Spring events](/en/posts/observer-pattern-va-spring-event) · **4. Adapter and Factory**

:::summary
```mermaid
flowchart LR
  A["Business code"] --> AD["Adapter"]
  AD -->|"translate types, units, errors"| PG["Payment SDK"]
  F{"Which factory?"} -->|pick by key| S["Simple factory / registry"]
  F -->|subclass picks| FM["Factory Method"]
  F -->|matching family| AF["Abstract Factory"]
```

- An **adapter** translates the third party's whole "language": types, units, error codes, exceptions.
- `(int) amount * 26000` casts before multiplying: 0.99 USD becomes 0 VND.
- Money is `BigDecimal` from a string or a `long` in minor units; convert once.
- Factory means three things: pick with a `switch`, let a subclass pick, build a family; in Spring you usually just **pick** a bean.
- A timeout from a payment gateway means "unknown", not failure.

**Read on if:** you're integrating a third-party SDK, or reviewing a "factory" an AI wrote in Spring.
:::

::::sheet
### What an Adapter is
An **Adapter** turns a class's interface (often a third-party SDK) into the interface our code needs, so neither side changes. Like a travel plug adapter abroad.

```mermaid
flowchart TD
  O["OrderService"] --> P["PaymentGateway (port)"]
  P --> A["LocalPayAdapter"]
  A -->|"convert units, map error codes"| S["SDK that takes VND"]
```

### What a good adapter translates
Not just method names: an adapter **translates the whole language** of the third party, so SDK details don't leak out.

| The SDK says | Our code says |
| --- | --- |
| `long` VND, `double` | `Money(BigDecimal, Currency)` |
| codes `"00"`, `"51"` | `Paid`, `Declined` (sealed) |
| `SocketTimeoutException` | `Unknown`: not known yet |

### Never double for money
`(int) amount * 26000` casts **before** multiplying: 0.99 USD becomes 0 VND, and 99,999 USD overflows `int` into a negative.

```java
// wrong: 19.99 * 26000 = 519739.99999999994
BigDecimal vnd = new BigDecimal("19.99")
    .multiply(rate)
    .setScale(VND.getDefaultFractionDigits(),
              RoundingMode.HALF_UP);
```

### Three things called factory
A **simple factory** picks with a `switch`, a **Factory Method** lets a subclass pick, an **Abstract Factory** builds a family of objects that must match.

| Kind | Example |
| --- | --- |
| Simple factory | pick booking service by listing type |
| Factory Method | `ReceiptSender` by email or SMS |
| Abstract Factory | URL builder + verifier, same gateway |

### In Spring: pick, don't create
The container already creates beans, so code usually only needs to **pick** one. Few types: a switch without `default`; many types: a **registry** built from `List<Handler>`.

- Switch expression on an enum: a missed type won't compile
- Registry: missing or duplicate handler fails at startup
- Registry: a new type is just a new bean

### Remember
- Convert currency once, store the rate on the transaction.
- Build `BigDecimal` from a string, never from a `double`.
- Prefer an object adapter (a field); almost never extend the SDK.
- Adapter changes the interface; Decorator keeps it, adds behaviour.
### Interview points
- Payment gateway call times out? → An "unknown" state, reconcile with the same key.
- Factory Method vs Abstract Factory? → One object a subclass picks, versus a family.
- Switch factory with `default`? → Drop `default` so new types break the build.
### Common mistakes
- `@RequiredArgsConstructor` with a non-`final` field: it stays `null`, NPE on first request.
- Treating a timeout as failure, retrying with a new key: double charge.
- Calling a simple factory "Abstract Factory": readers hunt for a missing family.
::::

## 1. The problem

`OrderService` works in USD, the payment SDK takes VND. The first adapter does `(int) amount * 26000`: a 12.99 USD order charges 312,000 VND (25,740 short), a 0.99 USD order charges 0, and a 99,999 USD order goes negative because `int` overflows.

## 2. Key idea

An **adapter** turns the interface of something you can't change into the interface you need. Business code only knows your port (`PaymentGateway`, `Money`, `Paid`/`Declined`), never the SDK's `"00"`/`"51"` codes. A **factory** is where the right implementation gets built or picked.

| | Simple factory | Factory Method | Abstract Factory |
| --- | --- | --- | --- |
| Shape | `switch` or lookup table | abstract method, subclass implements | interface with several create methods |
| Produces | one object of several kinds | one object, subclass picks the kind | a matching **family** of objects |
| Example | booking service by listing type | `ReceiptSender` email/SMS | URL builder + verifier for one gateway |

### 2.1 When to use which?

| Tool | Use when | Don't use when |
| --- | --- | --- |
| Adapter | an SDK or external API has different types, units, errors | both sides already share an interface (adding behavior is a Decorator) |
| `switch` on an enum | under five kinds, rarely changes | many teams add kinds |
| Registry `Map<Type, Bean>` | many kinds, implementations in other modules | one or two kinds |
| Abstract Factory | objects must share a secret or algorithm | you only pick one object |

### 2.2 Which traps come up?

- **`default` in an enum `switch`**: add `RESORT` and resorts silently take the default path. Drop `default` so the compiler flags the missing case.
- **`@RequiredArgsConstructor` only injects `final` fields**: forget `final` and the field stays `null`, the app starts, the first request throws an NPE.
- **A timeout is "unknown"**: the gateway may already have charged. Treating it as failure and retrying with a new key charges twice.

## 3. In Java

```java
record Money(BigDecimal amount, Currency currency) { }
sealed interface PaymentResult permits Paid, Declined, Unknown { }

final class LocalPayAdapter implements PaymentGateway {
    private final LocalPayClient sdk;     // injected, not new-ed
    private final FxRates fx;             // no hard-coded rate

    public PaymentResult charge(String ref, Money price) {
        BigDecimal vnd = fx.toVnd(price)                     // 12.99 USD -> 337746.495
            .setScale(0, RoundingMode.HALF_UP);              // 337746, per VND's Currency
        String code = sdk.charge(vnd.longValueExact(), ref); // throws on overflow instead of going wrong quietly
        return switch (code) {
            case "00" -> new Paid(ref, new Money(vnd, VND));
            case "51" -> new Declined(ref, Reason.INSUFFICIENT_FUNDS);
            default   -> new Declined(ref, Reason.UNKNOWN_CODE);
        };
    }
}
```

`new BigDecimal("19.99")`, not `new BigDecimal(19.99)`. `Currency.getDefaultFractionDigits()` says VND has 0 decimals, USD 2.

Other languages: Go and TypeScript build adapters as a struct/class wrapping the client, with the same rule that money is an integer in minor units.

::::deep[A Spring registry: a simple factory the container wires for you]
Each bean declares `type()`; inject `List<BookingHandler>` and build an `EnumMap`. A missing or duplicate kind throws in the constructor, so the app refuses to start (fail fast).

```java
BookingHandlerRegistry(List<BookingHandler> handlers) {
    for (BookingHandler h : handlers)
        if (byType.putIfAbsent(h.type(), h) != null) throw new IllegalStateException("two handlers for " + h.type());
    var missing = EnumSet.complementOf(EnumSet.copyOf(byType.keySet()));
    if (!missing.isEmpty()) throw new IllegalStateException("no handler for " + missing);
}
```

Injecting by parent class `BaseBookingService` when the subclasses are beans too makes Spring guess by **parameter name**. Don't let wiring depend on variable names: use a registry or `@Qualifier`.
::::

## 4. Working with AI

**Hand to AI:** generating an adapter from SDK docs, a table mapping error codes to an enum, conversion tests over many values.

**Check yourself in AI-written code:**

- [ ] Money never goes through `double` or `int`; tests cover fractions, amounts below 1 and large amounts.
- [ ] No SDK type, error code or exception leaks out of the adapter.
- [ ] Timeouts and network errors yield "unknown" (`Unknown`, `PAYMENT_PENDING`), not "failed".
- [ ] Every dependency in a `@Service` is `private final`.
- [ ] A class named "Abstract Factory" really builds a family; if it only picks beans, rename it `…Registry`.

## 5. Exercises

### Exercise 1: Review a wallet adapter

The wallet SDK has `debit(account, amount, key)`, throws `WalletDeclinedException` on decline and `IOException` (including `SocketTimeoutException`) on network errors. The AI wrote an adapter and says "handles every error":

```java
try {
    return new Charged(sdk.debit(account, amountVnd, key));
} catch (WalletDeclinedException e) {
    return new Rejected(e.reason());
} catch (Exception e) {
    return new Rejected("NETWORK_ERROR");   // customer clicks "retry" with a new key
}
```

::::deep[Solution 1]
Two bugs:

- On a read timeout the wallet may **already** have debited. Returning `Rejected` and retrying with a new key charges twice. Add `Unknown(key, cause)`: the order sits in `PAYMENT_PENDING`, then query status with the **same** idempotency key or wait for the callback.
- `catch (Exception e)` also swallows programming errors (`IllegalArgumentException` for a negative amount). Catch only `IOException`; bugs must surface.

Test: a fake SDK that records the debit and then throws `SocketTimeoutException`; assert the result is `Unknown` and there's no second debit.
::::

### Exercise 2: The "Abstract Factory" in the PR

The AI added the class below, described as "Abstract Factory picking a service by listing type". The first homestay booking throws an NPE. Name the bugs and the fix.

```java
@Service @RequiredArgsConstructor
public class BookingFactory {
    private final VillaBookingService villaBookingService;
    private HomestayService homestayService;
    private BaseBookingService baseBookingService;
}
```

::::deep[Solution 2]
- Lombok only puts `final` fields in the constructor; `homestayService` and `baseBookingService` stay `null`. Add `final`.
- With `final` added, several beans match `BaseBookingService`, so Spring relies on parameter names. Inject `List<BookingHandler>` into a registry instead.
- Wrong name: it only picks existing beans, which is a simple factory. Rename it `BookingHandlerRegistry`.
- Add a context-startup test that goes through every listing type.
::::

## Summary

- An adapter translates types, units, error codes and exceptions; business code never sees the SDK.
- Money is `BigDecimal` from a string or a `long`; round per `Currency`, convert once, store the rate.
- A timeout is "unknown": reconcile with the same idempotency key.
- Simple factory picks, Factory Method lets a subclass pick, Abstract Factory builds a family.
- `@RequiredArgsConstructor` only injects `final` fields.

Further reading: [IoC and Dependency Injection](/en/posts/ioc-va-dependency-injection).

## Useful phrases for interviews

- "The adapter translates the provider's codes, units and exceptions into our own types, so nothing leaks into the domain."
- "A timeout from a payment call is an unknown outcome, not a failure; we reconcile with the same idempotency key."
- "We store the original amount, the converted amount and the rate on the transaction."
- "That class is a simple factory, not an abstract factory; it just picks one of the existing beans."
- "An abstract factory guarantees the URL builder and the verifier come from the same provider."
- "With Lombok's RequiredArgsConstructor, a dependency that isn't final simply never gets injected."
- "I'd rather inject a registry by interface than rely on parameter names to resolve ambiguous beans."
