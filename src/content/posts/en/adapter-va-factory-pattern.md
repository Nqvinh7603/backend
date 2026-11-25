---
title: "Adapter and Factory: integrating a payment gateway and picking the right implementation"
description: "Reviewing an Adapter for a payment gateway that takes VND (a cast that drops cents, double for money, int overflow) and rewriting it with Money, a sealed result and currency-aware rounding. Then simple factory vs Factory Method vs Abstract Factory, a Spring bean registry, and two wiring traps: @RequiredArgsConstructor with non-final fields, injecting by a parent class."
date: 2026-11-18
area: oop-design
level: mid
kind: concept
series: backend-advanced
tags: [adapter-pattern, abstract-factory, money-rounding, lombok, spring-dependency-injection]
---

> **Design patterns through refactoring** series: [1. Strategy](/en/posts/design-pattern-qua-refactor) · [2. Template Method and composition](/en/posts/template-method-va-composition) · [3. Observer and Spring events](/en/posts/observer-pattern-va-spring-event) · **4. Adapter and Factory**

When you integrate with the outside world, **Adapter** keeps a third-party SDK's details out of your business code, and **Factory** creates or picks the right implementation. This post reviews a USD-to-VND adapter with four bugs in one line and a misnamed "factory" that is never injected, then rewrites both (JDK 21, Lombok 1.18.42). Read [IoC and Dependency Injection](/en/posts/ioc-va-dependency-injection) and [part 2: Template Method](/en/posts/template-method-va-composition) first.

:::summary
- An adapter **translates the third party's whole vocabulary**: types, units, error codes, exceptions.
- `(int) amount * 26000` casts before multiplying: 0.99 USD becomes 0 dong.
- Money is a `BigDecimal` from a string or a `long` in minor units; convert once.
- Simple factory picks via `switch`, Factory Method lets the subclass pick, Abstract Factory makes a family.
- The #1 trap: `@RequiredArgsConstructor` only injects `final` fields; forget it and the first request NPEs.
- A timeout from a payment call is "unknown", not a failure.

**Picture it:** an adapter is a travel plug adapter: device and wall socket stay the same, only the piece in between changes.
:::

**At a glance:**

```mermaid
flowchart LR
  A[Our code] --> AD[Adapter]
  AD -->|"translate types, units, errors"| PG[Payment gateway]
  AD -.-> M["Money: BigDecimal/long"]
  AD -.-> T["Timeout = unknown"]
  F{Which factory?} -->|pick by key| S[Simple factory]
  F -->|subclass decides| FM[Factory Method]
  F -->|matching object family| AF[Abstract Factory]
  F -->|Spring| R[Registry picks bean]
```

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

## 1. Adapter: integrating a payment gateway that takes VND

**Key idea:** an Adapter turns the SDK's interface into the one you need, converting units, money types and error codes along the way.

### 1.1. The repo's v1 and v2

`OrderService` prices in USD, the SDK (which we can't change) expects VND; v1 calls it directly, so a 12 USD purchase is charged 12 dong ("failed integration"). v2 adds a `PaymentGateway` and a `PaymentAdapter` that converts USD to VND; `OrderService` doesn't know the SDK exists.

```java
private int convertToVND(double amount) {
    return (int) amount * 26000; // USD = 26000 VND
}
```

### 1.2. Reviewing the adapter: four bugs in one line

```java
static int buggyConvert(double usd) { return (int) usd * 26000; }

System.out.println("buggy 12.99 USD -> " + buggyConvert(12.99) + " VND");
System.out.println("buggy  0.99 USD -> " + buggyConvert(0.99) + " VND");
System.out.println("buggy 99999 USD -> " + buggyConvert(99_999) + " VND (int overflow)");
System.out.println("double 19.99*26000 = " + (19.99 * 26000) + ", cast to long = " + (long) (19.99 * 26000));
```

```
buggy 12.99 USD -> 312000 VND
buggy  0.99 USD -> 0 VND
buggy 99999 USD -> -1694993296 VND (int overflow)
double 19.99*26000 = 519739.99999999994, cast to long = 519739
```

:::pitfall[(int) amount * 26000 casts before multiplying and drops the cents]{level=mid}
A cast binds tighter than multiplication, so this is `((int) amount) * 26000`: 0.99 USD becomes **0 dong**. `(int) (amount * 26000)` still overflows `int` and truncates instead of rounding.
:::

:::pitfall[double for money: 19.99 × 26000 is 519739.99999999994]{level=mid}
Multiply and truncate and you get 519,739 instead of 519,740. Use a `BigDecimal` built from a **string** (`new BigDecimal("19.99")`, not `new BigDecimal(19.99)`) or a `long` in minor units, rounded with `setScale` and an agreed `RoundingMode`.
:::

| Design flaw | Consequence |
| --- | --- |
| Rate 26,000 hard-coded | Code change whenever the rate moves |
| The adapter `new`s the SDK, `OrderServiceV2` `new`s the adapter | Neither can be replaced in tests |
| Returns the SDK's raw result string | Third-party details leak into our code |

::::deep[The numbers behind the conversion bugs]
- 12.99 USD is cast to 12, so the customer pays 25,740 VND too little.
- `int` overflows at around 82,600 USD: 99,999 USD comes out negative.
- `double` stores binary fractions, so 19.99 isn't exact. One dong off per transaction is a reconciliation mismatch.
- Minor units are cents, dong. Conversion tests need fractional amounts, amounts below 1, and large amounts.
::::

### 1.3. Adapter done right

Money is `Money` (amount + currency code), results are `Paid`/`Declined` instead of `"00"`/`"51"`, and the rate comes from an injected `FxRates`.

```java
// adaptee: the third-party SDK
static final class LocalPayClient {
    /** Amount in VND (whole dong). Returns "00" on success, other codes on failure. */
    String charge(long amountVnd, String orderRef) {

        if (amountVnd > 50_000_000) return "51";             // insufficient funds
        return "00";
    }
}

// port: what the application wants to talk to
record Money(BigDecimal amount, Currency currency) {
    Money {
        if (amount.scale() > currency.getDefaultFractionDigits())
            throw new IllegalArgumentException("too many decimals for " + currency + ": " + amount);
    }
    static Money of(String amount, String code) { return new Money(new BigDecimal(amount), Currency.getInstance(code)); }
}

sealed interface PaymentResult permits Paid, Declined {}
record Paid(String orderRef, Money charged) implements PaymentResult {}
record Declined(String orderRef, String reason) implements PaymentResult {}

interface PaymentGateway { PaymentResult pay(String orderRef, Money amount); }
interface FxRates { BigDecimal rate(Currency from, Currency to); }

// adapter
static final class LocalPayAdapter implements PaymentGateway {
    private static final Currency VND = Currency.getInstance("VND");
    private static final Map<String, String> REASONS = Map.of("51", "INSUFFICIENT_FUNDS", "24", "CANCELLED_BY_USER");
    private final LocalPayClient client;
    private final FxRates fx;

    LocalPayAdapter(LocalPayClient client, FxRates fx) { this.client = client; this.fx = fx; }

    @Override
    public PaymentResult pay(String orderRef, Money amount) {
        Money vnd = toVnd(amount);
        String code = client.charge(vnd.amount().longValueExact(), orderRef);
        return "00".equals(code)
                ? new Paid(orderRef, vnd)
                : new Declined(orderRef, REASONS.getOrDefault(code, "UNKNOWN_" + code));
    }

    private Money toVnd(Money m) {
        if (m.currency().equals(VND)) return m;
        BigDecimal converted = m.amount()
                .multiply(fx.rate(m.currency(), VND))
                .setScale(VND.getDefaultFractionDigits(), RoundingMode.HALF_UP);
        return new Money(converted, VND);
    }
}
```

::::deep[Output with a fake rate, and the switch over the sealed result]
With a fake rate of 26,000.50 for the demo:

```
Paid[orderRef=ORD-1, charged=Money[amount=337746, currency=VND]]
Paid[orderRef=ORD-2, charged=Money[amount=519750, currency=VND]]
Declined[orderRef=ORD-3, reason=INSUFFICIENT_FUNDS]
Paid[orderRef=ORD-4, charged=Money[amount=150000, currency=VND]]
rejected: too many decimals for VND: 1.5
declined: INSUFFICIENT_FUNDS
```

The last line comes from a `switch` on `PaymentResult`. Because the interface is `sealed` (only the classes in `permits` may implement it), the switch needs no `default` and the compiler insists every result is handled. Add `Pending` to `permits` and forget a call site, and it's a compile error.
::::

:::til[Currency.getDefaultFractionDigits tells you how many decimals a currency has]{level=junior}
ISO 4217: VND 0, JPY 0, USD 2, BHD 3. Use it to validate input (`1.5 VND` is bad data) and to round, instead of `setScale(2)`.
:::

:::tradeoff[Rounding during currency conversion: who absorbs the fraction]{level=senior}
| Mode | Fits | Trait |
| --- | --- | --- |
| **HALF_UP** | Display, charging | Biased upwards over many lines |
| **HALF_EVEN** (banker's rounding) | Accounting, aggregate reports | No average bias |
| **DOWN/FLOOR** | Never charge more than agreed | The business absorbs the fraction |

More important: convert **once**, and store the original amount, the converted amount, the rate and when it was fetched on the transaction.
:::

::::deep[Gateway conventions and refunds]
- HALF_EVEN sends ties to the even digit. `java.util.Currency` knows each code's decimals; BHD is the Bahraini dinar.
- A gateway may have its own convention (some expect amounts multiplied by 100 even for VND); the adapter is where that convention lives.
- HALF_UP is what users expect.
- Recomputing a refund at today's rate is a classic source of mismatches.
- The clean code post (linked below) covers testing that boundary without over-mocking and translating the SDK's exceptions right there.
::::

### 1.4. How Adapter differs from Facade, Decorator and an anti-corruption layer

| Pattern | Interface vs what it wraps | Purpose |
| --- | --- | --- |
| Adapter | **different** | make two mismatched interfaces work together |
| Facade | **simpler** | hide a subsystem's complexity |
| Decorator | **identical** | add behaviour (logging, retry, cache) |
| Proxy | **identical** | control access (lazy loading, security, remoting, transactions) |
| Anti-corruption layer | adapters + translators at the boundary | keep your bounded context's model from being "infected" |

::::deep[Object adapter or class adapter]
An **object adapter** holds the adaptee as a field (as above). A **class adapter** extends the adaptee and implements the target. Java allows one superclass, and extending an SDK couples you to everything you don't use, so you almost always want an object adapter.
::::

Wrapping an SDK behind your own interface is the boundary rule from [Clean code: error handling, boundaries and refactoring](/en/posts/clean-code-loi-boundary-va-refactor).

## 2. Factory: three different things called "factory"

**Key idea:** "factory" names three different things; in Spring the container already created the beans, so your code usually only needs to **pick**.

The `BookingFactory` in [part 2](/en/posts/template-method-va-composition) carries the comment "Abstract Factory" but just picks one of three existing services by listing type.

| | Simple factory | Factory Method | Abstract Factory |
| --- | --- | --- | --- |
| Shape | `switch` or lookup | abstract method, subclasses implement | interface with several creation methods |
| Produces | one object of several kinds | one object, subclass picks the kind | a **family** of matching objects |
| Mechanism | condition, lookup | inheritance | composition |
| Example | booking service by listing type | email/SMS `ReceiptSender` | a gateway's URL builder + verifier |

### 2.1. Simple factory: a function that picks an implementation

Not a GoF pattern, but the one you meet most; good enough with few types in one module.

```java
static BookingHandler simpleFactory(ListingType type, BookingHandler apartment, BookingHandler villa, BookingHandler base) {
    return switch (type) {             // no default: adding a constant breaks the build here
        case APARTMENT -> apartment;
        case VILLA -> villa;
        case HOMESTAY -> base;
    };
}
```

:::pitfall[A default branch in a switch on an enum hides new types]{level=mid}
The sample reads `case APARTMENT -> ...; case VILLA -> ...; default -> baseBookingService;`: add `RESORT` and resorts silently take the default path. Drop the `default`: a switch expression over an enum (Java 14+) fails with `the switch expression does not cover all possible input values`. Keep `default` only as a documented business decision.
:::

### 2.2. Registry: a simple factory that Spring wires for you

Each bean declares its `type()`, you inject the whole list and build a lookup table; a missing or duplicate handler fails at startup (fail fast).

```java
static final class BookingHandlerRegistry {
    private final Map<ListingType, BookingHandler> byType = new EnumMap<>(ListingType.class);

    BookingHandlerRegistry(List<BookingHandler> handlers) {     // Spring injects every BookingHandler bean
        for (BookingHandler h : handlers) {
            BookingHandler previous = byType.putIfAbsent(h.type(), h);
            if (previous != null) throw new IllegalStateException("two handlers for " + h.type());
        }
        EnumSet<ListingType> missing = EnumSet.complementOf(EnumSet.copyOf(byType.keySet()));
        if (!missing.isEmpty()) throw new IllegalStateException("no handler for " + missing);
    }

    BookingHandler forType(ListingType t) { return byType.get(t); }
}
```

```
APARTMENT booking for homestay 8
startup: no handler for [HOMESTAY]
startup: two handlers for VILLA
```

:::tradeoff[A switch-based simple factory or a Map registry from type to bean]{level=mid}
| | Switch expression on an enum | Registry from `List<Handler>` |
| --- | --- | --- |
| Gain | Every choice in one place, compiler-checked coverage | New type = new bean; misconfiguration fails at startup |
| Cost | Factory injects every implementation and changes per type | Finding who handles type X means searching `type()` |
| Fits | Under five types that rarely change | Many types, many teams, implementations in other modules |
:::

### 2.3. Factory Method: the subclass decides what to create

An abstract method returns an object and **the subclass** picks the concrete class; really a Template Method whose step is "create an object".

```java
interface Receipt { String render(String bookingId); }

static abstract class ReceiptSender {
    protected abstract Receipt createReceipt();               // the factory method
    final String send(String bookingId) { return "sent: " + createReceipt().render(bookingId); }
}
static final class EmailReceiptSender extends ReceiptSender {
    protected Receipt createReceipt() { return id -> "<html>booking " + id + "</html>"; }
}
static final class SmsReceiptSender extends ReceiptSender {
    protected Receipt createReceipt() { return id -> "Booking " + id + " confirmed"; }
}
```

```
sent: <html>booking B-42</html>
sent: Booking B-42 confirmed
```

### 2.4. Abstract Factory: a family of objects that must match

Each gateway needs a URL builder and a callback verifier using **the same** algorithm and secret; a `PaymentProvider` returning both makes mixing gateways A and B impossible.

::::deep[PaymentProvider code with HMAC and constant-time comparison]
```java
interface PaymentUrlBuilder { String build(String orderRef, long amount); }
interface CallbackVerifier { boolean verify(String query, String signature); }
interface PaymentProvider {                                   // the abstract factory
    PaymentUrlBuilder urlBuilder();
    CallbackVerifier callbackVerifier();
}

record HmacProvider(String name, String algorithm, String secret) implements PaymentProvider {
    public PaymentUrlBuilder urlBuilder() {
        return (ref, amount) -> {
            String query = "amount=" + amount + "&ref=" + ref;
            return "https://pay." + name + ".example/?" + query + "&sig=" + hmacHex(algorithm, secret, query);
        };
    }
    public CallbackVerifier callbackVerifier() {
        return (query, sig) -> MessageDigest.isEqual(          // constant-time compare
                hmacHex(algorithm, secret, query).getBytes(StandardCharsets.US_ASCII),
                sig.getBytes(StandardCharsets.US_ASCII));
    }
}
```

```
url length 186, verify own callback = true
verify with another provider's verifier = false
verify tampered amount = false
```

`MessageDigest.isEqual` compares every byte no matter where they differ. `String.equals` stops at the first differing byte, so an attacker could measure response times to guess the signature byte by byte (a timing attack).
::::

:::pitfall[Calling a simple factory an Abstract Factory sends readers looking for a family that doesn't exist]{level=mid}
`BookingFactory` just picks an existing bean; clearer names are `BookingServiceSelector` or `BookingHandlerRegistry`.
:::

### 2.5. Spring is already a factory, and the @RequiredArgsConstructor trap

The container creates beans, decides scope and wires dependencies; your code only **picks** a bean or creates objects from runtime data (`ObjectProvider<T>`, a factory bean taking arguments). In the v2 booking flow, `BookingV2Controller`, `BookingFactory` and `BaseBookingService` carry `@RequiredArgsConstructor`, but their dependency fields (all or most) are **not `final`**:

```java
@Service
@RequiredArgsConstructor
public class BookingFactory {   // Abstract Factory
    private final VillaBookingService villaBookingService;
    private HomestayService homestayService;
    private BaseBookingService baseBookingService;
    private ApartmentBookingService apartmentBookingService;
```

::::deep[Lombok 1.18.42 experiment: the generated constructor and the NPE]
I wrote two trimmed-down classes with the same kind of declarations (one with a `final` field and a plain field, one with no `final` field at all), compiled them with Lombok 1.18.42 and printed the constructors via reflection:

```
BookingFactory constructor params: [class Probe$PricingService]
BaseBookingService constructor params: []
```

Lombok only puts `final` fields (and uninitialised `@NonNull` fields) into the constructor. Plain fields aren't injected, stay `null`, and the bug only shows up when a method runs:

```
NPE: Cannot invoke "FactoryDemo$PricingService.price(long)" because "this.pricingService" is null
```
::::

:::pitfall[@RequiredArgsConstructor only injects final fields]{level=mid}
Forget `final` and the field isn't in the constructor, stays `null`, the app still starts, and a `NullPointerException` hits the first request. Always declare dependencies as `private final`.
:::

:::pitfall[Injecting by a parent class whose subclasses are also beans relies on parameter names]{level=senior}
With the `final`s fixed, the factory injects `BaseBookingService` **by type**, and `ApartmentBookingService`, `VillaBookingService` match too. Spring tries `@Primary`, `@Qualifier`, then the **parameter name** against bean names (`baseBookingService`), which needs `-parameters`. Don't let wiring depend on variable names: inject by interface into a registry (section 2.2) or add `@Qualifier`.
:::

::::deep[Guarding against wiring traps, and the -parameters flag]
- Turn on the IDE inspection or an ArchUnit rule "fields in a `@Service` must be final".
- Have at least one context-starting test (`@SpringBootTest` or a slice test) that calls through each main endpoint.

Spring Framework 6.1 dropped reading parameter names from debug info. Spring Boot's Maven/Gradle plugins turn `-parameters` on for you, but a module built some other way gets `NoUniqueBeanDefinitionException` because three beans match the type.
::::

### 2.6. Three concepts that get mixed up: Dependency Inversion, IoC, DI

| Concept | Meaning | Example |
| --- | --- | --- |
| **Dependency Inversion** (the D in SOLID) | Depend on interfaces, not concrete classes | `PaymentGateway`, not `LocalPayClient` |
| **Inversion of Control** | The framework calls your code | Template Method ([part 2](/en/posts/template-method-va-composition)), Spring |
| **Dependency Injection** | The container assembles beans and hands them to you | The Spring container |

::::deep[Two memorable pictures: pizza and a bike]
- The adapter in section 1 exists to keep the Dependency Inversion direction. IoC is "don't call us, we'll call you": Template Method is IoC at the level of one class, Spring at the level of the whole application.
- Apply Dependency Inversion to a whole codebase: the `PaymentGateway` interface lives in the business core, the VNPay adapter sits at the edge, depending inward. [Codebase architecture: layered, hexagonal, clean](/en/posts/kien-truc-layered-hexagonal-clean).
- **Dependency Inversion**: a boss wants pizza. Without inversion, the boss depends directly on each concrete pizza (meat, vegan, cheese). With inversion, the boss depends only on "the pizza staff" (an interface), and the concrete pizzas implement it.
- **Dependency Injection**: building a bike yourself means buying each part from a different shop and assembling it, which is painful. With DI you tell a factory (the IoC container) which bike you want, it assembles it (a bean) and delivers it to you.
::::

Applied to a whole codebase it becomes [hexagonal or clean architecture](/en/posts/kien-truc-layered-hexagonal-clean); the container and scopes are in [IoC and Dependency Injection](/en/posts/ioc-va-dependency-injection).

## Exercises

### Exercise 1: An adapter for an SDK that throws, where a timeout isn't a failure

**Task:** an e-wallet SDK has `debit(account, amount, idempotencyKey)` returning a transaction id, throwing `WalletDeclinedException` when declined and `IOException` (including `SocketTimeoutException`) on network trouble. Write an adapter to your own port with explicit results, and handle the timeout correctly.

::::deep[Solution to Exercise 1: an Unknown result for timeouts]
```java
sealed interface ChargeResult permits Charged, Rejected, Unknown {}
record Charged(String providerTxId) implements ChargeResult {}
record Rejected(String reason) implements ChargeResult {}
/** Neither success nor failure: reconcile later with the same key, never retry with a new one. */
record Unknown(String idempotencyKey, String cause) implements ChargeResult {}

static final class WalletAdapter implements ChargePort {
    private final WalletSdk sdk;
    WalletAdapter(WalletSdk sdk) { this.sdk = sdk; }

    @Override
    public ChargeResult charge(String account, long amountVnd, String key) {
        try {
            return new Charged(sdk.debit(account, amountVnd, key));
        } catch (WalletDeclinedException e) {
            return new Rejected(e.getMessage());
        } catch (SocketTimeoutException e) {
            return new Unknown(key, "timeout");
        } catch (IOException e) {
            return new Unknown(key, e.getClass().getSimpleName());
        }
        // IllegalArgumentException is a bug in our code: let it propagate
    }
}
```

```
ACC-1: mark order PAID (TX-1)
LOCKED-2: mark order PAYMENT_FAILED (ACCOUNT_LOCKED)
ACC-3: mark order PAYMENT_PENDING, schedule status query for order-ACC-3
ACC-4: bug, propagated: amount must be positive
```

When reading the response times out, the wallet may **already** have debited the money. Treat it as a failure and let the customer retry with a new key, and you charge twice; treat it as success and you ship unpaid goods. The right state is "unknown": keep the order in `PAYMENT_PENDING`, query the status with the same idempotency key (a dedup key: resending it never charges twice), or wait for the callback. Programming errors (`IllegalArgumentException`) aren't translated into business results, because hiding them hides bugs.
::::

### Exercise 2: Add a gateway to the Abstract Factory

**Task:** add a third gateway that signs with HMAC-SHA256 and uses a different signature parameter name. What do you change?

::::deep[Solution to Exercise 2]
Add a new `PaymentProvider` implementation (in the demo it's just `new HmacProvider("otherpay", "HmacSHA256", secret)`; a gateway with a different format gets its own class implementing both methods). The payment code doesn't change because it only receives a `PaymentProvider`. Combine it with the registry from section 2.2 (keyed by gateway code) to pick a provider per order. The secret comes from a secret manager, not from code or an `application.yml` in git.
::::

## Remember

- [ ] `(int) amount * 26000` casts before multiplying; money is a `BigDecimal` from a string.
- [ ] An adapter translates types, units, error codes, exceptions; a timeout is "unknown".
- [ ] Round by `Currency`, convert once, store the rate on the transaction.
- [ ] Simple factory, Factory Method, Abstract Factory: pick, subclass picks, a family.
- [ ] Few types: switch without `default`; many types: a bean registry.
- [ ] Dependencies are always `private final`; don't inject by a parent class.

## Useful phrases for interviews

- "The adapter translates the provider's codes, units and exceptions into our own types, so nothing leaks into the domain."
- "A timeout from a payment call is an unknown outcome, not a failure; we reconcile with the same idempotency key."
- "We store the original amount, the converted amount and the rate on the transaction."
- "That class is a simple factory, not an abstract factory; it just picks one of the existing beans."
- "An abstract factory guarantees the URL builder and the verifier come from the same provider."
- "With Lombok's RequiredArgsConstructor, a dependency that isn't final simply never gets injected."
- "I'd rather inject a registry by interface than rely on parameter names to resolve ambiguous beans."
