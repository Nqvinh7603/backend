---
title: "Clean code: why it matters, naming, functions and control flow"
description: "Clean code seen as the cost of change: Ousterhout's three symptoms of complexity, naming, small single-purpose functions, SRP/OCP class design with sealed interfaces, one level of abstraction per function, guard clauses and lower cognitive complexity."
date: 2026-11-18
area: oop-design
level: mid
kind: concept
series: backend-advanced
tags: [clean-code, naming, guard-clause, cognitive-complexity, single-responsibility]
---

> **Clean code** series: **1. Naming, functions and control flow** · [2. Error handling, boundaries and refactoring](/en/posts/clean-code-loi-boundary-va-refactor)

Everyone recognises clean code when they see it: the `KafkaProducerMetrics` class in the Kafka client reads in one pass, while a 2,000-line legacy service full of `data`, `tmp2`, a `flag` and six levels of `if` does not. The hard part is turning that gut feeling into rules a whole team can apply, and knowing when **not** to follow them.

This post goes from the economics (why clean code is cheaper over time), through where messy code comes from (complexity), down to line-level techniques: naming, functions, class design, levels of abstraction and flat control flow. [Part 2](/en/posts/clean-code-loi-boundary-va-refactor) covers error handling, boundaries, tests and a full refactoring session on real code.

## 1. Why clean code

The two eternal problems of software development are **too many bugs** and **slow time to market**. They share a root cause: every change costs more effort than it should and is more likely than it should be to break something else.

Plot "cost per change" over time. Quick-and-dirty code is slightly cheaper in the first few weeks, then grows almost exponentially, because every feature means re-reading many places and every fix breaks something next door. Clean code costs a little more up front but grows slowly, close to linearly. The curves cross sooner than people think, usually after weeks, not years. Brian Foote and Joseph Yoder put it well: if you think good architecture is expensive, try bad architecture.

**Working definition**: clean code is code that is **easy to understand** and **easy to change**. The course makes that concrete with four "-ables":

- **Readable**: a newcomer understands a function without asking the author.
- **Maintainable**: changing one business rule touches one place.
- **Testable**: the logic can be tested without a database, Kafka or a real clock.
- **Scalable** (as a codebase): adding people and features does not slow everyone down.

The end goal matches Robert C. Martin's goal for clean architecture: **minimise the human effort** needed to build and maintain the system. Clean code is a means, not an end.

:::tradeoff[Clean code, performance and time to market]{level=mid}
- **Clean code vs performance**: usually no conflict. HotSpot's JIT inlines small methods, so extracting a method is practically free. Real conflicts only show up on hot paths you have measured with a profiler; then optimise locally, hide the "dirty" part behind a clear name, leave a comment with the numbers and keep a JMH benchmark.
- **Clean code vs delivery speed**: dirty code is only cheaper for the first few weeks. If you take on technical debt to hit a deadline, record it as a ticket with an owner and a due date.
- Rule of thumb: throwaway prototypes can be quick; code that will live in production is written clean from the start.
:::

## 2. Where messy code comes from: complexity

The course slide draws a cause tree based on John Ousterhout's *A Philosophy of Software Design*. Code smells for two reasons: **complexity** (objective) and a **missing sense of beauty** (subjective: not asking "why", not reading other people's code).

```mermaid
graph TD
  S[Code smell] --> C[Complexity]
  S --> B[Missing sense of beauty]
  C --> D[Dependencies]
  C --> O[Obscurity]
  D --> CA((Change amplification))
  D --> CL((Cognitive load))
  O --> I[Inconsistency]
  I --> UU((Unknown unknowns))
  B --> W((Not asking why))
  B --> R((Not reading))
```

Ousterhout defines complexity as **anything in the structure of a system that makes it hard to understand or modify**. It has two causes:

- **Dependencies**: a piece of code cannot be understood or changed in isolation. Example: the free-shipping threshold `500_000` hard-coded in a controller, the pricing service and an email template.
- **Obscurity**: important information is not obvious. Example: a `status` field of type `int` where nobody remembers what `3` means.

And three symptoms:

1. **Change amplification**: a simple change requires edits in many places.
2. **Cognitive load**: you must keep too much in your head to change things safely: call order, which flag is set where, which field can be null.
3. **Unknown unknowns**: the worst one, because you don't know what you need to know; two weeks later you find a fourth place still using the old constant.

:::pitfall[Inconsistency breeds unknown unknowns]{level=mid}
When one concept is handled two ways (half the codebase uses `BigDecimal` for money and half uses `double`; half uses `findBy` and half uses `getBy` with different semantics), readers can't reason from one place to another. They have to check every case, and every case they forget is a bug. Pragmatic rule: inside one codebase, **consistency beats "most correct"**. If you want to change a convention, change it everywhere or draw a clear boundary; don't let two conventions live side by side.
:::

## 3. How to practise

Two directions, matching the definition:

- **Easy to understand**: naming, conventions, formatting, code review, static analysis (Checkstyle, Sonar, Error Prone).
- **Easy to change**: design principles, design patterns, unit tests, refactoring.

How to practise: **read** good code (Spring Framework, the Kafka client, Guava) and books to build a sense of beauty; be **disciplined but pragmatic**; **practise** on real complexity: learn the domain, fix symptoms as soon as you see them, refactor often, pair program.

**KISS** has two halves: break the problem into pieces small enough to understand, and **don't start with over-engineering** (an interface with a single implementation "for future extension" rarely pays for itself). **SOLID** is five OO principles; Robert C. Martin says that if Open-Closed states the *goal* of OO architecture, Dependency Inversion states the *primary mechanism*. OCP through Strategy is in [design patterns through refactoring](/en/posts/design-pattern-qua-refactor) and DIP in [IoC and DI](/en/posts/ioc-va-dependency-injection); below we only apply SRP and OCP at class level.

The coding routine the course suggests: write the names of the main steps first like a table of contents, implement the steps, **re-read and partially refactor before you even run it** (while the context is still fresh), unit test, open a small merge request, then optionally refactor further for cleanliness or speed (with measurements).

## 4. Naming

Phil Karlton said there are only two hard things in computer science: cache invalidation and naming things. Names are the only documentation every reader actually reads.

- **Meaningful**: classes are nouns describing a role (`DiscountCalculator`, not `DiscountManager`), methods are verbs (`reserveSeat`).
- **Distinguish by attribute**: interface `Cache`, implementations `LocalCache` and `RemoteCache`. `CacheImpl` or `ICache` tells you nothing about the difference.
- **Avoid vague names**: `data`, `info`, `tmp`, `msg1`/`msg2` (probably `requestMessage`/`replyMessage`).
- **Pronounceable**: you can say `generationTimestamp` in a review, not `genymdhms`.
- **No type prefixes**: `strName`, `listUsers` repeat what the type already says and become lies when the type changes. Write `users`, `ordersById`.
- **Consistent vocabulary**: one word per concept; if repositories use `find`, don't use `get` or `fetch` elsewhere for the same thing.

### The slide exercise: `scope` vs `isScope`

The slide contrasts `boolean scope = checkScope();` (bad) with `boolean isScope = checkScope();` (good). The `is` prefix does tell you it's a boolean, but "is scope?" still means nothing: scope of **what**, and what does `true` **mean**?

:::pitfall[A boolean `checkX()` method doesn't say what `true` means]{level=mid}
`checkScope()` could mean "validate and throw if wrong", "return true if valid" or "return true if there is a problem". Callers have to open the implementation. Name it after the question the value answers: `boolean withinScope = isWithinTokenScope(requiredScope);` or `hasScope(token, "orders:write")`. Keep the verbs `check`/`validate` for methods that return `void` and throw on violation, so the name states the behaviour.
:::

## 5. Functions

**Read top to bottom like a story.** High-level functions first, the functions they call right below them (the *stepdown rule*). Readers stop at the level of detail they need.

**Do one thing**, meaning one reason to change. Consequences: no surprising side effects (`isValidPassword` must not quietly create a session), and **Command Query Separation (CQS)**: a method either *does* something (a command, returns `void`) or *answers* something (a query, changes no state), never both.

```java
// Breaks CQS: sounds like a query but decrements stock
boolean checkAndReserve(String sku, int qty) {
    int left = stock.getOrDefault(sku, 0);
    if (left < qty) return false;
    stock.put(sku, left - qty);
    return true;
}

// Split: the query changes nothing, the command fails loudly with context
boolean hasStock(String sku, int qty) {
    return stock.getOrDefault(sku, 0) >= qty;
}

void reserve(String sku, int qty) {
    int left = stock.getOrDefault(sku, 0);
    if (left < qty) {
        throw new IllegalStateException("Not enough stock for " + sku + ": need " + qty + ", have " + left);
    }
    stock.put(sku, left - qty);
}
```

`reserve` still re-checks, because two threads can both see `hasStock` return `true`. That is also why atomic operations such as `Map.putIfAbsent`, `AtomicInteger.incrementAndGet` and `Queue.poll` deliberately combine query and command: splitting them creates a race between asking and acting. CQS is a rule for business code, not for concurrency primitives.

**Small.** The course gives numbers: about 40 lines, one `switch`, at most 3 parameters. Treat them as **heuristics**: a 60-line sequential function with no nesting can be easier to read than five 12-line functions that jump around. The real signals to split are `// step 2` comments carving the body into chunks, or deep nesting; more than 3 parameters usually want to be grouped into a `record`.

**Prefer pure functions** (same input, same output, no clock, no database): one-line `assertEquals` tests, safe to run in parallel. The common shape is "functional core, imperative shell". **Avoid deep nesting**, of both `if`s and callbacks (section 8).

**DRY** is about **knowledge**, not **characters**: two identical snippets that change for different reasons are not duplication.

:::tradeoff[DRY and the wrong abstraction]{level=senior}
- **Merge early**: later the two callers need different things, the shared function grows boolean parameters and `if (isForAdmin)` branches, and becomes a wrong abstraction nobody dares touch. Sandi Metz: duplication is far cheaper than the wrong abstraction.
- **Rule of three**: note the duplication the second time, merge on the third, when you have enough examples to see what is truly shared.
- **Always merge immediately**: constants and business rules (shipping threshold, tax formula), because duplicating them is guaranteed change amplification.
:::

## 6. Classes

**Small, with one responsibility.** The cheapest SRP test is to try to **name** the class. If the most natural name is `OrderManager`, `OrderHelper` or needs an "And", the class does too much. Class `A` on the slide (constants `DOMAIN`, `PORT`, a mutable `static String name` field, `method1()` to `method4()`) can't get a good name because it has no clear responsibility.

**Open-Closed: organising for change.** The slide's problem: class `A` generates SQL `SELECT` statements, and now we need `UPDATE`; the proposed solution is a subclass `B extends A`.

:::pitfall[Adding a SQL statement type by subclassing the existing generator]{level=mid}
`UpdateGenerator extends SelectGenerator` says "an UPDATE generator **is a** SELECT generator": wrong in meaning and a Liskov Substitution violation, because anything that accepts a `SelectGenerator` can now receive an object that emits `UPDATE`. The subclass also inherits SELECT-only fields and methods (columns, `ORDER BY`, `LIMIT`). The original example in Robert C. Martin's *Clean Code* is an abstract `Sql` base class with **sibling** subclasses `SelectSql`, `UpdateSql`, `InsertSql`: a new statement type is a new sibling, and existing classes stay untouched.
:::

In Java 21 the most compact way to say that is a `sealed interface` plus `record`s:

```java
sealed interface SqlStatement permits Select, Update {
    String toSql();
}

record Select(String table, List<String> columns, String where) implements SqlStatement {
    public String toSql() {
        String sql = "SELECT " + String.join(", ", columns) + " FROM " + table;
        return where == null ? sql : sql + " WHERE " + where;
    }
}

record Update(String table, Map<String, String> assignments, String where) implements SqlStatement {
    Update {
        if (where == null || where.isBlank()) {
            throw new IllegalArgumentException("UPDATE without WHERE is not allowed");
        }
    }
    public String toSql() {
        String set = assignments.entrySet().stream()
                .map(e -> e.getKey() + " = " + e.getValue())
                .collect(Collectors.joining(", "));
        return "UPDATE " + table + " SET " + set + " WHERE " + where;
    }
}
```

Each statement type owns its own rules (`Update` rejects a missing `WHERE` in its compact constructor). Code that needs to branch on the type uses `switch (statement) { case Select s -> ...; case Update u -> ...; }` with no `default`; add `Delete` and the compiler flags every `switch` that doesn't handle it. That is change amplification with the compiler as your guide, instead of unknown unknowns.

:::tradeoff[Sealed interface or open interface for variants]{level=senior}
- **Sealed + pattern-matching switch**: a fixed set of variants you own (statement types, order states, payment results). Adding a variant makes the compiler point at every place to update; adding an operation (a new `switch`) doesn't touch the records.
- **Open interface + polymorphism**: variants extended by others (plugins, strategies registered through Spring). Adding a variant needs no changes to old code, but adding an operation means touching every implementation.
- This is the classic "expression problem": choose based on which axis changes more often.
:::

## 7. One level of abstraction per function

The slide uses a long `createPizza` function: make the base, choose toppings by kind, loop until the oven is hot, bake, box, slice, all in one block. After refactoring, the main function has three steps. In Java:

```java
static Pizza createPizza(Order order) {
    Pizza pizza = prepare(order);
    bake(pizza);
    box(pizza);
    return pizza;
}

static Pizza prepare(Order order) {
    Pizza pizza = new Pizza(order.size());
    pizza.toppings = toppingsFor(order.kind());   // a switch on VEG/MEAT
    return pizza;
}
```

The principle is **SLAP** (Single Level of Abstraction Principle): every statement in a function sits at the same level. `createPizza` speaks the business language; oven temperatures and the wait loop live one level down.

## 8. Flattening control flow

### Guard clauses: handle the edge cases first

The slide shows `createBooking` as an `if / else if / else` chain with the happy path buried in the `else`, and a version with early returns. Here it is in Java, fixing a few leftovers on the slide too:

```java
// Before: happy path pushed into else, errors only printed, then null returned
public Booking createBooking(User user, Seat seat) {
    if (user.getStatus() == false) {
        System.out.println("User is not active");
    } else if (seat.isBooked() == true) {
        System.out.println("Seat is already booked");
    } else {
        return new Booking(user.id(), seat.number());
    }
    return null;
}

// After: guard clauses, domain exceptions, happy path last and unindented
public Booking createBooking(User user, Seat seat) {
    if (!user.active()) throw new UserInactiveException(user.id());
    if (seat.booked()) throw new SeatAlreadyBookedException(seat.number());
    return new Booking(user.id(), seat.number());
}
```

:::pitfall[Guard clauses that throw a generic `RuntimeException` leave callers helpless]{level=mid}
The slide's "after" version throws `new RuntimeException("User is not active")`. The flow is flat, but the caller (or a `@RestControllerAdvice`) can't tell a business rule violation from a bug, so it can't return 409 for "seat already booked" and 500 for a real failure. Use domain exceptions (`SeatAlreadyBookedException`) that carry structured data. Also: comparing a boolean with `== false` or `== true` is redundant and one typo away from `=`; write `!user.active()`.
:::

### Fewer structures for the reader to hold

The next slide comes from "Write Clean Code to Reduce Cognitive Load" (Google Testing Blog, 2023): a `while` loop holding an `if / else if` plus an `if` with a `break` (5 structures, 9 edges) is harder to retain than a loop that calls one helper (3 structures, 5 edges) plus the helper itself (2 structures, 4 edges). The total barely shrinks, but **each place** the reader looks at is smaller. A similar example:

```java
// Before: one loop both chooses the service action and handles alerts
for (Room r : rooms) {
    if (!r.occupied()) continue;
    if (r.vip()) {
        log.add("warm");
    } else if (r.guestOnPhone()) {
        log.add("quiet");
    }
    if (r.hasAllergyRisk()) {
        log.add("alert");
        break;
    }
}

// After: the loop tells the story, the helper owns the choice
for (Room room : rooms) {
    if (!room.occupied()) continue;
    comfortAction(room).ifPresent(log::add);
    if (room.hasAllergyRisk()) {
        log.add("alert");
        break;
    }
}

static Optional<String> comfortAction(Room room) {
    if (room.vip()) return Optional.of("warm");
    if (room.guestOnPhone()) return Optional.of("quiet");
    return Optional.empty();
}
```

I ran both versions on 2,000 randomly generated sets of rooms and compared the output: identical. Control-flow refactors should always come with an automated comparison like that. Two more techniques worth having: extract long conditions into named methods (`isEligibleForRefund(order)`), and replace an `if / else if` chain on one variable with a `switch` expression.

:::til[Cognitive complexity is not cyclomatic complexity]{level=mid}
**Cyclomatic complexity** (McCabe, 1976) counts independent paths: each `if`, `case` and `&&` adds one. It estimates **how many tests you need**, but scores a flat 10-branch `switch` the same as 10 nested `if`s. **Cognitive complexity** (SonarSource, 2017) measures **how hard code is to read**: each structure adds one, **plus an extra increment per nesting level**, while `else if` and a run of the same boolean operator count once. Sonar's rule `java:S3776` flags methods above 15 by default; putting that threshold in CI turns "don't nest deeply" into an automated check.
:::

## Exercises

### Exercise 1: Rename

Task (my own, in the spirit of the slide): rename this so it needs no comment.

```java
// returns active users who logged in within d days
List<User> get(List<User> l, int d) {
    List<User> r = new ArrayList<>();
    for (User u : l) if (u.getS() == 1 && u.getLl().isAfter(LocalDate.now().minusDays(d))) r.add(u);
    return r;
}
```

Solution:

```java
List<User> activeUsersLoggedInWithin(List<User> users, Duration window, LocalDate today) {
    LocalDate cutoff = today.minusDays(window.toDays());
    return users.stream()
            .filter(User::isActive)
            .filter(user -> user.lastLoginDate().isAfter(cutoff))
            .toList();
}
```

`getS() == 1` (a magic number) becomes `isActive()`, `int d` becomes a `Duration` so the type carries the unit, and `LocalDate.now()` becomes a `today` parameter so the function is pure and testable. The comment is now redundant.

### Exercise 2: Flatten the shipping fee

Task: this function nests four levels deep and returns `-1` for a null cart. Flatten it, keeping results identical for valid input.

```java
static long feeNested(Cart c) {
    long fee = 0;
    if (c != null) {
        if (c.country().equals("VN")) {
            if (c.subtotal() >= 500_000) {
                fee = 0;
            } else {
                if (c.member()) fee = 15_000; else fee = 30_000;
            }
            if (c.express()) fee = fee + 20_000;
        } else {
            fee = 200_000;
            if (c.express()) fee = fee + 100_000;
        }
    } else {
        fee = -1;
    }
    return fee;
}
```

Solution:

```java
static final long FREE_SHIPPING_THRESHOLD = 500_000;

static long shippingFee(Cart cart) {
    Objects.requireNonNull(cart, "cart");
    if (!cart.country().equals("VN")) return 200_000 + (cart.express() ? 100_000 : 0);
    return domesticBaseFee(cart) + (cart.express() ? 20_000 : 0);
}

static long domesticBaseFee(Cart cart) {
    if (cart.subtotal() >= FREE_SHIPPING_THRESHOLD) return 0;
    return cart.member() ? 15_000 : 30_000;
}
```

I ran both functions on 40 combinations (5 subtotals around the threshold, 2 countries, member or not, express or not): identical. There is **one deliberate behaviour change**: a null cart now throws `NullPointerException` instead of returning `-1`. A magic `-1` fee is a bug waiting to happen (someone adds it to the order total). Changes like that must be called out in the PR and go in their own commit, not mixed into a "pure refactor" commit.

All code in sections 5 to 8 and both exercises was run on JDK 21 with automated checks.

## Interview questions

### Junior

:::interview[What is clean code, and why should a business care?]{level=junior}
Code that is easy to understand and easy to change. A business cares because of the cost per change: dirty code is cheap for a few weeks, then every feature costs more, bugs multiply and time to market slips. The goal is to minimise the human effort to build and maintain the system.
:::

:::interview[How do you name a boolean well?]{level=junior}
After the question the value answers, usually with `is`, `has` or `can`: `emailVerified`, `hasScope`, `canRefund`. Avoid neutral names like `flag` and negatives like `notDisabled`. A boolean method shouldn't be called `checkX()`, because it doesn't say what `true` means.
:::

:::interview[What is a guard clause?]{level=junior}
A check for an edge case at the top of a function that returns or throws immediately, so the happy path sits at the end without indentation. It replaces nested `if / else if / else` chains and makes the function read top to bottom.
:::

### Mid

:::interview[What is Command Query Separation, and are there exceptions?]{level=mid}
A method either changes state (a command) or returns information (a query), never both, so calling a query any number of times is safe. Deliberate exceptions are atomic operations like `putIfAbsent`, `incrementAndGet` and `poll`: splitting them would create a race between asking and acting.
:::

:::interview[What are Ousterhout's three symptoms of complexity?]{level=mid}
Change amplification (a simple change needs edits in many places), cognitive load (you must remember a lot to change things safely) and unknown unknowns (you don't know what you need to know, the worst one). The causes are dependencies and obscurity; inconsistency is the main source of unknown unknowns.
:::

:::interview[Is DRY always right?]{level=mid}
No. DRY is about knowledge, not characters: two identical snippets that change for different reasons shouldn't be merged, and merging early produces wrong abstractions full of boolean flags. In practice I use the rule of three, but business rules and constants get merged immediately.
:::

:::interview[How can you tell a class violates SRP?]{level=mid}
Try naming it: if the most natural name is `Manager` or `Helper`, or needs an "And", it does too much. Other signs: it changes for unrelated reasons, its tests need too many mocks, groups of methods use disjoint groups of fields.
:::

### Senior

:::interview[The slide adds UPDATE support by subclassing the SELECT generator. What would your review comment be?]{level=senior}
The inheritance is wrong in meaning (an UPDATE is not a kind of SELECT) and breaks Liskov: code expecting a SELECT generator may receive one that emits UPDATE, and the subclass drags along fields it doesn't use. The right shape is siblings under a common abstraction; in Java 21, a `sealed interface SqlStatement` with `record`s and pattern-matching `switch` so the compiler checks exhaustiveness.
:::

:::interview[How do cognitive and cyclomatic complexity differ, and how do you use them?]{level=senior}
Cyclomatic complexity counts independent paths, which helps estimate tests, but doesn't distinguish a flat `switch` from nested `if`s. Cognitive complexity adds increments for nesting depth, so it tracks readability better. I set a cognitive complexity threshold (Sonar's default for Java is 15) as a quality gate on new code, without forcing a rewrite of old code.
:::

:::interview[How would you bring clean code into a team with a legacy codebase?]{level=senior}
Not with a rewrite. Put a few conventions into tooling (formatter, a quality gate on new code only), leave code a bit cleaner every time you touch it, refactor behind characterization tests and keep refactoring commits separate from behaviour changes. Prioritise the files that change most often according to git history, where complexity costs the most.
:::

## Useful phrases for interviews

- "I treat clean code as a way to keep the cost of the next change low, not as an aesthetic goal."
- "This method mixes two levels of abstraction, so I'd extract the low-level part behind a name."
- "Duplication is cheaper than the wrong abstraction, so I wait for a third occurrence before merging."
- "A guard clause keeps the happy path at the lowest indentation level."
- "The name `checkScope` doesn't tell me what `true` means; I'd rename it after the question it answers."
- "This breaks command-query separation: it reads like a query but it mutates state."
- "I'd model these variants as a sealed interface so the compiler tells us every place to update."
- "We gate new code on cognitive complexity rather than trying to fix the whole legacy codebase at once."

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
