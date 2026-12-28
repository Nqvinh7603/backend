---
title: "Java 17, 21 and 25 for backend developers: records, sealed types, pattern matching and what is worth upgrading for"
description: "A refund status is added, the tests stay green, and three weeks later 37 transactions show the wrong thing. With records, sealed types and the new switch, the forgotten spot becomes a compile error. Also covers going from Java 8 to 25 without putting everything in one deploy."
date: 2026-11-18
area: java-core
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [java-21, record, sealed-class, pattern-matching, java-migration]
---

:::summary
Declare the possible cases with a sealed interface and write the switch without `default`, and adding a case makes the compiler point at every place that doesn't handle it. Records suit DTOs and values such as money, but can't be JPA entities. To get to Java 25, upgrade the JDK first and the framework second, and pick up the new syntax gradually.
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

A payment service keeps its result in a class with a `String status` and five fields, and any field that doesn't apply is `null`. One day the team adds a `REFUNDED` status. The code that displays it is a chain of `if`s whose last `else` returns "paid". It takes three weeks for someone to notice: 37 refunded transactions still show "paid".

No test went red, because nobody writes tests for a status that never existed before. The compiler was silent too, because to it `status` is just any string. The list of statuses lived only in the author's head.

## Tell the compiler which cases exist

Since Java 17 you can write that list into the code with `sealed`. Each result is its own type and carries only the data it needs:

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

`permits` says that only these four types can be a `PaymentResult`. The `switch` below it, in a form available since Java 21, branches on the type and takes the data out at the same time. Since the compiler knows all four types, it doesn't ask for a `default`. Add `Refunded` and every `switch` that doesn't handle it stops compiling, which gives you the list of places to change.

All of that is lost if you add a `default` to feel safe. The new type slips in there, exactly like the `else` at the start of this post.

Two small things when writing these. A branch with `when` has to come before the general branch for the same type, and the compiler complains if you swap them. And if `r` is `null`, the `switch` still throws a `NullPointerException` unless there is a `case null`.

Don't use sealed types for everything. If the cases differ only by name, an [enum](https://steelreed.com/en/posts/enum-va-nested-class/) is shorter. And if people outside your team need to add types of their own, as in a plugin system, closing the list defeats the purpose.

## Records suit data passing through, not entities

Each `record` line above comes with a constructor, `equals`, `hashCode` and `toString`. I use them for DTOs, Kafka messages, configuration classes, and values such as `Money`.

It is tempting to turn JPA entities into records as well, and that doesn't work. Hibernate needs an empty constructor, needs to set fields after creating the object, and needs to generate a subclass for lazy loading. A record allows none of the three, so leave entities as ordinary classes.

A record also only locks its outer layer. Someone can still `add` to a `List` field inside it, so copy it with `List.copyOf` in the constructor.

## JSON needs the name of the type

Nobody can tell that `{"txId":"t1"}` is an `Approved`. Put `@JsonTypeInfo(use = Id.NAME, property = "type")` on the interface and Jackson writes an extra `type` field. With Jackson 2 you also have to list the subtypes in `@JsonSubTypes`. Jackson 3, which comes with Spring Boot 4, reads them from `permits`.

From then on, the names in `type` are part of your API. Rename a class without keeping the old name and clients break.

## Getting to Java 25 in three stages

Java 25 is the latest LTS. Java 27 is newer but isn't an LTS, so running it means upgrading every six months. Spring Boot 4 only asks for Java 17 or later, and the syntax in this post needs 21.

I go in three stages, each one a deploy that can be rolled back. First change only the JDK and leave the code alone. What breaks is usually an old library such as Lombok or Mockito, or one that reaches inside the JDK. The framework comes next, and the tiring part there is moving from `javax` to `jakarta` for Spring Boot 3. Records and sealed types come last, a few at a time, in code you are already changing. Put all three in one PR and, when something breaks, you won't know which one did it.

There is one reason to go straight to 25 and not stop at 21: since JDK 24, a virtual thread waiting inside `synchronized` no longer holds on to a real operating system thread. On 21, an old library with `synchronized` around a network call can jam the whole service.

## Exercises

### Exercise 1: A default just in case

An AI turned an `if instanceof` chain into a switch and wrote "safer, and I added `default` just in case". You are reviewing the PR. What is wrong with it, and which test shows it?

```java
return switch (r) {
    case Approved a -> 200;
    case Declined d -> 402;
    default -> 500;
};
```

::::deep[Solution to Exercise 1]
`RequiresAction` and `Failed` now fall into `default` and become 500. A customer who has to go through 3-D Secure gets an error page. Any type added later falls in there as well, so this is the `REFUNDED` bug again with newer syntax.

Test: create one object per subtype and check the status code; `RequiresAction` must give 202. To make the test notice new types by itself, loop over `PaymentResult.class.getPermittedSubclasses()` and fail if one of them has no sample data.

Fix: remove `default` and write out all four types.
::::

### Exercise 2: The list loses its type field

After the move to sealed types, `GET /payments` returns `[{"txId":"t1","charged":...}]` and the Kotlin client reports `missing type id property 'type'`. Meanwhile `GET /payments/{id}` still has `"type":"Approved"`. The list handler builds its own body with `objectMapper.writeValueAsString(results)` so it can cache the JSON string. Why does one have it and the other not, and how do you fix it?

::::deep[Solution to Exercise 2]
Give Jackson an `ArrayList` and it doesn't know there are `PaymentResult`s inside, because whatever was in `<>` was erased at compile time. It treats the elements as `Object` and doesn't write `type`. A single `Approved` object is different: that class inherits the annotation from the interface, so everything is there.

A handler that returns `List<PaymentResult>` straight to Spring MVC doesn't have this problem, because Spring reads the method's return type and passes it to Jackson.

Fix it with `objectMapper.writerFor(new TypeReference<List<PaymentResult>>() {})`, which keeps the JSON in the same shape. Wrapping the list in a `PaymentPage` record also works, but then the shape changes and clients have to follow. Add a test that writes a list to JSON and checks that every element has `type`.
::::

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
