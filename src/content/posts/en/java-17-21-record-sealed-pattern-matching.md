---
title: "Java 17, 21 and 25 for backend developers: records, sealed types, pattern matching and what is worth upgrading for"
description: "Why Java 8-style code running on a new JDK still ships 'forgot the new status' bugs; records as DTOs with Jackson (and why not as JPA entities), sealed interfaces, pattern switches without default, what Java 25 LTS adds, an upgrade plan to Spring Boot 4 and how to review AI-written modern Java."
date: 2026-11-18
area: java-core
level: mid
kind: concept
series: backend-fundamentals
tags: [java-21, record, sealed-class, pattern-matching, java-migration]
---

:::summary
```mermaid
flowchart LR
  J8["8: lambdas, streams"] --> J17["17: records, sealed"]
  J17 --> J21["21: switch patterns, virtual threads"]
  J21 --> J25["25: flexible constructors, scoped values"]
  J25 --> DOM["sealed + records + switch without default"]
```

- LTS releases are 8, 11, 17, 21, 25 (September 2025); Spring Boot 4 needs **Java 17+**, virtual threads need 21.
- **Records** are for DTOs and value objects; shallowly immutable, and **not** JPA entities.
- **Sealed** + a pattern switch without `default`: a new subtype is a **compile error**, not a production bug.
- Java 25 adds flexible constructor bodies, compact source files, scoped values; since JDK 24 `synchronized` no longer pins virtual threads.
- Polymorphic JSON still needs `@JsonTypeInfo`; Jackson 3 (Spring Boot 4) reads `permits`, a top-level `List` still drops `type`.

**Read on if:** your team still writes 60-line POJOs and `if instanceof` chains, you're planning a Java or Spring Boot upgrade, or you're about to review an AI-written "modernisation" PR.
:::

::::sheet
### What changed from Java 8 to 25
Spring Boot 3 and 4 both need **Java 17+**; virtual threads need **21**; Java 25 is the latest LTS. The biggest wins are data modelling and safe branching.

```mermaid
flowchart TD
  J8["8: lambdas, streams"] --> J11["11: HttpClient, isBlank, strip"]
  J11 --> J16["16: records, instanceof patterns"]
  J16 --> J17["17: sealed classes, interfaces"]
  J17 --> J21["21: switch patterns, record patterns"]
  J21 --> J25["25: flexible constructors, scoped values"]
  J17 -- "needs 17+" --> SB["Spring Boot 3 and 4"]
  J21 -- "needs 21" --> VT["virtual threads"]
```

### Records: immutable data in one line
A record generates the constructor, accessors, `equals`, `hashCode` and `toString`. Checks and normalisation go in the **compact constructor**, which runs before fields are assigned.

```java
record Money(BigDecimal amount, String currency) {
  Money { // compact constructor
    Objects.requireNonNull(amount, "amount");
    if (amount.signum() < 0)
      throw new IllegalArgumentException("< 0");
    amount = amount.setScale(2); // 1 -> 1.00
  }
}
```

```mermaid
flowchart TD
  N["Money.vnd(1)"] --> Q{"amount null or negative?"}
  Q -- "yes" --> X["throws an exception"]
  Q -- "no" --> S["setScale(2): 1 becomes 1.00"]
  S --> F["field assigned: amount = 1.00"]
  F --> E["equals new Money(1.00, VND): true"]
```

### Where records fit
Immutability is only **shallow**: a `List` component needs `List.copyOf`. Hibernate needs a no-arg constructor and a non-`final` class, so records **can't be entities**.

```mermaid
flowchart TD
  Q1{"Is it a JPA @Entity?"} -- "yes" --> C["regular class"]
  Q1 -- "no" --> Q2{"State changes after creation?"}
  Q2 -- "yes" --> C
  Q2 -- "no" --> R["record: DTO, Money, projection"]
  R -- "has a List component" --> LC["List.copyOf"]
  R -- "user input errors" --> BV["Bean Validation"]
```

### Sealed interfaces: a closed set of subtypes
`sealed ... permits A, B` tells the compiler **only** these types may implement it. Each subtype must be `final` (records already are), `sealed` or `non-sealed`.

```mermaid
flowchart TD
  P["sealed interface PaymentResult"] -- "permits" --> A["Approved: txId, charged"]
  P --> D["Declined: reason, message"]
  P --> R["RequiresAction: redirectUrl"]
  P --> F["Failed: provider, retryable"]
  D -- "reason" --> E["enum DeclineReason"]
```

### Switch patterns without default
A switch over a sealed type is checked for **exhaustiveness**. Add `Refunded` to `permits` and every switch that misses it fails to compile.

```java
int status = switch (r) { // r: PaymentResult
  case Approved a -> 200;
  case Declined d
      when d.reason() == FRAUD_SUSPECTED -> 403;
  case Declined d -> 402; // general case goes last
  case RequiresAction ra -> 202;
  case Failed f -> f.retryable() ? 503 : 502;
}; // no default
```

### Upgrading from 8 to 25
Old syntax still runs; what breaks is **libraries and namespaces**. Upgrade step by step with tests: JDK first, framework next, new features last.

```mermaid
flowchart TD
  A["Java 8"] -- "add JAXB, bump Lombok, Mockito" --> B["run on JDK 17"]
  B -- "fix every deprecation" --> C["Spring Boot 2.7"]
  C -- "javax → jakarta, Hibernate 6" --> D["Spring Boot 3.5"]
  D -- "Jackson 3, Jakarta EE 11" --> D4["Spring Boot 4"]
  D4 -- "adopt gradually" --> E["Java 25: records, sealed, switch"]
```

### Remember
- LTS: 8, 11, 17, 21, 25; Spring Boot 3+ needs 17.
- Records suit DTOs, not JPA entities.
- Sealed + switch without `default`: a missed case won't compile.
- Specific cases (`when`) go before general ones.
### Interview points
- Why can't a record be an entity? → Hibernate needs no-arg constructor, assignable fields, proxies.
- What do sealed types solve? → A closed subtype set the compiler checks.
- Where does 8 → 17 break? → `javax` → `jakarta`, removed Java EE modules, JDK internals.
### Common mistakes
- Adding `default` to a switch on a sealed type, disabling exhaustiveness checks.
- Serialising `List<Result>` directly with `ObjectMapper`, losing the `type` field.
- Keeping `--add-opens` forever instead of upgrading old libraries.
::::

## 1. The real problem

A payment service stores results in a class with a `String status` and five nullable fields. The team adds a `REFUNDED` status; the `if` chain has an `else` that returns "paid". Three weeks later, 37 refunded transactions still show as "paid". Every test is green and the compiler said nothing.

## 2. Why the compiler can't help

**Key idea:** when the set of cases only lives in the author's head (strings, flags, nullable fields), the compiler can't know a branch is missing; declare the set in the type and a missing branch becomes a compile error.

```mermaid
flowchart TD
  A["permits gains Refunded"] --> Q{"switch has a default?"}
  Q -- "no" --> C["compile error, fix it now"]
  Q -- "yes" --> D["Refunded silently hits default"]
```

| How it's modelled | When a new status is added |
| --- | --- |
| `String status` + nullable fields | nobody notices; the `else` branch swallows it |
| `enum` + `switch` with `default` | compiles, the new status hits `default` |
| Closed (sealed) type + switch without `default` | every unhandled place is a compile error |

This isn't Java-specific. Kotlin has `sealed class` and `when`, TypeScript has discriminated unions with a `never` check, Rust has `enum` and an exhaustive `match`. Go has no sum types, so it relies on the `exhaustive` linter.

## 3. Mental model

**Key idea:** pick the tool by the shape of the data: immutable data is a record, a closed set of cases is sealed, an object with a lifecycle is a regular class.

| Tool | Use when | Don't use when |
| --- | --- | --- |
| Record | DTOs, Kafka messages, `@ConfigurationProperties`, value objects (`Money`), projections | JPA `@Entity`, state that changes, class inheritance |
| Enum | every case has the same shape, no per-case data | cases carry different fields |
| Sealed + records | multi-shaped results, domain events, commands | plugin extension points others must implement |
| Switch without `default` | sealed types your service owns | external library types that may gain subtypes |
| Virtual threads (21+) | I/O-bound work, many requests waiting on DB or HTTP | CPU-bound work |

Upgrade in order: JDK → framework → new features, each step a deploy you can roll back.

## 4. In Java

**Key idea:** four kinds of result, each with its own data: sealed + records, mapped to HTTP with a switch that has no `default`.

```java
sealed interface PaymentResult permits Approved, Declined, RequiresAction, Failed {}
record Approved(String txId, Money charged, Instant at) implements PaymentResult {}
record Declined(DeclineReason reason, String message) implements PaymentResult {}
record RequiresAction(String redirectUrl, Instant expiresAt) implements PaymentResult {}   // 3-D Secure
record Failed(String provider, Throwable cause, boolean retryable) implements PaymentResult {}
enum DeclineReason { INSUFFICIENT_FUNDS, CARD_EXPIRED, FRAUD_SUSPECTED }

static HttpReply toHttp(PaymentResult r) {
    return switch (r) {
        case Approved(var tx, var money, var at) -> new HttpReply(200, "paid " + money.amount() + " tx=" + tx);
        case Declined(var reason, var msg) when reason == DeclineReason.FRAUD_SUSPECTED -> new HttpReply(403, "blocked");
        case Declined(var reason, var msg) -> new HttpReply(402, reason + ": " + msg);
        case RequiresAction(var url, var exp) -> new HttpReply(202, "redirect " + url);
        case Failed f when f.retryable() -> new HttpReply(503, "retry later (" + f.provider() + ")");
        case Failed f -> new HttpReply(502, "provider error " + f.provider());
    };   // no default
}
```

Six sample results give 200, 402, 403, 202, 503, 502. Add `record Refunded(String txId)` to `permits` and the build reports `the switch expression does not cover all possible input values` at every switch that misses it. Specific cases (`when`) must come before general ones; `null` still throws `NullPointerException` unless there's a `case null ->`.

Other languages: Kotlin `sealed interface` + `when`; C# records + switch expressions (only a warning on a missing branch); TypeScript unions + `switch` with a `never` check.

::::deep[From Java 8 to 25: features by release]
| Version | Features |
| --- | --- |
| 10 | `var` |
| 11 (LTS) | `HttpClient`, `String.isBlank/strip/lines/repeat` |
| 14 | Switch expressions, helpful NPE messages |
| 15 | Text blocks `"""` |
| 16 | Records, pattern matching for `instanceof`, `Stream.toList()` |
| 17 (LTS) | Sealed classes/interfaces |
| 21 (LTS) | Switch patterns, record patterns, sequenced collections, virtual threads |
| 22 | Unnamed variables and patterns `_` (JEP 456), Foreign Function & Memory API (JEP 454) |
| 23 | Markdown in Javadoc (JEP 467) |
| 24 | `synchronized` no longer pins virtual threads (JEP 491), Stream Gatherers (JEP 485), Security Manager permanently disabled (JEP 486), AOT class loading (JEP 483) |
| 25 (LTS, September 2025) | Flexible constructor bodies (JEP 513), compact source files and instance `main` (JEP 512), `import module` (JEP 511), scoped values (JEP 506), compact object headers (JEP 519) |

- `var`: less repetition of long types like `Map<String, List<Order>>`.
- `HttpClient`: a standard HTTP client, no external library needed for simple calls.
- Switch expressions return a value and don't fall through; NPE logs point at the exact `null`.
- Text blocks: readable SQL and JSON in tests. Records: one-line DTOs; `instanceof` patterns drop manual casts.
- Sealed: a closed subtype set the compiler checks. Java 21: safe domain models; I/O-bound work scales easily.
- Four groups: data modelling (records, sealed), safe branching (switch expressions, pattern matching), conveniences (text blocks, `var`, String, collections), concurrency (virtual threads).
- After 25 came JDK 26 (March 2026) and JDK 27 (September 2026), neither LTS; the next LTS is expected to be 29.
::::

::::deep[Java 25: what's worth using and what is still preview]
```java
// JEP 513: validate arguments before super(...); `this` is not usable before it
class PositiveAmount extends Amount {
    PositiveAmount(long value) {
        if (value <= 0) throw new IllegalArgumentException("value must be > 0");
        super(value);
    }
}

// JEP 506: ScopedValue replaces ThreadLocal for per-request data, a good fit for virtual threads
static final ScopedValue<String> REQUEST_ID = ScopedValue.newInstance();
ScopedValue.where(REQUEST_ID, "req-42").run(() -> handle());   // inside handle(): REQUEST_ID.get()

// JEP 512 + 511: a small script, no class, no public static
import module java.net.http;
void main() { IO.println("hello"); }
```

- **Flexible constructor bodies**: validate or compute arguments before calling `super(...)`, instead of a helper static method.
- **Scoped values**: immutable, live exactly for the `run` scope, no `remove()` as with `ThreadLocal`, cheap with millions of virtual threads.
- **Compact object headers**: enable with `-XX:+UseCompactObjectHeaders`, shrinking headers from 96 to 64 bits; JDK 27 turns them on by default. Details in [the garbage collector post](/en/posts/garbage-collector-g1-zgc-va-oom).
- **JEP 491 (JDK 24)**: a virtual thread blocking inside `synchronized` releases its platform thread, so the advice "replace every `synchronized` with `ReentrantLock`" is no longer needed on 24+; see [ExecutorService and virtual threads](/en/posts/executorservice-va-virtual-thread).
- **Still preview** in 25 (needs `--enable-preview`, keep it out of production): primitive types in patterns (JEP 507), structured concurrency (JEP 505), stable values (JEP 502). They are still preview in JDK 27.
::::

::::deep[Records: rules, DTOs with Jackson and why not entities]
```java
record Money(BigDecimal amount, String currency) {
    Money {
        Objects.requireNonNull(amount, "amount");
        Objects.requireNonNull(currency, "currency");
        if (amount.signum() < 0) throw new IllegalArgumentException("amount must be >= 0");
        if (!currency.matches("[A-Z]{3}")) throw new IllegalArgumentException("currency must be ISO 4217: " + currency);
        amount = amount.setScale(2);              // reassign the parameter; the field gets the normalised value
    }
    static Money vnd(long v) { return new Money(BigDecimal.valueOf(v), "VND"); }
}

Money.vnd(1).equals(new Money(new BigDecimal("1.00"), "VND"));   // true thanks to setScale

record CreateOrderRequest(@JsonProperty("customer_id") String customerId, List<String> skus, int quantity) {
    CreateOrderRequest {
        if (quantity <= 0) throw new IllegalArgumentException("quantity must be > 0");
        skus = List.copyOf(skus);                 // defensive copy, also rejects null elements
    }
}
// {"customer_id":"c-42","skus":["A","B"],"quantity":2} -> CreateOrderRequest[customerId=c-42, skus=[A, B], quantity=2]
// quantity = 0 -> ValueInstantiationException: ... problem: quantity must be > 0
```

- A record is implicitly `final`, its fields are `final`, and it can't `extend` another class. Immutability is only **shallow**: a `List` component needs `List.copyOf`; an array component compares by reference in `equals`, which is almost always a bug.
- The compact constructor doesn't repeat the parameters and runs before the fields are assigned. Records can implement interfaces but can't have instance fields beyond their components.
- Jackson 2.12+ uses the canonical constructor, so records are the default for DTOs.
- A JPA `@Entity` needs a no-arg constructor, assignable fields and a non-`final` class for lazy proxies. Records fit value objects (`Money`, `OrderId`), Spring Data JPA projections (`select new ...` or DTO projections) and `@Embeddable` (Hibernate 6.2+).
- Defensive copies and record basics are in [the immutability, equals/hashCode post](/en/posts/bat-bien-equals-hashcode-va-final).

:::pitfall[Validation errors in a compact constructor reach the client as a generic JSON error]{level=mid}
Throwing `IllegalArgumentException` in a compact constructor makes Spring answer 400 "JSON parse error", and the client can't tell which field is wrong. Use Bean Validation (`@NotBlank`, `@Positive`) for input errors; keep the compact constructor for technical invariants.
:::

I ran this with Jackson 2.19: the compact constructor's exception is wrapped in a `ValueInstantiationException`; in Spring it becomes an `HttpMessageNotReadableException` (400). Bean Validation on the components gives per-field messages, see [DTOs and validation](/en/posts/dto-response-va-validation-rest-spring). The compact constructor guards invariants the object must **never** break (no `null`, normalised scale). Configuration values fit records too; objects with a lifecycle don't.
::::

::::deep[Sealed types and pattern matching: the detailed rules]
`sealed interface X permits A, B, C` tells the compiler "only A, B and C may implement X".

| Rule | Detail |
| --- | --- |
| Subtypes | `final` (records already are), `sealed` (closed further) or `non-sealed` (reopened for anyone to extend) |
| Location | Same module, or same package without modules; in the same file `permits` can be omitted |
| Use for | Multi-shaped results (success, decline, error), domain events, commands; not for library plugins or strategies |

Enums when every value has the same shape, sealed + records when each case carries its own data ([the enum post](/en/posts/enum-va-nested-class)).

```java
if (o instanceof Approved a && a.charged().amount().signum() > 0) { ... }        // Java 16
if (o instanceof Approved(String tx, Money(var amt, var cur), var at)) { ... }   // nested record pattern, Java 21
```

| What's new | Behaviour |
| --- | --- |
| **Dominance** | `case A a` before `case A a when a.x() > 0` is a compile error: "this case label is dominated by a preceding case label" |
| **`null`** | Still throws `NullPointerException` unless there's a `case null ->` |
| **Separate compilation** | A library adds a subtype without you rebuilding: `MatchException` at runtime |
| **`_`** | Preview in 21, final from 22 (JEP 456); on 21 use `var x` and ignore it |

- Patterns take a `when` guard for extra conditions (Java 21). Order matters: an earlier case must not swallow a later one.
- Basic switch expressions (arrows, `yield`) are in [the operators and branching post](/en/posts/toan-tu-va-re-nhanh-java).

The compile error after adding `Refunded`:

```text
Payment.java:28: error: the switch expression does not cover all possible input values
        return switch (r) {
               ^
```

The compiler hands you every place to fix: the "forgot the new status" bug moves from production to build time.

:::tradeoff[`default` in a switch over a sealed type]{level=senior}
| | Result |
| --- | --- |
| **No `default`** | The default for sealed types your service owns; a new subtype is a compile error |
| **With `default`** | A new subtype silently falls into the generic branch, usually wrong business logic |
| Types from an external library | Risk of `MatchException`; catch it at the boundary and log it loudly |
:::
::::

::::deep[Polymorphic JSON with sealed types: Jackson 2 and Jackson 3]
:::pitfall[Polymorphic JSON with sealed types still needs `@JsonTypeInfo`, and a top-level `List` loses the `type` field]{level=senior}
Jackson 2 also needs `@JsonSubTypes`; without it, reading throws `InvalidTypeIdException ... known type ids = []`. Jackson 3 reads `permits` itself but still needs `@JsonTypeInfo`. In both, a top-level `List` loses `type` through type erasure: wrap it in `record Page(List<PaymentResult> items)` or use `om.writerFor(new TypeReference<List<PaymentResult>>() {})`.
:::

```java
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "type")
@JsonSubTypes({                                   // Jackson 2: required; Jackson 3: optional
    @JsonSubTypes.Type(value = Approved.class, name = "APPROVED"),
    @JsonSubTypes.Type(value = Declined.class, name = "DECLINED")})
sealed interface Result permits Approved, Declined {}
record Approved(String txId, long amount) implements Result {}
record Declined(String reason) implements Result {}
```

```text
writeValueAsString(new Approved("tx-1", 1))        -> {"type":"APPROVED","txId":"tx-1","amount":1}
writeValueAsString(new Wrapper(List.of(declined))) -> {"results":[{"type":"DECLINED","reason":"X"}]}
writerFor(TypeReference<List<Result>>)            -> [{"type":"DECLINED","reason":"Y"}]
writeValueAsString(List.of(approved, declined))   -> [{"txId":"tx-1","amount":150000},{"reason":"CARD_EXPIRED"}]
readValue({"type":"REFUNDED"})                    -> InvalidTypeIdException: known type ids = [APPROVED, DECLINED]
```

Compared with Java 8: a `PaymentResult` class with a `status` and five nullable fields, or a chain of `if instanceof`. No `default` means a new subtype is an error everywhere it isn't handled; with external types, don't return a "reasonable" value.

Jackson 2.19 doesn't read `permits` yet, even with `@JsonTypeInfo`. With both annotations, `om.writeValueAsString(List.of(approved, declined))` still produces `[{"txId":...},{"reason":...}]` **without** `type`, because Jackson only sees a `List<Object>`. This bites most when you serialise by hand for Kafka or Redis.

Jackson 3 (used by Spring Boot 4, package `tools.jackson`; the annotations stay in `com.fasterxml.jackson.annotation`) picks up subtypes from `permits` (jackson-databind PR #5025, since 3.0). Re-run with Jackson 3.1.8 and no `@JsonSubTypes`: without `@JsonTypeName` the default type id is the class name including its enclosing class (`"Sealed$Approved"`), so renaming or moving a class breaks clients; add `@JsonTypeName("APPROVED")` on each record and you get `{"type":"APPROVED",...}` and `known type ids = [APPROVED, DECLINED]` again. A top-level `List` still comes out as `[{"txId":"tx-1","amount":1},{"reason":"Y"}]`, with no `type`.

The type name (`"APPROVED"`) is part of the API contract: don't use `Id.CLASS` (it leaks class names, breaks clients when you move a package, and has been a source of deserialization vulnerabilities).
::::

::::deep[Small everyday changes and test code]
| Feature (version) | How to use it |
| --- | --- |
| **Text blocks** (15) | `"""` keeps line breaks and strips common indentation; SQL, JSON in tests; a trailing `\` joins lines |
| **`var`** (10) | Initialised locals when the right-hand side makes the type obvious, e.g. `var byStatus = new HashMap<String, List<Long>>()`; avoid it when the right side is a method with a vague return type |
| **Helpful NPEs** (14, default from 15) | `c.address().city().length()` reports `Cannot invoke "Address.city()" because the return value of "Customer.address()" is null` |
| **Sequenced collections** (21) | `getFirst()`, `getLast()`, `reversed()` instead of `list.get(list.size() - 1)`; for `List`, `LinkedHashSet`, `Deque`; `firstEntry()`, `pollLastEntry()`, `putFirst()` for `LinkedHashMap` |
| **String** (11, 12, 15) | `isBlank`, `strip`, `lines`, `repeat`; `indent`, `transform`; `formatted`. `strip` removes Unicode whitespace too, `trim` doesn't |
| **`HttpClient`** (11) | HTTP/1.1, HTTP/2, sync/async; always set `connectTimeout` and `timeout`; `sendAsync` returns a `CompletableFuture`, `AutoCloseable` since 21; HTTP/3 since JDK 26 (JEP 517). See [timeouts and retries](/en/posts/timeout-retry-va-circuit-breaker) |
| **Virtual threads** (21) | Spring Boot 3.2+: `spring.threads.virtual.enabled=true`; cheap threads for I/O-bound work |

```java
List<String> list = new ArrayList<>(List.of("a", "b", "c"));
list.getFirst() + list.getLast() + " " + list.reversed();        // ac [c, b, a]

LinkedHashMap<String, Integer> lhm = new LinkedHashMap<>();
lhm.put("x", 1); lhm.put("y", 2); lhm.put("z", 3);
lhm.firstEntry(); lhm.reversed();                                  // x=1, {z=3, y=2, x=1}
lhm.putFirst("w", 0); lhm.pollLastEntry();                         // {w=0, x=1, y=2, z=3}, then removes z=3
List.of(1, 2).reversed().add(3);                                   // UnsupportedOperationException: the view is still unmodifiable

"   hi  ".strip();                                // "hi"   (trim() leaves " hi ": em space isn't removed)
"order %s total %,d".formatted("o1", 1500000);                     // order o1 total 1,500,000

String sql = """
    SELECT id, status
    FROM orders
    WHERE customer_id = ? \
    AND status = 'PAID'
    """;                                                           // line 3 joins line 4

// calls a local com.sun.net.httpserver.HttpServer started in the same program
try (HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build()) {
    HttpRequest req = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/health"))
        .timeout(Duration.ofSeconds(3)).header("Accept", "application/json").GET().build();
    HttpResponse<String> resp = client.send(req, HttpResponse.BodyHandlers.ofString());
    // 200 {"status":"UP"} HTTP_1_1
}
```
Run on JDK 21. The local server only speaks HTTP/1.1, so `version()` is `HTTP_1_1`. In Spring Boot you'd normally use `RestClient`/`WebClient`; `HttpClient` fits small libraries, CLIs and tests that shouldn't pull in a dependency.
::::

::::deep[Upgrading 8 → 17 → 21 → 25: what breaks, and Spring Boot 4]
| # | What breaks | Fix |
| --- | --- | --- |
| 1 | Java EE modules removed in 11: JAXB (`javax.xml.bind`), `javax.annotation`, JAX-WS | Add explicit dependencies |
| 2 | JDK internals encapsulated in 16/17: `InaccessibleObjectException` | Upgrade libraries; `--add-opens` is only a stopgap |
| 3 | Spring Boot 3: Java 17, `javax.*` → `jakarta.*`, Hibernate 6 | Go to 2.7 first, fix every deprecation |
| 4 | UTF-8 by default since 18 | Set an explicit charset for file I/O |
| 5 | Since 9 the default is G1 (Java 8 used Parallel GC) | Measure again, drop old JVM flags |
| 6 | Spring Boot 4: Jackson 3 (`tools.jackson`), Jakarta EE 11 | Go to 3.5 first, fix every deprecation |
| 7 | JDK 24 permanently disables the Security Manager | Drop `-Djava.security.manager` and code relying on it |

:::til[Spring Boot 4 keeps the Java 17 baseline]{level=mid}
Spring Boot 4.0 (November 2025) requires Java 17+, Jakarta EE 11 and Jackson 3; 4.2 (November 2026) runs on up to Java 27. Spring Boot 3.5's free support ended in June 2026, so new projects should pick Boot 4 on Java 25.
:::

- Old libraries reflect into `sun.*` or private JDK fields; upgrade Lombok, Mockito, ByteBuddy, Jackson, Maven plugins.
- `javax.persistence`, `javax.validation`, `javax.servlet` move to `jakarta.*`; Hibernate 6 changes some HQL and ID generation. Only after 2.7, move to 3.
- UTF-8: code without an explicit charset changes behaviour if the server used a different one.
- A new GC changes latency and footprint. See [virtual memory and the JVM](/en/posts/bo-nho-ao-page-cache-va-jvm).
- Spring Boot 4 recommends the latest LTS; 17 is the requirement for both current Spring Boot generations.
::::

## 5. Working with AI

**Key idea:** AI turns POJOs into records and `if` chains into switches very quickly; what you must check yourself is entities, `default`, immutability and the JSON contract.

**Hand to AI:** run the OpenRewrite `javax` → `jakarta` recipe, convert DTOs to records, generate exhaustive switches over sealed types, write serialise/deserialise tests for every subtype.

**Check yourself in AI-written code:**

- [ ] No record carries `@Entity`.
- [ ] Switches over your own sealed types have no `default`.
- [ ] `List` and `Map` components get `List.copyOf`/`Map.copyOf` in the compact constructor; no array components.
- [ ] `@JsonTypeInfo` uses `Id.NAME` with fixed type names, not `Id.CLASS`; there's a JSON test per subtype.
- [ ] No `--enable-preview` in production.
- [ ] `--release` in the build matches the production JDK; no "temporary" `--add-opens` older than a sprint.
- [ ] The PR doesn't bundle a JDK change, a framework change and a refactor to records.

**Sample prompt:**

```text
Here is the payment package (Java 11, Spring Boot 2.7). Target: Java 25, Spring Boot 4.
1. List classes that should become records and classes that must stay as they are (entities, mutable state), with reasons.
2. Propose sealed interfaces for multi-shaped results; point out every switch/if that will change.
3. List JSON changes: type names, @JsonTypeInfo, places that serialise a top-level List.
4. Split the work into PRs that deploy and roll back independently.
Don't change code until I agree with the lists above.
```

## 6. Exercises for the AI era

**Key idea:** practise judgment: review an AI refactor, choose an upgrade plan, read an incident after a library upgrade.

### Exercise 1: Review the AI's `Discount` refactor

The old code has a `Discount` class with a `String type` (`"PERCENT"`, `"FIXED"`, `"BUY_X_GET_Y"`, `"NONE"`) and four nullable fields, branching with an `if (type.equals(...))` chain. AI rewrote it with sealed + records, described as "safe, no behaviour change". Find the bugs and name a test that proves them.

```java
sealed interface Discount permits Percentage, FixedAmount, BuyXGetY, NoDiscount {}
record Percentage(int pct) implements Discount {}
static long total(Line line, Discount d) {
    long gross = line.unitPrice() * line.qty();
    return switch (d) {
        case Percentage(int pct) -> gross * (100 - pct) / 100;
        case FixedAmount(long amount) -> gross - amount;
        default -> gross;                         // "to be safe"
    };
}
```

::::deep[Solution 1: drop the default, validate where objects are created]
Three bugs:

- `default -> gross` swallows `BuyXGetY`: a customer buying 5 under a 2+1 deal pays the full 500,000 instead of 400,000. Test: a 100,000 × 5 line with `BuyXGetY(2, 1)` must give 400,000. Drop `default` and the compiler forces every branch.
- `Percentage` doesn't validate: `pct = 150` gives a negative price. Validate in the compact constructor.
- `gross - amount` can go negative: it needs `Math.max(0, ...)`.

```java
sealed interface Discount permits Percentage, FixedAmount, BuyXGetY, NoDiscount {}
record Percentage(int pct) implements Discount {
    Percentage { if (pct < 1 || pct > 90) throw new IllegalArgumentException("pct must be 1..90"); }
}
record FixedAmount(long amount) implements Discount {
    FixedAmount { if (amount <= 0) throw new IllegalArgumentException("amount must be > 0"); }
}
record BuyXGetY(int buy, int free) implements Discount {
    BuyXGetY { if (buy < 1 || free < 1) throw new IllegalArgumentException("buy and free must be >= 1"); }
}
enum NoDiscount implements Discount { INSTANCE }             // an enum can be a sealed subtype too

static long total(Line line, Discount d) {
    long gross = line.unitPrice() * line.qty();
    return switch (d) {
        case Percentage(int pct) -> gross * (100 - pct) / 100;
        case FixedAmount(long amount) -> Math.max(0, gross - amount);
        case BuyXGetY(int buy, int free) -> {
            int group = buy + free;
            int paidUnits = line.qty() / group * buy + Math.min(line.qty() % group, buy);
            yield paidUnits * line.unitPrice();
        }
        case NoDiscount n -> gross;
    };
}
```

```text
Percentage[pct=10] -> 450000
FixedAmount[amount=600000] -> 0
BuyXGetY[buy=2, free=1] -> 400000
INSTANCE -> 500000
```
Validation lives where the object is created, so a "PERCENT with a null pct" state can no longer exist; `Math.max(0, ...)` blocks negative prices; money uses `BigDecimal` or the smallest unit as a `long`, as here.
::::

### Exercise 2: Choose an upgrade plan

An order service runs Java 11, Spring Boot 2.5, Hibernate 5, and uses JAXB to read partner XML files. AI offers two plans: (A) one big PR to Java 25 + Spring Boot 4 + DTOs as records, "saves a month"; (B) five steps, one deploy each. Choose, explain, and say when steps can be merged.

::::deep[Solution 2: five steps, one deploy each]
Choose **(B)**. Plan A mixes three sources of failure (JDK, framework, refactor); when latency rises or JSON changes, you can't tell which step caused it or roll it back on its own.

1. **Build and run on JDK 25, still targeting 11**: upgrade Maven plugins, Lombok, Mockito; watch GC and latency against the baseline.
2. **Spring Boot 2.5 → 2.7**: fix every deprecation (`WebSecurityConfigurerAdapter` → a `SecurityFilterChain` bean), use `spring-boot-properties-migrator` to spot renamed properties.
3. **Spring Boot 3.5**: `javax.*` → `jakarta.*` (OpenRewrite has a recipe), JAXB to `jakarta.xml.bind`, check Hibernate 6 queries. Integration tests against a real DB ([Testcontainers](/en/posts/test-spring-boot-slice-va-testcontainers)) are the main safety net.
4. **Spring Boot 4**: Jackson 3, Jakarta EE 11; test the JSON of every public API. Set `release` = 25 once you're sure you won't go back to an older JDK.
5. **Adopt new features gradually**: new DTOs as records, multi-shaped results as sealed types; turn on virtual threads after measuring.

Each step can be rolled back on its own. Don't bundle "change JDK + change framework + refactor to records" into one PR. Steps 1 and 2 can be merged when the service is small, integration tests cover it well and you deploy with a canary.
::::

### Exercise 3: Read an incident

After the BOM bumps the `payments-api` library from 2.3 to 2.4 (a dependency change only, the prebuilt `checkout-core` module is not rebuilt), 0.4% of checkout requests return 500. The log shows `java.lang.MatchException` in `CheckoutMapper.toHttp`, with `Refunded[txId=...]`. Diagnose, say what you do in the next 15 minutes, and how you fix the root cause.

::::deep[Solution 3]
- Diagnosis: `payments-api` 2.4 added `Refunded` to `permits`. `checkout-core` was compiled against 2.3, so its switch has no `Refunded` branch; the JVM throws `MatchException` when it meets the new subtype at runtime.
- Next 15 minutes: pin `payments-api` back to 2.3 in the BOM and redeploy, or roll back the deploy.
- Root fix: rebuild `checkout-core` against 2.4 so the compiler lists every switch that misses a branch, then add the `Refunded` branch. For sealed types from external libraries, catch `MatchException` at the boundary and log it loudly; in CI, rebuild every module when a library containing sealed types changes version.
::::

## Remember

- [ ] LTS 8, 11, 17, 21, 25; Spring Boot 4 needs 17, new projects pick Java 25.
- [ ] Records: normalise in the compact constructor, `List.copyOf`; DTOs yes, JPA entities no.
- [ ] Sealed + records + a switch without `default`: a new case is a compile error.
- [ ] Specific cases (`when`) before general ones; `null` needs `case null ->`.
- [ ] Jackson: `@JsonTypeInfo` and fixed type names are required; a top-level `List` loses `type`.
- [ ] 8 → 17 breaks on Java EE modules, JDK internals, `javax` → `jakarta`.
- [ ] Review an AI "modernisation" PR with the checklist in section 5.

## References

- [JDK 25](https://openjdk.org/projects/jdk/25/), [JDK 26](https://openjdk.org/projects/jdk/26/), [JDK 27](https://openjdk.org/projects/jdk/27/): JEP lists and schedules
- [JEP 491: Synchronize Virtual Threads without Pinning](https://openjdk.org/jeps/491)
- [Spring Boot system requirements](https://docs.spring.io/spring-boot/system-requirements.html)
- [jackson-databind PR #5025: detect subtypes from sealed types](https://github.com/FasterXML/jackson-databind/pull/5025)
- [Oracle Java SE Support Roadmap](https://www.oracle.com/java/technologies/java-se-support-roadmap.html): Java 29 is the next planned LTS, September 2027
- [Spring Boot: releases and support timelines](https://spring.io/projects/spring-boot#support)

## Useful phrases for interviews

- "I normalise and validate in the compact constructor, so an invalid object can't exist."
- "Records are great DTOs, but they can't be JPA entities because Hibernate needs a no-arg constructor and proxies."
- "A sealed hierarchy lets the compiler check every case."
- "The switch is exhaustive, so there's deliberately no default branch."
- "A record pattern deconstructs the result right in the case label."
- "I use a guard to split fraud declines from normal declines."
- "Adding a new subtype turned into a compile error in every place we had to update."
- "Polymorphic JSON still needs explicit subtype names; they're part of the API contract."
- "The javax to jakarta namespace migration was the biggest change, not the language features."
- "We upgraded the JDK first, the framework second, and only then started using records and sealed types."

