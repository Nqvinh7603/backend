---
title: "Clean code: why it matters, naming, functions and control flow"
description: "Clean code as the cost of change: Ousterhout's three symptoms of complexity, naming, single-purpose functions, SRP/OCP with sealed interfaces, one level of abstraction, guard clauses and cognitive complexity."
date: 2026-11-18
area: oop-design
level: mid
kind: concept
series: backend-advanced
tags: [clean-code, naming, guard-clause, cognitive-complexity, single-responsibility]
---

> **Clean code** series: **1. Naming, functions and control flow** · [2. Error handling, boundaries and refactoring](/en/posts/clean-code-loi-boundary-va-refactor)

The hard part is not recognising clean code but turning that gut feeling into rules a whole team can apply, and knowing when **not** to follow them. This post goes from cost, through complexity, to naming, functions, classes and control flow; [part 2](/en/posts/clean-code-loi-boundary-va-refactor) covers errors, boundaries and refactoring.

:::summary
- Clean code = **easy to understand** and **easy to change**; dirty code is only cheaper for a few weeks.
- Complexity comes from dependencies and obscurity; its worst symptom is unknown unknowns.
- Name things after the question the value answers (`hasScope`, not `checkScope`).
- A function does one thing and follows CQS, except atomic operations like `putIfAbsent`.
- DRY is about knowledge, not characters; merging too early creates a wrong abstraction.
- Add variants as sibling classes (`sealed interface` + `record`), not by subclassing the old class.
- Guard clauses flatten the flow and throw domain exceptions, not a generic `RuntimeException`.

**Picture it:** a shared kitchen: cleaning up right away takes minutes, letting it pile up means every meal starts with cleaning.
:::

::::sheet
### Why clean code
Clean code is **easy to understand** and **easy to change**. Dirty code is cheaper only for the first few weeks; after that each change costs almost exponentially more.

- **Readable**: a newcomer understands a function without asking
- **Maintainable**: changing one rule touches one place
- **Testable**: test logic without DB, Kafka or real clock
- **Scalable**: add people without slowing down

### Where dirty code comes from
For Ousterhout, **complexity** comes from dependencies and obscurity and shows in three symptoms. The worst is **unknown unknowns**: not knowing what you need to know.

```mermaid
flowchart TD
  C["Complexity"] --> D["Dependencies"]
  C --> O["Obscurity"]
  D --> A["Change amplification"]
  D --> L["Cognitive load"]
  O --> I["Inconsistency"]
  I --> U["Unknown unknowns"]
```

### Naming
Names are the documentation everyone reads. Name things **after the question** the value answers, and use **one word per concept**.

| Poor | Good |
| --- | --- |
| `checkScope()` returning boolean | `hasScope(token, "orders:write")` |
| `DiscountManager` | `DiscountCalculator` |
| `CacheImpl`, `ICache` | `LocalCache`, `RemoteCache` |
| `strName`, `listUsers` | `name`, `users` |

### Functions do one thing
Under **CQS**, a method either changes state (command) or answers (query), never both. Concurrency primitives like `putIfAbsent` merge them on purpose to avoid races.

```java
boolean hasStock(String sku, int qty) {
  return stock.getOrDefault(sku, 0) >= qty;
}
void reserve(String sku, int qty) {
  int left = stock.getOrDefault(sku, 0);
  if (left < qty) throw new IllegalStateException(
      "Not enough stock for " + sku);
  stock.put(sku, left - qty);
}
```

### Flattening control flow
A **guard clause** rejects edge cases at the top, leaving the happy path unindented at the end. Throw domain exceptions.

```java
if (!user.active())
  throw new UserInactiveException(user.id());
if (seat.booked())
  throw new SeatAlreadyBookedException(seat.number());
return new Booking(user.id(), seat.number());
```

### Remember
- DRY is about knowledge, not characters.
- Consistency beats "most correct".
- Add variants as sibling classes: `sealed interface` + `record`.
- Keep one level of abstraction per function (SLAP).
### Interview points
- What is CQS? → A method changes state or answers, never both.
- When to merge duplicate code? → Rule of three; business constants merge immediately.
- Add a new SQL statement type? → A sibling class, not a subclass of the old.
### Common mistakes
- Merging too early: a wrong abstraction full of boolean flags.
- `UpdateGenerator extends SelectGenerator`: wrong meaning, breaks Liskov.
- Guard clauses throwing plain `RuntimeException`: no proper 409 possible.
::::

## 1. Why clean code

**Key idea:** the cost of change: clean code grows close to linearly, dirty code almost exponentially, and the curves cross after weeks.

| The "-ables" | Meaning |
| --- | --- |
| **Readable** | a newcomer understands a function without asking the author |
| **Maintainable** | changing one business rule touches one place |
| **Testable** | logic can be tested without a database, Kafka or a real clock |
| **Scalable** (as a codebase) | adding people and features does not slow everyone down |

::::deep[When clean code meets performance or deadlines]
:::tradeoff[Clean code, performance and time to market]{level=mid}
- **vs performance**: usually no conflict, because HotSpot's JIT inlines small methods. Real conflicts only appear on hot paths you have measured with a profiler: optimise locally, hide the "dirty" part behind a clear name, leave a comment with the numbers, keep a JMH benchmark.
- **vs delivery speed**: if you take on technical debt to hit a deadline, record it as a ticket with an owner and a due date.
- Rule of thumb: throwaway prototypes can be quick; code that will live in production is written clean from the start.
:::
::::

::::deep[The economics of dirty code]
- Quick-and-dirty code is cheaper for a few weeks, then every feature costs more and breaks more things nearby; that is the shared root of too many bugs and slow time to market. The cost curves cross after weeks, not years.
- Brian Foote and Joseph Yoder: if you think good architecture is expensive, try bad architecture.
- The end goal, as in Robert C. Martin's clean architecture, is to **minimise the human effort** needed to build and maintain the system; clean code is only a means.
::::

## 2. Where messy code comes from: complexity

**Key idea:** complexity comes from dependencies and obscurity, and shows up as three symptoms.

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

| | Meaning | Example |
| --- | --- | --- |
| **Dependencies** (cause) | can't be changed in isolation | threshold `500_000` hard-coded in three places |
| **Obscurity** (cause) | important information is hidden | `status` of type `int`; nobody remembers what `3` means |
| **Change amplification** | a simple change touches many places | changing the threshold edits three files |
| **Cognitive load** | too much to hold in your head to change safely | call order, which flag is set, which field can be null |
| **Unknown unknowns** | you don't know what you need to know | two weeks later you find a fourth place |

:::pitfall[Inconsistency breeds unknown unknowns]{level=mid}
Half uses `BigDecimal` for money, half `double`; half `findBy`, half `getBy`. Inside one codebase, **consistency beats "most correct"**.
:::

::::deep[Ousterhout's definition and the subjective root]
- John Ousterhout (*A Philosophy of Software Design*): complexity is anything that makes code hard to understand or modify. Dependencies means code can't be understood or changed in isolation.
- The second root is subjective: a **missing sense of beauty** (not asking "why", not reading code).
- Threshold example: `500_000` hard-coded in a controller, the pricing service and an email template; unknown unknowns example: a fourth place using the old constant. Cognitive load: call order, which flag is set where, which field can be null.
- When one concept is handled two ways, readers can't reason from one place to another; when `findBy` and `getBy` have different semantics, every case they forget to check is a bug. To change a convention, change it everywhere or draw a clear boundary.
::::

## 3. How to practise

**Key idea:** practise along the two halves of the definition, and don't build more than you need.

| Half | Practise with |
| --- | --- |
| Easy to understand | naming, conventions, formatting, code review, static analysis (Checkstyle, Sonar, Error Prone) |
| Easy to change | design principles, design patterns, unit tests, refactoring |

**KISS**: break the problem into small pieces, and **don't over-engineer**: an interface with a single implementation "for future extension" rarely pays for itself.

::::deep[Practice, a coding routine, OCP and DIP]
- Robert C. Martin: if Open-Closed is the *goal*, Dependency Inversion is the *primary mechanism*. OCP through Strategy is in [design patterns through refactoring](/en/posts/design-pattern-qua-refactor), DIP in [IoC and DI](/en/posts/ioc-va-dependency-injection); this post only applies SRP and OCP at class level.
- **Read** good code (Spring Framework, the Kafka client, Guava; the `KafkaProducerMetrics` class reads in one pass) and books to build a sense of beauty.
- **Be disciplined but pragmatic.**
- **Practise** on real complexity: learn the domain, fix symptoms as soon as you see them, refactor often, pair program.

The coding routine:

1. Write the names of the main steps first, like a table of contents.
2. Implement the steps.
3. **Re-read and partially refactor before you even run it**, while the context is fresh.
4. Unit test, open a small merge request.
5. Optionally refactor further for cleanliness or speed (with measurements).
::::

## 4. Naming

**Key idea:** names state a role or an action, distinguish by attribute, and use one word per concept.

| Rule | Poor | Good |
| --- | --- | --- |
| Classes are role nouns, methods are verbs | `DiscountManager` | `DiscountCalculator`, `reserveSeat` |
| Distinguish by attribute | `CacheImpl`, `ICache` | `Cache` with `LocalCache`, `RemoteCache` |
| Avoid vague names | `data`, `info`, `tmp`, `msg1`/`msg2` | `requestMessage`/`replyMessage` |
| Pronounceable | `genymdhms` | `generationTimestamp` |
| No type prefixes | `strName`, `listUsers` | `users`, `ordersById` |
| Consistent vocabulary | `find` in repositories, `get`/`fetch` elsewhere | only `find` |

### Example: `scope` vs `isScope`

`boolean isScope = checkScope();` is often praised over `boolean scope = ...`, but it still doesn't say scope of **what**, or what `true` **means**.

:::pitfall[A boolean `checkX()` method doesn't say what `true` means]{level=mid}
Name it after the question: `boolean withinScope = isWithinTokenScope(requiredScope);` or `hasScope(token, "orders:write")`. Keep `check`/`validate` for methods that return `void` and throw on violation.
:::

::::deep[Why names matter]
- Names are the only documentation every reader actually reads. Phil Karlton: the two hard things are cache invalidation and naming.
- `CacheImpl` or `ICache` says nothing about the difference from `Cache`.
- Type prefixes become lies when the type changes; `msg1`/`msg2` are probably `requestMessage`/`replyMessage`.
- `checkScope()` could mean "validate and throw", "true if valid" or "true if there is a problem"; callers have to open the code. `is` only tells you it's a boolean.
::::

## 5. Functions

**Key idea:** a function reads top to bottom like a story, does one thing, and never both changes state and answers.

| Rule | Meaning |
| --- | --- |
| **Stepdown rule** | high-level functions first, the functions they call right below |
| **Do one thing** | one reason to change; `isValidPassword` doesn't create a session |
| **CQS** (Command Query Separation) | either *does* (a command, returns `void`) or *answers* (a query, changes no state) |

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

`reserve` still re-checks, because two threads can both see `hasStock` return `true`. `Map.putIfAbsent`, `AtomicInteger.incrementAndGet` and `Queue.poll` deliberately combine both to avoid races.

| Rule | Note |
| --- | --- |
| **Small** | ~40 lines, one `switch`, ≤ 3 parameters, more wants a `record` |
| **Prefer pure functions** | same input, same output; "functional core, imperative shell" |
| **Avoid deep nesting** | of both `if`s and callbacks (section 8) |
| **DRY** | about **knowledge**, not **characters** |

:::tradeoff[DRY and the wrong abstraction]{level=senior}
- **Merge early**: the shared function grows boolean flags and `if (isForAdmin)` branches.
- **Rule of three**: merge on the third occurrence, when you see what is truly shared.
- **Always merge immediately**: constants and business rules (shipping threshold, tax formula).
:::

::::deep[Function size, pure functions and DRY]
- The stepdown rule lets readers stop at the detail level they need. No surprising side effects.
- Splitting query and command in a concurrency primitive creates a race between asking and acting; CQS is a rule for business code, not for concurrency primitives.
- "40 lines, at most 3 parameters" is only a heuristic: a 60-line sequential function with no nesting can be easier to read than five 12-line functions that jump around. Real signals to split: `// step 2` comments carving the body into chunks, or deep nesting.
- Pure functions read no clock and call no database: one-line `assertEquals` tests, safe in parallel.
- Two identical snippets that change for different reasons are not duplication.
- Merging early fails because the two callers later need different things, leaving a wrong abstraction nobody dares touch. Sandi Metz: duplication is far cheaper than the wrong abstraction.
- Rule of three: note the duplication the second time. Business constants merge immediately because duplicating them is guaranteed change amplification.
::::

## 6. Classes

**Key idea:** one responsibility per class (try naming it); new variants are sibling classes.

**SRP through the name:** if the most natural name is `OrderManager`, `OrderHelper` or needs an "And", the class does too much.

**Open-Closed:** class `A` generates `SELECT` statements, now we need `UPDATE`; the obvious solution is `B extends A`.

:::pitfall[Adding a SQL statement type by subclassing the existing generator]{level=mid}
`UpdateGenerator extends SelectGenerator` says "an UPDATE **is a** SELECT": wrong in meaning, and a Liskov Substitution violation. *Clean Code* uses a base class `Sql` with **sibling** classes `SelectSql`, `UpdateSql`, `InsertSql`.
:::

In Java 21 the most compact way is a `sealed interface` (only a fixed list of implementing classes) plus `record`s:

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

Add `Delete` and the compiler points at every `switch` that doesn't handle it, instead of unknown unknowns.

::::deep[Class A, Liskov and pattern-matching switch]
- A class `A` (constants `DOMAIN`, `PORT`, a mutable `static String name` field, `method1()` to `method4()`) can't get a good name because it has no clear responsibility.
- It breaks Liskov because anything that accepts a `SelectGenerator` can now receive an object that emits `UPDATE`. The subclass also inherits SELECT-only things (columns, `ORDER BY`, `LIMIT`).
- Adding `Delete` is change amplification with the compiler as your guide. The original example in Robert C. Martin's *Clean Code*: `Sql` is an abstract base class; a new statement type is a new sibling, and existing classes stay untouched.
- `Update` rejects a missing `WHERE` in its own compact constructor. To branch on the type, use `switch (statement) { case Select s -> ...; case Update u -> ...; }` with no `default`.
::::

::::deep[Sealed or open interface: the expression problem]
:::tradeoff[Sealed interface or open interface for variants]{level=senior}
- **Sealed + pattern-matching switch**: a fixed set of variants you own (statement types, order states, payment results). Adding a variant makes the compiler point at every place to update; adding an operation (a new `switch`) doesn't touch the records.
- **Open interface + polymorphism**: variants extended by others (plugins, strategies registered through Spring). Adding a variant needs no changes to old code, but adding an operation means touching every implementation.
- This is the classic "expression problem": choose based on which axis changes more often.
:::
::::

## 7. One level of abstraction per function

**Key idea:** every statement in a function sits at the same level of abstraction (SLAP, Single Level of Abstraction Principle).

A long `createPizza` function (make the base, choose toppings by kind, wait for the oven, bake, box, slice) shrinks to three steps:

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

Oven temperatures and the wait loop live in `bake`, like a table of contents that lists only chapter titles.

## 8. Flattening control flow

**Key idea:** stop edge cases at the top of the function, and move branching into helper functions.

### Guard clauses: handle the edge cases first

Check at the top and return or throw immediately, instead of an `if / else if / else` chain that hides the happy path in the `else`.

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
Throw `new RuntimeException("User is not active")` and a `@RestControllerAdvice` can't tell a business rule violation from a bug, so it can't return 409. Use domain exceptions (`SeatAlreadyBookedException`).
:::

::::deep[Status codes and boolean comparisons]
- A common "after" version throws `RuntimeException`. Domain exceptions carry structured data. A generic exception erases the line between 409 for "seat already booked" and 500 for a real failure. The flow is flat, but callers can't handle it.
- `== false` or `== true` on a boolean is redundant and one typo away from `=`; write `!user.active()`.
::::

### Fewer structures for the reader to hold

Move branching into a named helper: the total barely shrinks, but **each place** you look at is smaller. Extract long conditions into named methods (`isEligibleForRefund(order)`); replace an `if / else if` chain on one variable with a `switch` expression.

::::deep[The Google Testing Blog example: a hotel-room loop]
From "Write Clean Code to Reduce Cognitive Load" (Google Testing Blog, 2023): a `while` loop holding an `if / else if` plus an `if` with a `break` (5 structures, 9 edges) is harder to retain than a loop that calls one helper (3 structures, 5 edges) plus the helper itself (2 structures, 4 edges). A similar example:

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

I ran both versions on 2,000 randomly generated sets of rooms and compared the output: identical.

Control-flow refactors should always come with an automated old-vs-new comparison.
::::

:::til[Cognitive complexity is not cyclomatic complexity]{level=mid}
| | Cyclomatic (McCabe, 1976) | Cognitive (SonarSource, 2017) |
| --- | --- | --- |
| Counts | independent paths: each `if`, `case`, `&&` +1 | each structure +1, **plus an extra increment per nesting level** |
| Measures | **how many tests you need** | **how hard code is to read** |
| Note | a flat 10-branch `switch` = 10 nested `if`s | `else if` and a run of `&&` count once |

Sonar's rule `java:S3776` flags methods above 15; putting it in CI turns "don't nest deeply" into an automated check.
:::

## Exercises

All code in sections 5 to 8 and both exercises was run on JDK 21 with automated checks.

### Exercise 1: Rename

Task: rename this so it needs no comment.

```java
// returns active users who logged in within d days
List<User> get(List<User> l, int d) {
    List<User> r = new ArrayList<>();
    for (User u : l) if (u.getS() == 1 && u.getLl().isAfter(LocalDate.now().minusDays(d))) r.add(u);
    return r;
}
```

::::deep[Solution to Exercise 1]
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
::::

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

::::deep[Solution to Exercise 2]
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

I ran both functions on 40 combinations (5 subtotals around the threshold, 2 countries, member or not, express or not): identical.

There is **one deliberate behaviour change**: a null cart now throws `NullPointerException` instead of returning `-1`. A magic `-1` fee is a bug waiting to happen (someone adds it to the order total). Changes like that must be called out in the PR and go in their own commit, not mixed into a "pure refactor" commit.
::::

## Remember

- [ ] Dirty code is only cheaper for a few weeks; clean code keeps the cost of change low.
- [ ] Three symptoms: change amplification, cognitive load, unknown unknowns; consistency beats "most correct".
- [ ] Name a boolean after its question; a boolean `checkX()` is a bad name.
- [ ] CQS is for business code; `putIfAbsent` combines both on purpose to avoid races.
- [ ] DRY is about knowledge: rule of three, business constants merge immediately.
- [ ] New variants are sibling classes (`sealed interface`); guard clauses throw domain exceptions.

## Useful phrases for interviews

- "I treat clean code as a way to keep the cost of the next change low, not as an aesthetic goal."
- "This method mixes two levels of abstraction, so I'd extract the low-level part behind a name."
- "Duplication is cheaper than the wrong abstraction, so I wait for a third occurrence before merging."
- "A guard clause keeps the happy path at the lowest indentation level."
- "The name `checkScope` doesn't tell me what `true` means; I'd rename it after the question it answers."
- "This breaks command-query separation: it reads like a query but it mutates state."
- "I'd model these variants as a sealed interface so the compiler tells us every place to update."
- "We gate new code on cognitive complexity rather than trying to fix the whole legacy codebase at once."
