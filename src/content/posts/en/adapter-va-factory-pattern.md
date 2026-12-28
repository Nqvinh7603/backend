---
title: "Adapter and Factory: integrating a payment gateway and picking the right implementation"
description: "A 12.99 USD order charges only 312,000 VND, almost 26 thousand short. We fix the class that talks to the payment gateway so it gets the money, the errors and the timeouts right, then look at picking an implementation in Spring without missing a type."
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
An adapter sits between your code and someone else's SDK and turns their money types, error codes and exceptions into things your code understands. On a timeout it has to answer "unknown", because the money may already be gone. A factory in Spring mostly just picks the right bean, so pick in a way that keeps the app from starting when a type is missing.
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

`OrderService` works in USD, and the payment gateway's SDK only takes VND as a `long`. Whoever wrote the glue took a rate of 26,000 and typed one line:

```java
long vnd = (int) amount * 26000;
```

A 12.99 USD order charges 312,000 VND, which is 25,740 short. A 0.99 USD order charges 0. A 99,999 USD order comes out negative. The `(int)` applies before the multiplication, so the cents are gone from the start, and then two `int`s multiplied together overflow. All three cases compile, run without an error, and get noticed by accounting.

## Translate the money and the error codes

A class that sits in the middle and turns their interface into the one you need is called an adapter. Everyone remembers to rename the methods. What gets missed is everything that comes along: money as a `double`, codes like `"00"` and `"51"`, `SocketTimeoutException`. Let those out and before long `OrderService` contains `if (code.equals("51"))`, and switching gateways means edits all over the repo.

So I write down first what I want to receive: `Money` for amounts, and a `PaymentResult` with three outcomes. The adapter does the rest.

```java
record Money(BigDecimal amount, Currency currency) { }
sealed interface PaymentResult permits Paid, Declined, Unknown { }

final class LocalPayAdapter implements PaymentGateway {
    private final LocalPayClient sdk;     // injected, not new-ed
    private final FxRates fx;             // no hard-coded rate

    public PaymentResult charge(String ref, Money price) {
        BigDecimal vnd = fx.toVnd(price)                     // 12.99 USD -> 337746.495
            .setScale(0, RoundingMode.HALF_UP);              // 337746, per VND's Currency
        try {
            String code = sdk.charge(vnd.longValueExact(), ref); // throws on overflow instead of going wrong quietly
            return switch (code) {
                case "00" -> new Paid(ref, new Money(vnd, VND));
                case "51" -> new Declined(ref, Reason.INSUFFICIENT_FUNDS);
                default   -> new Unknown(ref);               // unfamiliar code: log it, then ask again
            };
        } catch (IOException e) {                            // includes SocketTimeoutException
            return new Unknown(ref);                         // the money may already be gone
        }
    }
}
```

The rate in this example is 26,000.5, which is where the .495 comes from. The amount is rounded exactly once, here, to the number of decimals the currency has (`Currency.getDefaultFractionDigits()` gives 0 for VND and 2 for USD). Store the rate you used on the transaction too, so a later refund has something to calculate from. And write `new BigDecimal("19.99")` with the quotes. Pass a `double` and you pass its error along with it.

## If the gateway is silent, you don't know

The `catch` branch returning `Unknown` is the first thing I look at when reviewing a payment adapter. Running out of patience only means you haven't heard the answer. The gateway may have charged the card already. Report "failed" and the customer clicks pay again, the system creates a new reference, and they pay twice.

With `Unknown`, the order sits in `PAYMENT_PENDING`. A job asks the gateway again using the same `ref`, or waits for the gateway to call back. How to ask again safely is covered in [the question on timeouts in external calls](https://steelreed.com/en/interview/microservices/idempotency-key-external-call-timeout/).

## One handler per listing type

A booking site has villas, homestays and resorts, each handled its own way. Something has to take a listing type and hand back the right handler, and people tend to call that something a factory.

With fewer than five types, a `switch` on the enum is enough, as long as you leave out `default`. Add `RESORT`, forget the case, and the compiler tells you. With a `default`, resorts quietly go down some other type's path. When several teams add types, or the handlers live in different modules, I let Spring collect them. Each handler is a bean that declares its own `type()`, and the registry takes the whole list:

```java
BookingHandlerRegistry(List<BookingHandler> handlers) {
    for (BookingHandler h : handlers)
        if (byType.putIfAbsent(h.type(), h) != null) throw new IllegalStateException("two handlers for " + h.type());
    var missing = EnumSet.complementOf(EnumSet.copyOf(byType.keySet()));
    if (!missing.isEmpty()) throw new IllegalStateException("no handler for " + missing);
}
```

If one is missing or duplicated the app doesn't start, so you find out during the deploy, before any guest books a homestay. The price is that no single place lists all the types anymore.

Both of these only pick an object that already exists, and the proper name for that is a simple factory. A Factory Method has an abstract method that lets a subclass decide what to create. An Abstract Factory creates a whole set that must belong together, for example the URL builder and the signature verifier of one gateway, since they share a secret. If you find a class called Abstract Factory that returns a single bean, rename it before someone goes looking for a set that isn't there.

## Exercises

### Exercise 1: Review a wallet adapter

The wallet SDK has `debit(account, amount, key)`. It throws `WalletDeclinedException` when declined and `IOException` (including `SocketTimeoutException`) on network errors. An AI wrote this adapter and noted "handles every error". Would you approve it?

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
No. On a read timeout the wallet may already have taken the money. Returning `Rejected` and letting the customer retry with a new key charges them twice. Add an `Unknown(key, cause)` result, keep the order in `PAYMENT_PENDING`, then query the status with the same idempotency key or wait for the callback.

`catch (Exception e)` also swallows programming errors, such as `IllegalArgumentException` for a negative amount. Catch only `IOException` and let bugs surface.

Test: a fake SDK records the debit and then throws `SocketTimeoutException`. Assert that the result is `Unknown` and that there is no second debit.
::::

### Exercise 2: The "Abstract Factory" in the PR

An AI added the class below, described as an "Abstract Factory picking a service by listing type". The first homestay booking throws an NPE. Where is the bug, and how do you fix it?

```java
@Service @RequiredArgsConstructor
public class BookingFactory {
    private final VillaBookingService villaBookingService;
    private HomestayService homestayService;
    private BaseBookingService baseBookingService;
}
```

::::deep[Solution 2]
Lombok's `@RequiredArgsConstructor` only puts `final` fields in the constructor. `homestayService` and `baseBookingService` aren't `final`, so they stay `null`. The app starts normally and only blows up on a request.

Adding `final` uncovers the next bug: the subclasses of `BaseBookingService` are beans too, several beans match one type, and Spring has to guess from the parameter name. Don't let wiring depend on variable names. Inject `List<BookingHandler>` into a registry as in the post. How Spring finds beans by type is in [IoC and Dependency Injection](https://steelreed.com/en/posts/ioc-va-dependency-injection/).

This class only picks existing beans, so `BookingHandlerRegistry` is a better name. Add a test that starts the context and goes through every listing type.
::::

## Useful phrases for interviews

- "The adapter translates the provider's codes, units and exceptions into our own types, so nothing leaks into the domain."
- "A timeout from a payment call is an unknown outcome, not a failure; we reconcile with the same idempotency key."
- "We store the original amount, the converted amount and the rate on the transaction."
- "That class is a simple factory, not an abstract factory; it just picks one of the existing beans."
- "An abstract factory guarantees the URL builder and the verifier come from the same provider."
- "With Lombok's RequiredArgsConstructor, a dependency that isn't final simply never gets injected."
- "I'd rather inject a registry by interface than rely on parameter names to resolve ambiguous beans."
