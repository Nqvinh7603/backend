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

Many teams still write Java 21 as if it were Java 8: 60-line POJOs, long `if instanceof` chains, a `default` that swallows every unexpected case. After this post you know which features from 8/11 to 17/21 actually change how backend code is written, can model a domain with sealed types + records + an exhaustive switch, and can plan an upgrade. Record and immutability basics are in [the immutability and equals/hashCode post](/en/posts/bat-bien-equals-hashcode-va-final), switching on enums in [the enum post](/en/posts/enum-va-nested-class); this post picks up from there.

:::summary
- LTS (long-term support) releases are 8, 11, 17, 21 and 25. Spring Boot 3 and 4 both need **Java 17+**; virtual threads need 21.
- **Records** are immutable (shallowly) data classes: validation and normalisation go in the compact constructor. Great as DTOs (Jackson 2.12+), **not** as JPA entities.
- A **sealed interface** lists all its subtypes; the compiler knows the set is closed.
- A **pattern switch** (Java 21) over a sealed type needs no `default`: adding a subtype is a **compile error** everywhere it isn't handled.
- Trap #1: writing `default` in a switch over a sealed type, which turns off the exhaustiveness check you wanted.
- Polymorphic JSON with sealed types still needs `@JsonTypeInfo` + `@JsonSubTypes`; serialising a `List<Result>` directly with `ObjectMapper` drops the `type` field.
- Migrating 8 → 17: what breaks is rarely syntax; it is `javax` → `jakarta`, removed Java EE modules, and old libraries poking JDK internals.

**Picture it:** sealed types + records are like a form with a fixed list of sections: each case has exactly its own fields, and the compiler is the clerk who checks that no section was skipped.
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

**Key idea:** for backend developers most of the value sits in four groups: data modelling (records, sealed types), safe branching (switch expressions, pattern matching), everyday helpers (text blocks, `var`, String, collections) and concurrency (virtual threads).

| Version | Feature | Why it matters in a backend |
| --- | --- | --- |
| 10 | `var` | Less repetition of long types like `Map<String, List<Order>>` |
| 11 (LTS) | `HttpClient`, `String.isBlank/strip/lines/repeat` | A standard HTTP client, no extra library for simple calls |
| 14 | Switch expressions, helpful NPE messages | Switch returns a value without fall-through; NPE logs name the `null` part |
| 15 | Text blocks `"""` | Readable SQL and JSON in tests |
| 16 | Records, pattern matching for `instanceof`, `Stream.toList()` | One-line DTOs, no manual casts |
| 17 (LTS) | Sealed classes/interfaces | A closed set of subtypes the compiler can check |
| 21 (LTS) | Pattern switch, record patterns, sequenced collections, virtual threads | Safe domain models; easier scaling for I/O-bound work |

Java 25 (LTS, September 2025) is out; this post focuses on 17/21 because that is where most services run and it is the Spring Boot 3 baseline.

## 2. Records: immutable data in one line

**Key idea:** a record generates the constructor, accessors, `equals`, `hashCode` and `toString` from its list of components. All checks and normalisation go in the **compact constructor** (a constructor that doesn't repeat the parameters and runs before the fields are assigned).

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

A record is implicitly `final`, cannot `extend` another class (but can implement interfaces), all its fields are `final`, and it has no instance fields beyond its components. Immutability is only **shallow**: a `List` component needs `List.copyOf` (details in [the immutability post](/en/posts/bat-bien-equals-hashcode-va-final)). An array component makes `equals` compare references, which is almost always a bug.

### 2.1. Records as DTOs with Jackson, not as JPA entities

**Key idea:** Jackson 2.12+ reads and writes records through the canonical constructor, so records are the default choice for request/response DTOs. JPA entities need a mutable, non-final class with a no-arg constructor, so a record cannot be an entity.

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

I ran this with Jackson 2.19: the compact constructor's exception is wrapped in a `ValueInstantiationException`. In Spring it becomes an `HttpMessageNotReadableException` (400), so for user input you still want Bean Validation (`@NotBlank`, `@Positive` on the components) to get per-field messages, see [DTOs and validation](/en/posts/dto-response-va-validation-rest-spring). The compact constructor guards invariants the object must **never** break.

| Use records for | Don't use records for |
| --- | --- |
| Request/response DTOs, Kafka messages, configuration values (`@ConfigurationProperties`) | JPA `@Entity`: Hibernate needs a no-arg constructor, assignable fields and a non-final class for lazy proxies |
| Spring Data JPA projections (`select new ...` or DTO projections) | Objects with a lifecycle and changing state (a cart being edited) |
| Value objects: `Money`, `OrderId`; `@Embeddable` (Hibernate 6.2+) | Classes that need inheritance |

:::pitfall[Validation errors in a compact constructor reach the client as a generic JSON error]{level=mid}
Throwing `IllegalArgumentException` in a DTO's compact constructor makes Spring answer 400 with something like "JSON parse error", and the client can't tell which field is wrong. Use Bean Validation for input errors (per-field messages), and keep the compact constructor for technical invariants (no `null`, normalised scale).
:::

## 3. Sealed interfaces: a closed set of subtypes

**Key idea:** `sealed interface X permits A, B, C` tells the compiler "only A, B and C may implement X". Because the set is closed, a switch over `X` is checked for completeness without a `default`.

Rules:

- Each subtype must be `final` (records are implicitly final), `sealed` (closed further) or `non-sealed` (reopened for anyone to extend).
- Subtypes must live in the same module, or the same package if you don't use modules. If they are all in the same file, `permits` can be omitted.
- Use sealed types for multi-shaped results (success, declined, error), domain events and commands. Don't use them for extension points that outsiders must implement (plugins, library strategies).

When to pick an enum and when sealed + records is covered in [the enum post](/en/posts/enum-va-nested-class): an enum when every value has the same shape, sealed + records when each case carries its own data.

## 4. Pattern matching: instanceof, switch and record patterns

**Key idea:** a pattern checks the type and binds a variable at once; a record pattern also takes the components apart. In a switch (Java 21), a pattern can carry a `when` guard, and the compiler checks both **completeness** (exhaustiveness) and **order** (an earlier case must not swallow a later one).

```java
if (o instanceof Approved a && a.charged().amount().signum() > 0) { ... }        // Java 16
if (o instanceof Approved(String tx, Money(var amt, var cur), var at)) { ... }   // nested record pattern, Java 21
```

Switch expression basics (arrows, `yield`) are in [the operators and branching post](/en/posts/toan-tu-va-re-nhanh-java). What is new when switching on patterns:

- **Dominance**: `case A a` before `case A a when a.x() > 0` is a compile error, "this case label is dominated by a preceding case label". Put specific cases before general ones.
- **`null`**: a pattern switch still throws `NullPointerException` on `null` unless there is a `case null ->`.
- **Separate compilation**: if a library adds a subtype and the calling code isn't rebuilt, the switch throws `MatchException` at runtime when it meets the unknown type.
- **`_`** (unnamed pattern, for components you don't use) is only a preview in 21 and final from 22; in 21, write `var x` and ignore it.

## 5. Worked example: modelling a payment result

**Key idea:** a payment gateway returns four kinds of result, each with its own data. Model them with sealed + records and map them to HTTP with a switch that has no `default`: forgetting a case becomes impossible.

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

Running it on six sample results gives 200, 402, 403, 202, 503 and 502 as expected. Then I added `record Refunded(String txId)` to `permits`:

```text
Payment.java:28: error: the switch expression does not cover all possible input values
        return switch (r) {
               ^
```

That is the main payoff: add a new case and the compiler hands you the list of every place to fix. Compared with Java 8 (a `PaymentResult` class with a `status` and five nullable fields, or a chain of `if instanceof`), the "forgot to handle the new status" bug moves from production to build time.

:::tradeoff[`default` in a switch over a sealed type]{level=senior}
- **No `default`**: the default for sealed types your own service owns. Adding a subtype is a compile error everywhere it isn't handled.
- **With `default`**: turns that check off; a new subtype silently falls into the generic branch, which is usually wrong business logic.
- Types from an external library that may gain subtypes without a rebuild on your side still risk a runtime `MatchException`; catch it at the boundary and log it loudly instead of returning a "reasonable" value.
:::

:::pitfall[Polymorphic JSON with sealed types still needs declared subtypes, and a top-level `List` loses the `type` field]{level=senior}
Jackson 2.19 doesn't read `permits` yet: with `@JsonTypeInfo` but no `@JsonSubTypes`, reading throws `InvalidTypeIdException ... known type ids = []`. Even with both annotations, `om.writeValueAsString(List.of(approved, declined))` produces `[{"txId":...},{"reason":...}]` **without** `type`, because type erasure leaves Jackson seeing only a `List<Object>`. Wrap it in a record (`record Page(List<PaymentResult> items)`) or use `om.writerFor(new TypeReference<List<PaymentResult>>() {})`. This bites most when you serialise by hand for Kafka or Redis.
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

The type name (`"APPROVED"`) is part of the API contract: don't use `Id.CLASS` (it leaks class names, breaks clients when you move a package, and has been a source of deserialization vulnerabilities). Spring Boot 4 uses Jackson 3 (package `tools.jackson`), but the annotations stay in `com.fasterxml.jackson.annotation`.
::::

## 6. Small everyday changes

**Key idea:** none of these change your architecture, but together they remove a lot of boilerplate and helper libraries. I ran all of them on JDK 21.

- **Text blocks** (15): `"""` keeps line breaks and strips the common indentation; a trailing `\` joins lines. Good for SQL and JSON in tests.
- **`var`** (10): local variables with an initializer only. Use it when the right-hand side makes the type obvious (`var byStatus = new HashMap<String, List<Long>>()`); avoid it when the right-hand side is a method with a vague return type.
- **Helpful NPE messages** (14, on by default since 15): `c.address().city().length()` reports `Cannot invoke "Address.city()" because the return value of "Customer.address()" is null`, naming exactly the `null` link.
- **Sequenced collections** (21): `getFirst()`, `getLast()`, `reversed()` on `List`, `LinkedHashSet`, `Deque`; `firstEntry()`, `pollLastEntry()`, `putFirst()` on `LinkedHashMap`. Replaces `list.get(list.size() - 1)`.
- **String**: `isBlank`, `strip` (also removes Unicode whitespace, `trim` doesn't), `lines`, `repeat` (11); `indent`, `transform` (12); `formatted` (15).
- **`HttpClient`** (11): HTTP/1.1 and HTTP/2, sync and async (`sendAsync` returns a `CompletableFuture`), `AutoCloseable` since 21. Always set `connectTimeout` and a request `timeout` (see [timeouts and retries](/en/posts/timeout-retry-va-circuit-breaker)).
- **Virtual threads** (21): cheap threads for I/O-bound work; Spring Boot 3.2+ turns them on with `spring.threads.virtual.enabled=true`. Details and the pinning trap are in [ExecutorService and virtual threads](/en/posts/executorservice-va-virtual-thread).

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

**Key idea:** old syntax still runs on a new JDK; what breaks is libraries and namespaces. Upgrade in tested steps: the JDK first, then the framework, and only then the new language features.

What tends to break, in the order you hit it:

1. **Java EE modules removed in 11**: JAXB (`javax.xml.bind`), `javax.annotation` and JAX-WS are no longer in the JDK. Add explicit dependencies.
2. **JDK internals encapsulated in 16/17**: old libraries that reflect into `sun.*` or private JDK fields fail with `InaccessibleObjectException`. Upgrade the libraries (Lombok, Mockito, ByteBuddy, Jackson, Maven plugins); `--add-opens` is only a stopgap.
3. **Spring Boot 3 needs Java 17 and Jakarta EE**: `javax.persistence`, `javax.validation`, `javax.servlet` → `jakarta.*`. It comes with Hibernate 6 (some HQL and ID generation changes). Go to Spring Boot 2.7 first, fix every deprecation, then move to 3.
4. **UTF-8 by default since 18**: code that reads or writes files without an explicit charset changes behaviour if the server used a different one.
5. **GC and memory**: since 9 the default collector is G1 (Java 8 used Parallel GC), so latency and footprint change; measure again instead of carrying old JVM flags over. See [virtual memory and the JVM](/en/posts/bo-nho-ao-page-cache-va-jvm).

:::til[Spring Boot 4 keeps the Java 17 baseline]{level=mid}
Spring Boot 4.0 (November 2025) requires Java 17+ (latest LTS recommended), Jakarta EE 11 and Jackson 3. So moving to 17 is mandatory for both current Spring Boot generations; moving to 21 is a choice you make for virtual threads and pattern switches.
:::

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

- List the main features by version (10, 11, 14–17, 21) and why Spring Boot 3 forces you onto 17.
- Write a record with a compact constructor that normalises and copies defensively, and explain why records can't be JPA entities.
- Model a multi-shaped result with sealed + records, map it with a switch without `default`, and explain the payoff when a new case appears.
- Know the two Jackson traps with sealed types: missing `@JsonSubTypes`, and a top-level `List` losing `type`.
- List what tends to break from 8 → 17: Java EE modules, encapsulated JDK internals, `javax` → `jakarta`.

## Interview questions

### Junior

:::interview[What is a record and how is it different from a normal class?]{level=junior}
**A record is an immutable data class: declare the components and you get the constructor, accessors, `equals`, `hashCode` and `toString`. It is implicitly `final`, its fields are `final`, and it can't extend another class.**

Validation goes in the compact constructor. Immutability is shallow, so a `List` component needs `List.copyOf`. Accessors are `money.amount()`, not `getAmount()`.
:::

### Mid

:::interview[Why not use a record as a JPA entity? Where do records fit in the persistence layer?]{level=mid}
**Because Hibernate needs a no-arg constructor, fields it can assign after construction, and a non-final class for lazy-loading proxies; a record offers none of the three.**

Records still fit projections (`select new com.x.OrderSummary(o.id, o.total) ...` or Spring Data DTO projections), `@Embeddable` value objects since Hibernate 6.2, and API-layer DTOs. Entities stay ordinary classes.
:::

:::interview[What problem does a sealed interface solve that a normal interface or an enum doesn't?]{level=mid}
**It tells the compiler the set of subtypes is closed, so a switch over it is checked for completeness, while each subtype still carries its own data.**

Anyone can implement a normal interface, so a switch always needs a `default`. An enum is closed, but every value has the same shape and is a singleton. Sealed + records combine both: closed like an enum, with per-case data like classes.
:::

:::interview[What rules should you remember about pattern matching for switch in Java 21?]{level=mid}
**It must be exhaustive, specific cases go before general ones (dominance), `null` still throws an NPE unless there is a `case null`, and guards are written with `when`.**

Record patterns take components apart right in the case (`case Declined(var reason, var msg)`) and can be nested. If a new subtype comes from a library and your code isn't rebuilt, the switch throws `MatchException` at runtime.
:::

### Senior

:::interview[How would you model the result of a payment gateway call in Java 21, and why?]{level=senior}
**A sealed interface `PaymentResult` with four records, `Approved`, `Declined`, `RequiresAction` and `Failed`, mapped to HTTP or actions by a switch without `default`.**

Each case holds exactly its own data, with no nullable fields like "txId is only set when status = APPROVED". Adding a case (say `Refunded`) is a compile error everywhere it isn't handled; I tried it. `Failed` carries a `retryable` flag so the caller can decide whether to retry. For JSON, declare `@JsonTypeInfo` + `@JsonSubTypes` with fixed type names as the API contract.
:::

:::interview[How would you lead the upgrade of a service from Java 8 to 21?]{level=senior}
**Split it into independently deployable steps: run on the new JDK first, upgrade the framework next, adopt new features last; each step has tests and a rollback.**

The real risks are libraries touching JDK internals, removed Java EE modules, `javax` → `jakarta` for Spring Boot 3, and the default GC changing from Parallel to G1. I'd use OpenRewrite for the namespace change, Testcontainers for integration tests, and compare latency and GC pauses before and after on staging before turning on virtual threads.
:::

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
