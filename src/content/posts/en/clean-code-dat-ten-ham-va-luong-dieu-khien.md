---
title: "Code that humans and AI can read: naming, functions and control flow"
description: "Why readability sets the cost of change when your code's readers include both teammates and AI agents: Ousterhout's view of complexity, naming after questions, single-purpose functions, flat control flow, and how to review refactors written by AI."
date: 2026-11-18
area: oop-design
level: mid
kind: concept
series: backend-advanced
tags: [clean-code, readability, naming, guard-clause, cognitive-complexity, single-responsibility]
---

> **Clean code** series: **1. Code that humans and AI can read** · [2. Error handling, boundaries and refactoring](/en/posts/clean-code-loi-boundary-va-refactor)

:::summary
```mermaid
flowchart TD
  C["Clear names, one-job<br/>functions, flat flow"] --> H["People<br/>understand"]
  C --> A["AI<br/>guesses right"]
  H --> K["One correct change"]
  A --> K
```

- Code is read far more than written; its readers now include AI agents, which guess what they can't see from names.
- Readable code is **easy to understand** and **easy to change**; dirty code is only cheaper for a few weeks.
- Complexity comes from dependencies and obscurity; its worst symptom is unknown unknowns.
- Names answer a question (`hasScope`, not `checkScope`); functions do one thing; guard clauses flatten the flow.
- Consistency, and rules the compiler and linter enforce, beat rules that live only in someone's head.

**Read on if:** your team uses AI to write or review code, or your PRs keep getting "what does this function do?".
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

## 1. The real problem

The free-shipping threshold `500_000` is hard-coded in a controller, the pricing service and an email template. You ask an AI to change it to 300,000; it edits the two files it opened and reports done. Two weeks later customers complain the email still shows the old threshold.

## 2. Why it matters

**Key idea:** the cost of code is paid when you change it: whoever changes it (person or agent) must find every related place, and complexity makes them miss some.

According to John Ousterhout, **complexity** has two sources: **dependencies** (code that can't be changed in isolation) and **obscurity** (important information is hidden).

```mermaid
flowchart TD
  C["Complexity"] --> D["Dependencies"]
  C --> O["Obscurity"]
  D --> A["Change amplification"]
  D --> L["Cognitive load"]
  O --> I["Inconsistency"]
  I --> U["Unknown unknowns"]
```

| Symptom | For a human reader | For an AI agent |
| --- | --- | --- |
| **Change amplification** (one change, many edits) | changing the threshold edits three files | edits what it sees, misses what it doesn't |
| **Cognitive load** (too much to hold) | call order, which flag is set, which field can be null | has to load many files into context, easy to miss a constraint |
| **Unknown unknowns** (you don't know what you need to know) | two weeks later you find the place you missed | no name or type leads there, so it never looks |

Agents find code through text search and read it by name. With one concept under two names (`findBy`, `getBy`), it copies whichever it meets first. So **consistency beats "most correct"**.

## 3. Mental model

**Key idea:** write for a reader who sees one screen and can't ask the author; whatever they need to know must live in names, types and compiler errors.

The hard part is knowing when **not** to follow a rule:

| Technique | Use when | Don't use when |
| --- | --- | --- |
| Extract a function | `// step 2` comments carve the body, deep nesting | a 60-line sequential function with no nesting already reads well |
| Merge duplicates (DRY) | constants and business rules: merge immediately | two snippets alike but changing for different reasons; wait for the third |
| Interface, abstraction | there are already two real implementations | "for future extension" (over-engineering) |
| `sealed interface` + `record` | a fixed set of variants you own | plugins that others extend |
| "Dirty" code for performance | a hot path you measured with a profiler | you haven't measured |
| Quick and messy | a prototype you'll throw away | code that will live in production |

## 4. In Java

**Key idea:** four habits cover most of it: names after questions, one-job functions, guard clauses, and letting the compiler keep track of variants.

| Rule | Poor | Good |
| --- | --- | --- |
| Name booleans after the question | `checkScope()` | `hasScope(token, "orders:write")` |
| Classes are roles | `DiscountManager` | `DiscountCalculator` |
| Distinguish by attribute | `CacheImpl`, `ICache` | `LocalCache`, `RemoteCache` |
| One word per concept | `find` here, `get`/`fetch` there | only `find` |

```java
// One job per function (CQS): a query changes nothing, a failing command throws
boolean hasStock(String sku, int qty) {
    return stock.getOrDefault(sku, 0) >= qty;
}

// Guard clauses: stop edge cases first, happy path last and unindented
public Booking createBooking(User user, Seat seat) {
    if (!user.active()) throw new UserInactiveException(user.id());
    if (seat.booked()) throw new SeatAlreadyBookedException(seat.number());
    return new Booking(user.id(), seat.number());
}
```

New variants are sibling classes (`sealed interface` + `record`) so the compiler flags every `switch` that misses one. Other languages: Go uses `if err != nil { return err }` as a guard clause; TypeScript uses a discriminated union instead of `sealed`; C# has `record` and pattern-matching `switch`. All code in this post was run on JDK 21 with automated checks.

::::deep[Why it matters: the four "-ables" and the economics of dirty code]
The reason is the cost of change: clean code grows close to linearly, dirty code almost exponentially, and the curves cross after weeks.

| The "-ables" | Meaning |
| --- | --- |
| **Readable** | a newcomer understands a function without asking the author |
| **Maintainable** | changing one business rule touches one place |
| **Testable** | logic can be tested without a database, Kafka or a real clock |
| **Scalable** (as a codebase) | adding people and features does not slow everyone down |

- Quick-and-dirty code is cheaper for a few weeks, then every feature costs more and breaks more things nearby; that is the shared root of too many bugs and slow time to market. The cost curves cross after weeks, not years.
- Brian Foote and Joseph Yoder: if you think good architecture is expensive, try bad architecture.
- The end goal, as in Robert C. Martin's clean architecture, is to **minimise the human effort** needed to build and maintain the system; clean code is only a means.
- Picture it: a shared kitchen: cleaning up right away takes minutes, letting it pile up means every meal starts with cleaning.

:::tradeoff[Clean code, performance and time to market]{level=mid}
- **vs performance**: usually no conflict, because HotSpot's JIT inlines small methods. Real conflicts only appear on hot paths you have measured with a profiler: optimise locally, hide the "dirty" part behind a clear name, leave a comment with the numbers, keep a JMH benchmark.
- **vs delivery speed**: if you take on technical debt to hit a deadline, record it as a ticket with an owner and a due date.
- Rule of thumb: throwaway prototypes can be quick; code that will live in production is written clean from the start.
:::
::::

::::deep[Complexity: the full diagram, examples and Ousterhout's definition]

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

- John Ousterhout (*A Philosophy of Software Design*): complexity is anything that makes code hard to understand or modify. Dependencies means code can't be understood or changed in isolation.
- The second root is subjective: a **missing sense of beauty** (not asking "why", not reading code).
- Threshold example: `500_000` hard-coded in a controller, the pricing service and an email template; unknown unknowns example: a fourth place using the old constant. Cognitive load: call order, which flag is set where, which field can be null.
- When one concept is handled two ways, readers can't reason from one place to another; when `findBy` and `getBy` have different semantics, every case they forget to check is a bug. To change a convention, change it everywhere or draw a clear boundary.
::::

::::deep[How to practise, a coding routine, OCP and DIP]
Practise along the two halves of the definition, and don't build more than you need.

| Half | Practise with |
| --- | --- |
| Easy to understand | naming, conventions, formatting, code review, static analysis (Checkstyle, Sonar, Error Prone) |
| Easy to change | design principles, design patterns, unit tests, refactoring |

**KISS**: break the problem into small pieces, and **don't over-engineer**: an interface with a single implementation "for future extension" rarely pays for itself.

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

::::deep[Naming: the full table and the `scope` vs `isScope` example]
Names state a role or an action, distinguish by attribute, and use one word per concept.

| Rule | Poor | Good |
| --- | --- | --- |
| Classes are role nouns, methods are verbs | `DiscountManager` | `DiscountCalculator`, `reserveSeat` |
| Distinguish by attribute | `CacheImpl`, `ICache` | `Cache` with `LocalCache`, `RemoteCache` |
| Avoid vague names | `data`, `info`, `tmp`, `msg1`/`msg2` | `requestMessage`/`replyMessage` |
| Pronounceable | `genymdhms` | `generationTimestamp` |
| No type prefixes | `strName`, `listUsers` | `users`, `ordersById` |
| Consistent vocabulary | `find` in repositories, `get`/`fetch` elsewhere | only `find` |

`boolean isScope = checkScope();` is often praised over `boolean scope = ...`, but it still doesn't say scope of **what**, or what `true` **means**.

:::pitfall[A boolean `checkX()` method doesn't say what `true` means]{level=mid}
Name it after the question: `boolean withinScope = isWithinTokenScope(requiredScope);` or `hasScope(token, "orders:write")`. Keep `check`/`validate` for methods that return `void` and throw on violation.
:::

- Names are the only documentation every reader actually reads. Phil Karlton: the two hard things are cache invalidation and naming.
- `CacheImpl` or `ICache` says nothing about the difference from `Cache`.
- Type prefixes become lies when the type changes; `msg1`/`msg2` are probably `requestMessage`/`replyMessage`.
- `checkScope()` could mean "validate and throw", "true if valid" or "true if there is a problem"; callers have to open the code. `is` only tells you it's a boolean.
::::

::::deep[Functions: stepdown, CQS, size, pure functions and DRY]
A function reads top to bottom like a story, does one thing, and never both changes state and answers.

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
| **Avoid deep nesting** | of both `if`s and callbacks |
| **DRY** | about **knowledge**, not **characters** |

:::tradeoff[DRY and the wrong abstraction]{level=senior}
- **Merge early**: the shared function grows boolean flags and `if (isForAdmin)` branches.
- **Rule of three**: merge on the third occurrence, when you see what is truly shared.
- **Always merge immediately**: constants and business rules (shipping threshold, tax formula).
:::

- The stepdown rule lets readers stop at the detail level they need. No surprising side effects.
- Splitting query and command in a concurrency primitive creates a race between asking and acting; CQS is a rule for business code, not for concurrency primitives.
- "40 lines, at most 3 parameters" is only a heuristic: a 60-line sequential function with no nesting can be easier to read than five 12-line functions that jump around. Real signals to split: `// step 2` comments carving the body into chunks, or deep nesting.
- Pure functions read no clock and call no database: one-line `assertEquals` tests, safe in parallel.
- Two identical snippets that change for different reasons are not duplication.
- Merging early fails because the two callers later need different things, leaving a wrong abstraction nobody dares touch. Sandi Metz: duplication is far cheaper than the wrong abstraction.
- Rule of three: note the duplication the second time. Business constants merge immediately because duplicating them is guaranteed change amplification.
::::

::::deep[One level of abstraction per function (SLAP): the `createPizza` example]
Every statement in a function sits at the same level of abstraction (SLAP, Single Level of Abstraction Principle). A long `createPizza` function (make the base, choose toppings by kind, wait for the oven, bake, box, slice) shrinks to three steps:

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
::::

::::deep[Control flow: guard clauses, helper functions and cognitive complexity]
Stop edge cases at the top of the function, and move branching into helper functions. A guard clause checks at the top and returns or throws immediately, instead of an `if / else if / else` chain that hides the happy path in the `else`. The "before" version of `createBooking`:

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
```

:::pitfall[Guard clauses that throw a generic `RuntimeException` leave callers helpless]{level=mid}
Throw `new RuntimeException("User is not active")` and a `@RestControllerAdvice` can't tell a business rule violation from a bug, so it can't return 409. Use domain exceptions (`SeatAlreadyBookedException`).
:::

- A common "after" version throws `RuntimeException`. Domain exceptions carry structured data. A generic exception erases the line between 409 for "seat already booked" and 500 for a real failure. The flow is flat, but callers can't handle it.
- `== false` or `== true` on a boolean is redundant and one typo away from `=`; write `!user.active()`.

Move branching into a named helper: the total barely shrinks, but **each place** you look at is smaller. Extract long conditions into named methods (`isEligibleForRefund(order)`); replace an `if / else if` chain on one variable with a `switch` expression.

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

I ran both versions on 2,000 randomly generated sets of rooms and compared the output: identical. Control-flow refactors should always come with an automated old-vs-new comparison.

:::til[Cognitive complexity is not cyclomatic complexity]{level=mid}
| | Cyclomatic (McCabe, 1976) | Cognitive (SonarSource, 2017) |
| --- | --- | --- |
| Counts | independent paths: each `if`, `case`, `&&` +1 | each structure +1, **plus an extra increment per nesting level** |
| Measures | **how many tests you need** | **how hard code is to read** |
| Note | a flat 10-branch `switch` = 10 nested `if`s | `else if` and a run of `&&` count once |

Sonar's rule `java:S3776` flags methods above 15; putting it in CI turns "don't nest deeply" into an automated check.
:::
::::

## 5. Working with AI

**Key idea:** AI repeats the conventions it sees; a consistent codebase gets correct AI code, a messy one gets its mess multiplied.

**Hand to the AI:** proposing a few names for you to choose from, splitting long functions, writing an old-vs-new comparison test before a refactor, explaining Sonar warnings. For a repo-wide rename, use the IDE's refactoring.

**Make the codebase readable for AI:** write conventions into the file agents read (`AGENTS.md`, `CLAUDE.md`), and let the linter and compiler fail CI (`java:S3776`, `sealed`). An agent can read a machine-reported error and fix it; a rule that lives in your head it can't.

**Check yourself in AI-written code:**

- [ ] New names say what `true` means, and reuse the existing vocabulary (`find`, no new `fetch`).
- [ ] No abstraction "for future extension": a one-implementation interface, a boolean flag parameter.
- [ ] No business constant is still duplicated: search the repo for the old value.
- [ ] A PR labelled "pure refactor" keeps behaviour; any behaviour change is called out and in its own commit.
- [ ] Domain exceptions, not a generic `RuntimeException`.
- [ ] An automated old-vs-new comparison exists, not just "the tests are still green".

At the repository level (AGENTS.md, fast tests, conventions checked by ArchUnit): [An AI-agent-friendly codebase](/en/posts/codebase-than-thien-voi-ai-agent).

**Sample prompt:**

```text
Refactor the shippingFee function below for readability without changing behaviour.
Repo conventions: guard clauses, domain exceptions, business constants as static final.
Before editing: write a test comparing old and new over every input combination (list them).
After editing: list EVERY behaviour difference, including null or invalid input.
Don't create new interfaces or classes.
```

## 6. Exercises for the AI era

**Key idea:** train judgment, not typing: review what an AI wrote and choose a design.

### Exercise 1: Review a "no behaviour change" refactor

An AI refactored the four-level-deep shipping fee function below, with the PR description "Pure refactor, no behaviour change". Find where behaviour did change, decide whether to keep it, then rewrite the PR description.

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

::::deep[The AI's version and the solution to Exercise 1]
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

There is **one behaviour change**: a null cart now throws `NullPointerException` instead of returning `-1`. Keep it, because a magic `-1` fee is a bug waiting to happen (someone adds it to the order total). But "no behaviour change" is false: changes like that must be called out in the PR and go in their own commit, not mixed into a "pure refactor" commit.
::::

### Exercise 2: Pick one of three names

Rename this function so the comment can go. The AI suggests: `getUsers(List<User> l, int d)`, `filterActiveUsers(List<User> users, int days)`, `activeUsersLoggedInWithin(List<User> users, Duration window, LocalDate today)`. Pick one, justify it, and fix the body too.

```java
// returns active users who logged in within d days
List<User> get(List<User> l, int d) {
    List<User> r = new ArrayList<>();
    for (User u : l) if (u.getS() == 1 && u.getLl().isAfter(LocalDate.now().minusDays(d))) r.add(u);
    return r;
}
```

::::deep[Solution to Exercise 2]
Pick the third suggestion:

```java
List<User> activeUsersLoggedInWithin(List<User> users, Duration window, LocalDate today) {
    LocalDate cutoff = today.minusDays(window.toDays());
    return users.stream()
            .filter(User::isActive)
            .filter(user -> user.lastLoginDate().isAfter(cutoff))
            .toList();
}
```

`getS() == 1` (a magic number) becomes `isActive()`, `int d` becomes a `Duration` so the type carries the unit, and `LocalDate.now()` becomes a `today` parameter so the function is pure and testable. The comment is now redundant. `filterActiveUsers` drops the login condition; `getUsers` says nothing.
::::

### Exercise 3: Choose between two designs

A SQL generator has a class that emits `SELECT`; now it needs `UPDATE`. An AI offers two designs: (A) `UpdateGenerator extends SelectGenerator`; (B) a `sealed interface SqlStatement` with sibling `record`s. Pick one and justify it; then name a case where an open interface beats `sealed`.

::::deep[Solution to Exercise 3: sibling classes, Liskov and the expression problem]
**SRP through the name:** if the most natural name is `OrderManager`, `OrderHelper` or needs an "And", the class does too much. **Open-Closed:** class `A` generates `SELECT` statements, now we need `UPDATE`; the obvious solution is `B extends A`.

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

- A class `A` (constants `DOMAIN`, `PORT`, a mutable `static String name` field, `method1()` to `method4()`) can't get a good name because it has no clear responsibility.
- It breaks Liskov because anything that accepts a `SelectGenerator` can now receive an object that emits `UPDATE`. The subclass also inherits SELECT-only things (columns, `ORDER BY`, `LIMIT`).
- Adding `Delete` is change amplification with the compiler as your guide. The original example in Robert C. Martin's *Clean Code*: `Sql` is an abstract base class; a new statement type is a new sibling, and existing classes stay untouched.
- `Update` rejects a missing `WHERE` in its own compact constructor. To branch on the type, use `switch (statement) { case Select s -> ...; case Update u -> ...; }` with no `default`.

:::tradeoff[Sealed interface or open interface for variants]{level=senior}
- **Sealed + pattern-matching switch**: a fixed set of variants you own (statement types, order states, payment results). Adding a variant makes the compiler point at every place to update; adding an operation (a new `switch`) doesn't touch the records.
- **Open interface + polymorphism**: variants extended by others (plugins, strategies registered through Spring). Adding a variant needs no changes to old code, but adding an operation means touching every implementation.
- This is the classic "expression problem": choose based on which axis changes more often.
:::
::::

## Remember

- [ ] Dirty code is only cheaper for a few weeks; readable code keeps the cost of change low, for humans and AI alike.
- [ ] Three symptoms: change amplification, cognitive load, unknown unknowns; consistency beats "most correct".
- [ ] Name a boolean after its question; a boolean `checkX()` is a bad name.
- [ ] CQS is for business code; `putIfAbsent` combines both on purpose to avoid races.
- [ ] DRY is about knowledge: rule of three, business constants merge immediately.
- [ ] New variants are sibling classes (`sealed interface`); guard clauses throw domain exceptions.
- [ ] Review an AI refactor by finding every behaviour change and asking for an old-vs-new comparison.

Further reading for the AI era: [Reviewing AI-written code](/en/posts/duyet-code-ai-viet), a risk-based checklist and automated gates for agent-opened PRs.

## Useful phrases for interviews

- "I treat clean code as a way to keep the cost of the next change low, not as an aesthetic goal."
- "This method mixes two levels of abstraction, so I'd extract the low-level part behind a name."
- "Duplication is cheaper than the wrong abstraction, so I wait for a third occurrence before merging."
- "A guard clause keeps the happy path at the lowest indentation level."
- "The name `checkScope` doesn't tell me what `true` means; I'd rename it after the question it answers."
- "This breaks command-query separation: it reads like a query but it mutates state."
- "I'd model these variants as a sealed interface so the compiler tells us every place to update."
- "We gate new code on cognitive complexity rather than trying to fix the whole legacy codebase at once."
