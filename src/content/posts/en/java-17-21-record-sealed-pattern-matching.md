---
title: "Java 17, 21 and 25 for backend developers: records, sealed types, pattern matching and what is worth upgrading for"
description: "Why Java 8-style code running on a new JDK still ships 'forgot the new status' bugs; records as DTOs with Jackson (and why not as JPA entities), sealed interfaces, pattern switches without default, what Java 25 LTS adds, an upgrade plan to Spring Boot 4 and how to review AI-written modern Java."
date: 2026-11-18
area: java-core
level: mid
access: pro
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

- LTS releases are 8, 11, 17, 21, 25 (9/2025); Spring Boot 4 needs **Java 17+**, virtual threads need 21.
- **Records** for DTOs and value objects; shallowly immutable, **not** for JPA entities.
- **Sealed** types + pattern switches without `default`: a new subtype is a **compile error**, not a production bug.
- Since JDK 24, `synchronized` no longer pins virtual threads.
- Polymorphic JSON still needs `@JsonTypeInfo`; a top-level `List` loses the `type` field.

**Read on if:** your team still writes 60-line POJOs and `if instanceof` chains, is planning a Java upgrade, or is about to review an AI-written "modernisation" PR.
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

## 1. The problem

A payment service stores results in a class with a `String status` and five nullable fields. The team adds a `REFUNDED` status; the `if` chain has an `else` that returns "paid". Three weeks later, **37 refunded transactions** still show "paid". All tests are green and the compiler said nothing.

## 2. Key idea

When the set of cases lives only in the author's head (strings, flags, nullable fields), the compiler can't know which branch is missing. Declare the set in the type and a missing branch becomes a compile error.

| Modelling | Adding a new status means |
| --- | --- |
| `String status` + nullable fields | nobody notices; `else` swallows the new status |
| `enum` + `switch` with `default` | it compiles, the new status falls into `default` |
| Sealed + switch without `default` | every unhandled place is a compile error |

Kotlin has `sealed class` and `when`, TypeScript has discriminated unions with a `never` check, Rust has `match` that must be exhaustive.

### 2.1 Which tool when?

| Tool | Use when | Don't use when |
| --- | --- | --- |
| Record | DTOs, Kafka messages, `@ConfigurationProperties`, value objects (`Money`) | JPA `@Entity`, objects with changing state |
| Enum | all cases share one shape | each case carries different fields |
| Sealed + records | multi-shaped results, domain events | extension points for outside plugins |
| Switch without `default` | sealed types your service owns | third-party types that may gain subtypes |
| Virtual threads (21+) | I/O-bound work | pure CPU work |

Records can't be JPA entities: no no-arg constructor, `final` fields, and Hibernate needs proxies and dirty checking. Records are **shallowly immutable**: a `List` field can still be modified inside, so copy with `List.copyOf` in the constructor.

Upgrade in order: JDK → framework → new features, each step a deploy you can roll back.

## 3. In Java

Four result types, each with its own data; map to HTTP with a switch without `default`.

```java
sealed interface PaymentResult permits Approved, Declined, RequiresAction, Failed {}
record Approved(String txId, Money charged) implements PaymentResult {}
record Declined(DeclineReason reason, String message) implements PaymentResult {}
record RequiresAction(String redirectUrl) implements PaymentResult {}          // 3-D Secure
record Failed(String provider, boolean retryable) implements PaymentResult {}

static int toStatus(PaymentResult r) {
    return switch (r) {
        case Approved a -> 200;
        case Declined(var reason, var msg) when reason == DeclineReason.FRAUD_SUSPECTED -> 403;
        case Declined d -> 402;
        case RequiresAction ra -> 202;
        case Failed f when f.retryable() -> 503;
        case Failed f -> 502;
    };   // no default
}
// Add Refunded to permits: "the switch expression does not cover all possible input values"
```

Specific cases (`when`) go before general ones; `null` still throws `NullPointerException` unless there's a `case null ->`. C# has records and switch expressions but only warns on missing branches.

::::deep[Polymorphic JSON and Java 21–25 features worth using]
- Polymorphic JSON with sealed types needs `@JsonTypeInfo(use = Id.NAME, property = "type")`. Jackson 2 also needs `@JsonSubTypes`, or reading throws `InvalidTypeIdException`; Jackson 3 (Spring Boot 4) reads `permits` itself. In both, a top-level `List<PaymentResult>` passed straight to `ObjectMapper` **loses** `type` due to type erasure: wrap it in `record Page(List<PaymentResult> items)` or use `writerFor(new TypeReference<List<PaymentResult>>() {})`.
- **Sequenced collections** (21): `getFirst()`, `getLast()`, `reversed()` instead of `list.get(list.size() - 1)`.
- **Text blocks** (15) for SQL and JSON in tests; **helpful NPEs** (14) name the null variable.
- **Flexible constructors** (25): validate arguments before `super(...)`, without using `this`.
- **Scoped values** (25): replace `ThreadLocal` for immutable per-request context, a good fit with virtual threads.
- **Compact source files** (25): `void main()` without an enclosing class, for scripts and learning.
::::

## 4. Working with AI

**Hand to AI:** converting POJOs to records, `if instanceof` chains to pattern switches, generating tests per subtype.

**Check in AI-written code:**

- [ ] Switches on the service's own sealed types have no `default`.
- [ ] No record is an `@Entity`.
- [ ] Records holding collections copy them with `List.copyOf`, `Map.copyOf` in the constructor.
- [ ] Polymorphic JSON has `@JsonTypeInfo`; sealed `List`s aren't serialised at top level.
- [ ] The JDK upgrade PR is separate from the PR adopting new features.

## 5. Exercises

### Exercise 1: Review a "modernisation" PR

The AI turned an `if instanceof` chain into a pattern switch, saying "safer, and I added `default` just in case". Evaluate and fix it.

```java
return switch (r) {
    case Approved a -> 200;
    case Declined d -> 402;
    default -> 500;
};
```

::::deep[Solution to Exercise 1]
`default` reopens the closed set: `RequiresAction` and `Failed` silently become 500, and so will any future subtype. It's exactly the `REFUNDED` bug from section 1 in new syntax.

Test: create one instance per subtype (or a `@MethodSource` over `PaymentResult.class.getPermittedSubclasses()`) and assert the expected status: `RequiresAction` yields 500 instead of 202.

Fix: drop `default` and write all four cases. When a subtype is added later, the compiler points at every place to update.
::::

### Exercise 2: Read a lost-type JSON incident

After moving results to sealed types, `GET /payments` returns `[{"txId":"t1","charged":...}]` and the Kotlin client reports `missing type id property 'type'`. `GET /payments/{id}` still includes `"type":"Approved"`. The list handler builds its body with `objectMapper.writeValueAsString(results)` so it can cache the JSON. Diagnose and fix.

::::deep[Solution to Exercise 2]
**Diagnosis:** `writeValueAsString(list)` only sees the runtime class `ArrayList`. Due to type erasure Jackson treats the elements as `Object` and doesn't apply `@JsonTypeInfo` to them. A single object's runtime class is `Approved`, which inherits the annotation, so it gets `type`. (A Spring MVC handler that returns `List<PaymentResult>` directly is fine: Spring passes the declared generic type to Jackson.)

**Fix:** serialise with `objectMapper.writerFor(new TypeReference<List<PaymentResult>>() {})`, which keeps the response shape; or wrap the list in `record PaymentPage(List<PaymentResult> items)`, whose field has a full generic type (a breaking change for clients: tell them or version it). Add a test serialising a list and asserting each element has `type`.
::::

## Summary

- LTS: 17, 21, 25; Spring Boot 4 needs Java 17+.
- Records for DTOs and value objects, not JPA entities; shallowly immutable.
- Sealed + switch without `default`: a new subtype is a compile error.
- Polymorphic JSON needs `@JsonTypeInfo`; a top-level `List` loses `type`.
- Upgrade the JDK first, the framework next, new features last.

Read more: [Enums in Java](/en/posts/enum-va-nested-class).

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
