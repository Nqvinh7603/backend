---
title: "Java 17 and 21 for backend developers: records, sealed types, pattern matching and what is worth upgrading for"
description: "The changes from Java 8/11 to 17/21 that backend developers use every day: records as DTOs with Jackson (and why not as JPA entities), sealed interfaces, pattern matching for switch and record patterns, text blocks, sequenced collections, HttpClient, with a payment-result domain model as the worked example and migration notes for Spring Boot 3."
date: 2026-11-18
area: java-core
level: mid
kind: concept
series: backend-fundamentals
tags: [java-21, record, sealed-class, pattern-matching, java-migration]
---

Many teams still write Java 21 as if it were Java 8: 60-line POJOs, long `if instanceof` chains, a `default` that swallows every unexpected case. This post picks the features from 8/11 to 17/21 that actually change how backend code is written, models a domain with sealed types + records + an exhaustive switch, and plans an upgrade.

:::summary
- LTS releases are 8, 11, 17, 21, 25; Spring Boot 3 and 4 need **Java 17+**, virtual threads need 21.
- **Records**: shallowly immutable data classes, validation in the compact constructor; DTOs yes, JPA entities **no**.
- A **sealed interface** lists all its subtypes; the compiler knows the set is closed.
- A **pattern switch** (21) over a sealed type needs no `default`: a new subtype is a **compile error**.
- Trap #1: writing `default` in a switch over a sealed type, which turns off the exhaustiveness check.
- Polymorphic JSON still needs `@JsonTypeInfo` + `@JsonSubTypes`; a top-level `List<Result>` drops the `type` field.
- Migrating 8 → 17 breaks on `javax` → `jakarta`, removed Java EE modules, libraries poking JDK internals.

**Picture it:** sealed types + records are a form with a fixed list of sections, and the compiler checks that none was skipped.
:::

**At a glance:**

```mermaid
flowchart LR
  J8["Java 8: lambdas, streams"] --> J11["11: var in lambdas, HttpClient, String helpers"]
  J11 --> J17["17: records, sealed, text blocks, switch expressions"]
  J17 --> J21["21: pattern switch, record patterns, sequenced, virtual threads"]
  J17 --> SB3["Spring Boot 3+: needs 17, jakarta.*"]
  J21 --> DOM["Domain: sealed + records + switch without default"]
  DOM --> CHK["New subtype = compile error"]
```

::::sheet
### What changed from Java 8 to 21
Spring Boot 3 and 4 both need **Java 17+**; virtual threads need **21**. The biggest wins are data modelling and safe branching.

```mermaid
flowchart TD
  J8["8: lambdas, streams"] --> J11["11: HttpClient, isBlank, strip"]
  J11 --> J16["16: records, instanceof patterns"]
  J16 --> J17["17: sealed classes, interfaces"]
  J17 --> J21["21: switch patterns, record patterns"]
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

```mermaid
flowchart TD
  A["permits gains Refunded"] --> Q{"switch has a default?"}
  Q -- "no" --> C["compile error, fix it now"]
  Q -- "yes" --> D["Refunded silently hits default"]
```

### Upgrading from 8 to 21
Old syntax still runs; what breaks is **libraries and namespaces**. Upgrade step by step with tests: JDK first, framework next, new features last.

```mermaid
flowchart TD
  A["Java 8"] -- "add JAXB, bump Lombok, Mockito" --> B["run on JDK 17"]
  B -- "fix every deprecation" --> C["Spring Boot 2.7"]
  C -- "javax → jakarta, Hibernate 6" --> D["Spring Boot 3"]
  D -- "adopt gradually" --> E["Java 21: records, sealed, switch"]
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

## 1. From Java 8 to 21: what is actually worth knowing

**Key idea:** the value sits in data modelling, safe branching, everyday helpers and virtual threads.

| Version | Feature |
| --- | --- |
| 10 | `var` |
| 11 (LTS) | `HttpClient`, `String.isBlank/strip/lines/repeat` |
| 14 | Switch expressions, helpful NPE messages |
| 15 | Text blocks `"""` |
| 16 | Records, pattern matching for `instanceof`, `Stream.toList()` |
| 17 (LTS) | Sealed classes/interfaces |
| 21 (LTS) | Pattern switch, record patterns, sequenced collections, virtual threads |

::::deep[Why each feature matters in a backend]
- `var`: less repetition of long types like `Map<String, List<Order>>`.
- `HttpClient`: a standard HTTP client, no extra library for simple calls.
- Switch expressions return a value without fall-through; NPE logs name the `null` part.
- Text blocks: readable SQL and JSON in tests. Records: one-line DTOs; `instanceof` patterns remove manual casts.
- Sealed types: a closed set of subtypes the compiler can check. Java 21: safe domain models; easier scaling for I/O-bound work.
- Four groups: data modelling (records, sealed types), safe branching (switch expressions, pattern matching), everyday helpers (text blocks, `var`, String, collections), concurrency (virtual threads).
- Java 25 (LTS, September 2025) is out; this post focuses on 17/21 because that is where most services run and it is the Spring Boot 3 baseline.
::::

## 2. Records: immutable data in one line

**Key idea:** a record generates the constructor, accessors, `equals`, `hashCode` and `toString`; checks and normalisation go in the **compact constructor**.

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
```

A record is implicitly `final`, its fields are `final`, and it cannot `extend` another class. Immutability is only **shallow**: a `List` component needs `List.copyOf`; an array component makes `equals` compare references, almost always a bug.

::::deep[Record rules]
- The compact constructor doesn't repeat the parameters and runs before the fields are assigned.
- A record can implement interfaces and has no instance fields beyond its components.
- Defensive copies are covered in [the immutability post](/en/posts/bat-bien-equals-hashcode-va-final); record and immutability basics are in [the immutability and equals/hashCode post](/en/posts/bat-bien-equals-hashcode-va-final).
::::

### 2.1. Records as DTOs with Jackson, not as JPA entities

**Key idea:** Jackson 2.12+ uses the canonical constructor, so records are the default for DTOs; JPA entities need a mutable class, so a record can't be one.

```java
record CreateOrderRequest(@JsonProperty("customer_id") String customerId, List<String> skus, int quantity) {
    CreateOrderRequest {
        if (quantity <= 0) throw new IllegalArgumentException("quantity must be > 0");
        skus = List.copyOf(skus);                 // defensive copy, also rejects null elements
    }
}
// {"customer_id":"c-42","skus":["A","B"],"quantity":2} -> CreateOrderRequest[customerId=c-42, skus=[A, B], quantity=2]
// quantity = 0 -> ValueInstantiationException: ... problem: quantity must be > 0
```

| Use records for | Don't use records for |
| --- | --- |
| Request/response DTOs, Kafka messages, `@ConfigurationProperties` | JPA `@Entity`: needs a no-arg constructor, assignable fields, a non-final class for lazy proxies |
| Spring Data JPA projections (`select new ...` or DTO projections) | Objects with changing state (a cart being edited) |
| Value objects: `Money`, `OrderId`; `@Embeddable` (Hibernate 6.2+) | Classes that need inheritance |

:::pitfall[Validation errors in a compact constructor reach the client as a generic JSON error]{level=mid}
Throwing `IllegalArgumentException` in a compact constructor makes Spring answer 400 "JSON parse error", and the client can't tell which field is wrong. Use Bean Validation (`@NotBlank`, `@Positive`) for input errors; keep the compact constructor for technical invariants.
:::

::::deep[How Jackson wraps compact constructor errors]
I ran this with Jackson 2.19: the compact constructor's exception is wrapped in a `ValueInstantiationException`; in Spring it becomes an `HttpMessageNotReadableException` (400). Bean Validation on the components gives per-field messages, see [DTOs and validation](/en/posts/dto-response-va-validation-rest-spring). The compact constructor guards invariants the object must **never** break (no `null`, normalised scale). Configuration values fit records too; objects with a lifecycle don't.
::::

## 3. Sealed interfaces: a closed set of subtypes

**Key idea:** `sealed interface X permits A, B, C` tells the compiler "only A, B and C may implement X", so a switch over `X` is checked for completeness without a `default`.

| Rule | Detail |
| --- | --- |
| Subtypes | `final` (records already are), `sealed` (closed further) or `non-sealed` (reopened) |
| Location | Same module, or same package without modules; same file lets you omit `permits` |
| Use for | Multi-shaped results, domain events, commands; not plugins or library strategies |

An enum when every value has the same shape, sealed + records when each case carries its own data ([the enum post](/en/posts/enum-va-nested-class)).

::::deep[Sealed: when to use it and when not]
- Multi-shaped results: success, declined, error.
- Not for extension points that outsiders must implement. `non-sealed` reopens the type for anyone to extend.
- Switching on enums is in [the enum post](/en/posts/enum-va-nested-class).
::::

## 4. Pattern matching: instanceof, switch and record patterns

**Key idea:** a pattern checks the type and binds a variable, a record pattern also takes components apart; in a switch the compiler checks both **completeness** and **order**.

```java
if (o instanceof Approved a && a.charged().amount().signum() > 0) { ... }        // Java 16
if (o instanceof Approved(String tx, Money(var amt, var cur), var at)) { ... }   // nested record pattern, Java 21
```

| What's new | Behaviour |
| --- | --- |
| **Dominance** | `case A a` before `case A a when a.x() > 0` is a compile error; specific cases go first |
| **`null`** | Still throws `NullPointerException` unless there is a `case null ->` |
| **Separate compilation** | A library adds a subtype without a rebuild: `MatchException` at runtime |
| **`_`** | Preview in 21, final from 22; in 21 write `var x` |

::::deep[Pattern switch details]
- A pattern can carry a `when` guard (Java 21). Order: an earlier case must not swallow a later one.
- The dominance error reads "this case label is dominated by a preceding case label".
- `_` is the unnamed pattern for components you don't use; in 21, write `var x` and ignore it.
- Switch expression basics (arrows, `yield`) are in [the operators and branching post](/en/posts/toan-tu-va-re-nhanh-java).
::::

## 5. Worked example: modelling a payment result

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

Six sample results give 200, 402, 403, 202, 503 and 502. Then add `record Refunded(String txId)` to `permits`:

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

:::pitfall[Polymorphic JSON with sealed types still needs declared subtypes, and a top-level `List` loses the `type` field]{level=senior}
Without `@JsonSubTypes`, reading throws `InvalidTypeIdException ... known type ids = []`. A top-level `List` loses `type` through type erasure: wrap it in `record Page(List<PaymentResult> items)` or use `om.writerFor(new TypeReference<List<PaymentResult>>() {})`.
:::

::::deep[Jackson configuration for the sealed PaymentResult and the test output]
```java
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "type")
@JsonSubTypes({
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

The type name (`"APPROVED"`) is part of the API contract: don't use `Id.CLASS` (it leaks class names, breaks clients when you move a package, and has been a source of deserialization vulnerabilities). Spring Boot 4 uses Jackson 3 (package `tools.jackson`), but the annotations stay in `com.fasterxml.jackson.annotation`.
::::

## 6. Small everyday changes

**Key idea:** none change your architecture, but they remove boilerplate and helper libraries (all run on JDK 21).

| Feature (version) | How to use it |
| --- | --- |
| **Text blocks** (15) | `"""` keeps line breaks, strips common indentation; SQL, JSON in tests |
| **`var`** (10) | Local variables when the right-hand side makes the type obvious |
| **Helpful NPE messages** (14, default since 15) | Names exactly the `null` link |
| **Sequenced collections** (21) | `getFirst()`, `getLast()`, `reversed()` replace `list.get(list.size() - 1)` |
| **String** (11, 12, 15) | `isBlank`, `strip`, `lines`, `repeat`; `indent`, `transform`; `formatted` |
| **`HttpClient`** (11) | HTTP/1.1, HTTP/2, sync/async; always set `connectTimeout` and `timeout` |
| **Virtual threads** (21) | Spring Boot 3.2+: `spring.threads.virtual.enabled=true` |

::::deep[Details of each small change]
- Text blocks: a trailing `\` joins lines.
- `var` is for local variables with an initializer only, e.g. `var byStatus = new HashMap<String, List<Long>>()`; avoid it when the right-hand side is a method with a vague return type.
- NPE: `c.address().city().length()` reports `Cannot invoke "Address.city()" because the return value of "Customer.address()" is null`.
- Sequenced collections on `List`, `LinkedHashSet`, `Deque`; `firstEntry()`, `pollLastEntry()`, `putFirst()` on `LinkedHashMap`.
- `strip` also removes Unicode whitespace, `trim` doesn't.
- `HttpClient`: `sendAsync` returns a `CompletableFuture`, `AutoCloseable` since 21; see [timeouts and retries](/en/posts/timeout-retry-va-circuit-breaker).
- Virtual threads: cheap threads for I/O-bound work; the pinning trap is in [ExecutorService and virtual threads](/en/posts/executorservice-va-virtual-thread).
::::

::::deep[Test code: sequenced collections, String, text blocks and HttpClient]
```java
List<String> list = new ArrayList<>(List.of("a", "b", "c"));
list.getFirst() + list.getLast() + " " + list.reversed();        // ac [c, b, a]

LinkedHashMap<String, Integer> lhm = new LinkedHashMap<>();
lhm.put("x", 1); lhm.put("y", 2); lhm.put("z", 3);
lhm.firstEntry(); lhm.reversed();                                  // x=1, {z=3, y=2, x=1}
lhm.putFirst("w", 0); lhm.pollLastEntry();                         // {w=0, x=1, y=2, z=3}, then removes z=3
List.of(1, 2).reversed().add(3);                                   // UnsupportedOperationException: the view is still unmodifiable

"  \u2003hi\u2003 ".strip();                                // "hi"   (trim() leaves " hi ": the em spaces stay)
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
The local server only speaks HTTP/1.1, so `version()` is `HTTP_1_1`. In Spring Boot you would usually use `RestClient`/`WebClient`; `HttpClient` suits small libraries, CLIs and tests that shouldn't pull in another dependency.
::::

## 7. Upgrading 8 → 17 → 21

**Key idea:** old syntax still runs; what breaks is libraries and namespaces. Upgrade in tested steps: JDK, framework, then new features.

| # | What breaks | Fix |
| --- | --- | --- |
| 1 | Java EE modules removed in 11: JAXB (`javax.xml.bind`), `javax.annotation`, JAX-WS | Add explicit dependencies |
| 2 | JDK internals encapsulated in 16/17: `InaccessibleObjectException` | Upgrade libraries; `--add-opens` is only a stopgap |
| 3 | Spring Boot 3: Java 17, `javax.*` → `jakarta.*`, Hibernate 6 | Go to 2.7 first, fix every deprecation |
| 4 | UTF-8 by default since 18 | Set an explicit charset for file I/O |
| 5 | Since 9 the default is G1 (Java 8 used Parallel GC) | Measure again, drop old JVM flags |

:::til[Spring Boot 4 keeps the Java 17 baseline]{level=mid}
Spring Boot 4.0 (November 2025) requires Java 17+, Jakarta EE 11 and Jackson 3. Moving to 17 is mandatory; move to 21 for virtual threads and pattern switches.
:::

::::deep[Details of each breaking point]
- Old libraries reflect into `sun.*` or private JDK fields; upgrade Lombok, Mockito, ByteBuddy, Jackson, Maven plugins.
- `javax.persistence`, `javax.validation`, `javax.servlet` move to `jakarta.*`; Hibernate 6 changes some HQL and ID generation. Only after 2.7, move to 3.
- UTF-8: code without an explicit charset changes behaviour if the server used a different one.
- A new GC changes latency and footprint. See [virtual memory and the JVM](/en/posts/bo-nho-ao-page-cache-va-jvm).
- Spring Boot 4 recommends the latest LTS; 17 is the requirement for both current Spring Boot generations.
::::

## Exercises

### 1. From an `if` chain to sealed + records

**Task:** Java 8 code prices an order line with a `Discount` class holding a `String type` (`"PERCENT"`, `"FIXED"`, `"BUY_X_GET_Y"`, `"NONE"`) and four nullable fields, followed by an `if (type.equals(...))` chain. Rewrite it with a sealed interface + validated records and a switch without `default`. Test it with a line of 100,000 × 5.

::::deep[Solution 1: a sealed Discount, BuyXGetY, and an enum as the data-less case]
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
Validation sits where the object is created, so a state like "PERCENT with a null pct" can no longer exist; `Math.max(0, ...)` prevents negative prices; money uses `BigDecimal` or the smallest unit as a `long`, as here.
::::

### 2. An upgrade plan for one service

**Task:** an order service runs Java 11, Spring Boot 2.5 and Hibernate 5, and uses JAXB to read partner XML files. Plan the move to Java 21 + Spring Boot 3 in steps that can each be deployed and rolled back.

::::deep[Solution 2: five steps, one deploy each]
1. **Build and run on JDK 21, still targeting 11**: upgrade Maven plugins, Lombok, Mockito; compare GC and latency with before.
2. **Spring Boot 2.5 → 2.7**: fix every deprecation (`WebSecurityConfigurerAdapter` → a `SecurityFilterChain` bean), use `spring-boot-properties-migrator` to spot renamed properties.
3. **Spring Boot 3.x**: `javax.*` → `jakarta.*` (OpenRewrite has recipes), JAXB to `jakarta.xml.bind`, check Hibernate 6 queries. Integration tests against a real DB ([Testcontainers](/en/posts/test-spring-boot-slice-va-testcontainers)) are the main safety net.
4. **Set `release` = 21** once you are sure you won't go back to the old JDK.
5. **Adopt new features gradually**: new DTOs as records, multi-shaped results as sealed types; turn on virtual threads after measuring and checking for pinning.

Each step can be rolled back on its own. Never combine "new JDK + new framework + refactor to records" in one PR.
::::

## Remember

- [ ] LTS 8, 11, 17, 21, 25; Spring Boot 3+ forces you onto 17.
- [ ] Records: compact constructor normalises, `List.copyOf`; DTOs yes, JPA entities no.
- [ ] Sealed + records + a switch without `default`: a new case is a compile error.
- [ ] Specific cases (`when`) before general ones; `null` needs `case null ->`.
- [ ] Jackson: missing `@JsonSubTypes` fails; a top-level `List` loses `type`.
- [ ] 8 → 17 breaks on Java EE modules, JDK internals, `javax` → `jakarta`.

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

---

Self-compiled notes from official documentation and hands-on practice.
