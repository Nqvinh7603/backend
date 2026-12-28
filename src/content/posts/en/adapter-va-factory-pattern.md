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
### What the Adapter pattern is
An **Adapter** is a class in the middle that turns an outside SDK's interface into the one our code needs. Neither side changes.

```mermaid
flowchart TD
  O["OrderService"] --> P["PaymentGateway (port)"]
  P --> A["LocalPayAdapter"]
  A -->|"convert units, map error codes"| S["SDK that takes VND"]
```

### Adapter converts money types, error codes and exceptions
Besides method names, it converts everything below, so the rest of the code doesn't depend on the SDK.

| The SDK uses | Our code uses |
| --- | --- |
| `long` VND, `double` | `Money(BigDecimal, Currency)` |
| codes `"00"`, `"51"` | `Paid`, `Declined` (sealed) |
| `SocketTimeoutException` | `Unknown` (outcome not known) |

### Use BigDecimal for money, never double
`(int) amount * 26000` casts before it multiplies, so the cents are lost. A 0.99 USD order becomes 0 VND, and 99,999 USD overflows `int` and turns negative.

```java
// wrong: 19.99 * 26000 = 519739.99999999994
BigDecimal vnd = new BigDecimal("19.99")
    .multiply(rate)
    .setScale(VND.getDefaultFractionDigits(),
              RoundingMode.HALF_UP);
```

### Simple factory, Factory Method and Abstract Factory
A **simple factory** picks an existing object. A **Factory Method** lets a subclass decide what to create, and an **Abstract Factory** creates a whole set that belongs together.

| Kind | Example |
| --- | --- |
| Simple factory | pick a handler by listing type |
| Factory Method | `ReceiptSender` sends email or SMS |
| Abstract Factory | URL builder and signature verifier of one gateway |

### Picking a Spring bean with a switch or a registry
Spring has already created the beans, so code only picks one. Use a `switch` below five types and a registry taking `List<BookingHandler>` above that.

- A `switch` without `default` won't compile if a type is missed
- With a registry, a missing or duplicate handler stops startup
- A new type only takes a new bean

### Remember
- Round the amount once and store the rate on the transaction.
- Build `BigDecimal` from a string, never from a `double`.
- Keep the SDK in a field of the adapter; don't extend it.
- Adapter changes the interface; Decorator keeps it and adds behaviour.
### Interview points
- What if a payment call times out? → Return `Unknown`, then ask again with the same reference.
- How do Factory Method and Abstract Factory differ? → One creates one object, the other a whole set.
- Should the handler `switch` have a `default`? → No, so a missed type fails to compile.
### Common mistakes
- Using `@RequiredArgsConstructor` with a non-`final` field, which stays `null` and causes an NPE.
- Retrying after a timeout with a new reference, which charges twice.
- Naming a class Abstract Factory when it only picks a bean.
::::

`OrderService` works in USD, and the payment gateway's SDK only takes VND as a `long`. Whoever wrote the glue took a rate of 26,000 and typed one line:

```java
long vnd = (int) amount * 26000;
```

A 12.99 USD order charges 312,000 VND, which is 25,740 short. A 0.99 USD order charges 0. A 99,999 USD order comes out negative. The `(int)` applies before the multiplication, so the cents are gone from the start, and then two `int`s multiplied together overflow. All three cases compile, run without an error, and get noticed by accounting.

## Adapter converts the SDK's money types and error codes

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

## A payment timeout must return Unknown

The `catch` branch returning `Unknown` is the first thing I look at when reviewing a payment adapter. A timeout only means you haven't heard the answer. The gateway may have charged the card already. Report "failed" and the customer clicks pay again, the system creates a new reference, and they pay twice.

With `Unknown`, the order sits in `PAYMENT_PENDING`. A job asks the gateway again using the same `ref`, or waits for the gateway to call back. How to ask again safely is covered in [the question on timeouts in external calls](https://steelreed.com/en/interview/microservices/idempotency-key-external-call-timeout/).

## Picking a handler in Spring with a switch or a registry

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

Both of these only pick an object that already exists, and the proper name for that is a simple factory. A Factory Method has an abstract method that lets a subclass decide what to create. An Abstract Factory creates a whole set that must belong together, for example the URL builder and the signature verifier of one gateway, since they share a secret. If you find a class called Abstract Factory that returns a single bean, rename it so the next reader isn't misled.

## Exercises

### Exercise 1: Find the exception handling bug in a wallet adapter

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

`catch (Exception e)` also hides programming errors, such as `IllegalArgumentException` for a negative amount. Catch only `IOException` and let programming errors propagate.

Test: a fake SDK records the debit and then throws `SocketTimeoutException`. Assert that the result is `Unknown` and that there is no second debit.
::::

### Exercise 2: Find the NullPointerException in `BookingFactory`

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
Lombok's `@RequiredArgsConstructor` only puts `final` fields in the constructor. `homestayService` and `baseBookingService` aren't `final`, so they stay `null`. The app starts normally and only throws the NPE on a request.

Adding `final` uncovers the next bug: the subclasses of `BaseBookingService` are beans too, several beans match one type, and Spring has to guess from the parameter name. Don't let injection depend on variable names. Inject `List<BookingHandler>` into a registry as in the post. How Spring finds beans by type is in [IoC and Dependency Injection](https://steelreed.com/en/posts/ioc-va-dependency-injection/).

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
