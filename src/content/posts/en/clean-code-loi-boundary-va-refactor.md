---
title: "Clean code: error handling, boundaries, tests and refactoring real code"
description: "The practical side of clean code: error-handling rules and checked vs unchecked exceptions, comments and formatting, tests without over-mocking, wrapping third-party SDKs behind adapters, the refactoring catalogue, and a checkout refactor whose golden master test caught a rounding bug."
date: 2026-11-18
area: oop-design
level: senior
kind: practice
series: backend-advanced
tags: [clean-code, refactoring, characterization-test, checked-exception, anti-corruption-layer]
---

> **Clean code** series: [1. Naming, functions and control flow](/en/posts/clean-code-dat-ten-ham-va-luong-dieu-khien) · **2. Error handling, boundaries and refactoring**

[Part 1](/en/posts/clean-code-dat-ten-ham-va-luong-dieu-khien) covered naming, functions, classes and control flow. This part goes where clean code breaks most often in practice: error paths, the boundary with other people's code, tests, and refactoring legacy code without changing its behaviour. The last section is the course homework, done by me: refactoring a legacy checkout function behind a golden master test, and what the automated comparison caught that eyes missed.

## 1. Error handling

### Four rules

**Write the `try / catch / finally` skeleton first.** When you write code that can fail (I/O, network calls, parsing), write the error-handling frame before the logic. It forces an early answer to: if this fails, what does the caller get? In modern Java, the `finally` part is almost always try-with-resources.

**Treat a `try` block like a transaction.** Either everything inside succeeds or the state is as it was. **A `catch` block must leave the program in a consistent state.**

:::pitfall[An exception halfway through leaves a half-updated object]{level=senior}
```java
void applyPromotion(Cart cart, Promotion promo) {
    cart.setDiscount(promo.amount());          // changed
    cart.setPromoCode(promo.code());           // changed
    inventory.reserveGift(promo.giftSku());    // throws
}
```
The caller catches the exception and carries on with a `Cart` that has the discount but no gift. Fix: do everything that can fail first and assign the new state once at the end, or use immutable objects (`cart.withPromotion(...)` returns a new one). For the database, let `@Transactional` roll back, and remember it cannot roll back an outbound HTTP call.
:::

**Messages with context.** The slide lists three parts: the type and severity of the failure; **where** it failed, as subject + verb + object; and **why**. Compare:

```java
throw new PaymentException("Error");                                    // useless when reading logs at 3 a.m.
throw new PaymentException("Failed to capture payment " + paymentId
        + " for order " + orderId + ": gateway returned 402 (insufficient funds)", cause);
```

The second one tells you immediately what broke, for which entity and why, and keeps the `cause` for the original stack trace. Keep sensitive data (card numbers, tokens) out of messages, because messages go straight into logs.

**Centralised handling.** Don't sprinkle `try/catch` blocks that log and rethrow at every layer (one error logged five times). Catch where you **can do something** (retry, fall back, translate to a domain error), and let everything else bubble up to one shared handler. In Spring that is a `@RestControllerAdvice` returning `ProblemDetail`, covered in depth in [Spring Boot error handling](/en/posts/xu-ly-loi-spring-boot); the exception basics are in [exceptions in Java](/en/posts/exception-trong-java).

### Checked or unchecked

The slide's summary:

| | Checked | Unchecked |
|---|---|---|
| Definition | Checked by the compiler; failures outside the program's control; methods must catch or declare `throws` | Not checked at compile time; usually logic errors; no `throws` needed |
| Pros | Reminds callers to handle them | Preserves encapsulation, low cost |
| Cons | Violates Open-Closed (a new `throws` at a low layer ripples up every signature), breaks encapsulation (leaks details like `SQLException`) | Easy to forget to handle |
| Use for | Critical libraries | General applications |

:::tradeoff[Checked or unchecked exceptions in application code]{level=senior}
- **Checked** fits failures the caller **routinely can** recover from on the spot, where a library's public API should force users to think about them (`IOException` when reading a user-chosen file). The cost: signatures propagate and the methods can't be used directly in lambdas or streams.
- **Unchecked** is the default in most modern frameworks: Spring translates `SQLException` into the unchecked `DataAccessException` hierarchy, and JPA and Kotlin have no checked exceptions. The cost: no compiler reminder, so you need centralised handling and documentation (`@throws` in Javadoc).
- In practice, for a Spring service: domain exceptions are unchecked and carry structured data; checked exceptions from libraries are wrapped **at the boundary** with their `cause`.
:::

Checked exceptions and lambdas don't mix, because `Function.apply` declares no `throws`. The clean fix is to wrap in one place:

```java
@FunctionalInterface
interface IOFunction<T, R> { R apply(T t) throws IOException; }

static <T, R> Function<T, R> uncheckedIO(IOFunction<T, R> f) {
    return t -> {
        try { return f.apply(t); }
        catch (IOException e) { throw new UncheckedIOException("I/O failed for " + t, e); }
    };
}

List<String> contents = paths.stream().map(uncheckedIO(Files::readString)).toList();
```

:::til[The JDK ships `UncheckedIOException` for wrapping `IOException`]{level=mid}
Since Java 8, `java.io.UncheckedIOException` is an unchecked exception whose constructor requires an `IOException` cause, and whose `getCause()` returns exactly `IOException`. The JDK uses it itself: `Files.lines(...)` and `BufferedReader.lines()` throw it when reading fails mid-stream. Using it instead of a home-made `RuntimeException(e)` lets callers further up still recognise an I/O failure, and the original cause (say, `NoSuchFileException`) is not lost.
:::

## 2. Comments and formatting

Comments **are** worth writing for complex algorithms, the reason behind a non-obvious decision ("`LinkedHashMap` because display order must follow insertion order"), and **summaries of the contract on public interfaces**: which parameters may be null, what is thrown, whether it is idempotent. They are **not** worth writing to explain what code does; rename or extract instead.

:::pitfall[Comments aren't compiled, so they end up lying]{level=mid}
Code gets edited, the comment next to it doesn't: `// retry 3 times` sits above a line that now reads `maxAttempts = 5`. Readers trust the comment and misdiagnose. Push information into places that get checked: a constant name (`MAX_PAYMENT_ATTEMPTS`), a type (`Duration` instead of `long timeoutMs`), a test (`shouldRetryFiveTimesBeforeGivingUp`). The comments that remain should say **why**, which code can't say for itself.
:::

Formatting is **for machines**: Spotless with google-java-format in the build (`spotlessCheck` fails CI on a formatting violation) and Checkstyle for naming conventions. Configure it once and never argue about braces in a review again.

## 3. Tests

The slide's two rules:

**Include only relevant details.** A test for "GOLD customers get 10% off above 1 million" shouldn't build an address and a date of birth. Use a test data builder with valid defaults: `anOrder().tier(GOLD).subtotal("1200000").build()`, so a reader sees at once which inputs drive the result.

**Don't overuse mocks.** Mocking every collaborator and `verify`-ing every call just restates the implementation: reordering internal calls turns the test red even though behaviour didn't change.

:::tradeoff[Mocks, fakes or real objects in unit tests]{level=senior}
- **Real objects**: for value objects and pure logic (`PriceCalculator`, `Voucher`). There is no reason to mock them.
- **Fakes** (simple working implementations, like a `HashMap` repository or `Clock.fixed`): for stateful dependencies. Tests assert on the end result instead of a call sequence, so they survive refactoring.
- **Mocks**: when the interaction **is** the behaviour under test (exactly one email sent, the right event published) and for slow or hard-to-build dependencies. If a test needs five mocks, the class probably does too much.
- Real integration (SQL, Kafka) is tested with Testcontainers rather than mocked JDBC.
:::

## 4. Boundaries: where your code meets other people's code

A boundary is wherever you call a library, a vendor SDK or another team's API: an **unpredictable** area, because they change versions and semantics and throw odd exceptions. The slide's advice: don't pass third-party objects around your system, don't accept or return them in your public APIs, buffer the boundary with an **adapter**, and write **learning tests**. The slide's picture is the hexagonal (ports and adapters) architecture.

Example: an SMS SDK from a vendor called "Acme" with its own types and checked exceptions carrying numeric codes.

```java
// Port: our language, our types
interface SmsSender { SmsResult send(PhoneNumber to, String text); }

sealed interface SmsResult {
    record Sent(String providerMessageId) implements SmsResult {}
    record Rejected(String reason) implements SmsResult {}
}

// Adapter: the only place that knows Acme exists
final class AcmeSmsSender implements SmsSender {
    private final AcmeSmsClient client;

    AcmeSmsSender(AcmeSmsClient client) { this.client = client; }

    public SmsResult send(PhoneNumber to, String text) {
        try {
            AcmeSmsResponse response = client.send(to.e164(), text, Map.of("priority", "high"));
            return new SmsResult.Sent(response.messageId);
        } catch (AcmeSmsException e) {
            if (e.vendorCode / 1000 == 4) {   // 4xxx: our fault, retrying won't help
                return new SmsResult.Rejected("provider rejected " + to.e164() + ": " + e.getMessage());
            }
            throw new SmsUnavailableException(
                    "Failed to send SMS to " + to.e164() + " via Acme (code " + e.vendorCode + ")", e);
        }
    }
}
```

Switching vendors means writing a new adapter without touching the service; service tests use a few-line fake `SmsSender`; the "4xxx means our fault" convention lives in one place. In DDD, when the other side is a whole different model (an ERP, a core banking system), this layer grows and is called an **anti-corruption layer**. The adapter pattern itself is in [Adapter and Factory](/en/posts/adapter-va-factory-pattern).

A **learning test** checks your assumptions about the library, not your own code: "the client throws 4001 for a non-E.164 number", "does the client retry by itself", "what is the default timeout". Rerun them when upgrading the SDK and you know immediately whether semantics changed.

:::pitfall[Once vendor types leak into the domain, you can't switch vendors]{level=senior}
When `AcmeSmsResponse` shows up in service signatures, in an entity (an `acme_status` column) or in a Kafka event, the vendor has become part of your domain. Switching vendors or upgrading the SDK's major version turns into a multi-week project. Early warning sign: the vendor's package imported outside the adapter folder. Enforce it mechanically: an ArchUnit rule "only `..adapter.sms..` may depend on `com.acme..`" running in CI.
:::

The adapter above (with a simulated SDK and a learning test) was run on JDK 21: a successful send returns `Sent`, and code 5003 is translated into `SmsUnavailableException` with the `cause` preserved.

## 5. Refactoring

Refactoring means changing internal structure **without changing observable behaviour**. The slide lists four groups of techniques from Martin Fowler's catalogue:

| Group | Example techniques | Concrete example |
|---|---|---|
| Composing methods | Extract Method, Replace Temp with Query, Inline | Extract `domesticBaseFee(cart)` from the fee function |
| Moving features between objects | Move Method, Extract Class, Hide Delegate | Move the line-amount calculation into `OrderLine.amount()` |
| Organizing data | Replace Magic Number with Constant, Replace Primitive with Object, Replace Type Code with Class | `"GOLD"` becomes `enum Tier`, `double` money becomes `BigDecimal` |
| Dealing with generalization | Replace Conditional with Polymorphism, Extract Interface, Replace Inheritance with Delegation | An `if (v.equals("SALE50"))` chain becomes `sealed interface Voucher` |

The slide also says "best practices: 3 in-depth classes, 10 files, unit tests" without explanation. I read it as a scope limit for one refactoring: don't go more than about three class levels deep or touch more than about ten files in one change, and have unit tests first. That fits this safe workflow:

1. **Characterization tests first**: record what the code *currently* does, including behaviour that looks like a bug.
2. **Small steps, run the tests after each**; if red, revert the step instead of debugging.
3. **Use the IDE's automated refactorings** (Extract Method, Rename, Change Signature): more reliable than hand edits, including at distant call sites.
4. **Keep refactoring commits separate from behaviour changes**, so the reviewer asks one question only: did behaviour change?

:::tradeoff[Refactor incrementally or rewrite in one go]{level=senior}
- **Incrementally** (a code-level strangler fig: wrap, replace piece by piece, delete the old): there is always a working version and each step is low-risk, but it takes discipline and there is a period where two ways coexist.
- **Rewrite**: tempting because it's "clean from day one", but you're chasing an old system that is still being changed, and you lose all the tacit knowledge hidden in odd `if` branches (often years of bug fixes). Rarely worth it unless the module is small and its behaviour is fully pinned by tests.
- Prioritise code that is **both complex and frequently changed** (measured by commits touching the file); ugly code nobody touches can stay.
:::

## 6. Case study: refactoring a checkout function

The course homework: refactor at least 300 lines of your own real code (several classes, business logic, the fewer comments the better, no getters/setters, nothing company-sensitive). I can't put work code on a blog, so I wrote a checkout function with every legacy "speciality" and refactored it following the workflow in section 5. About 365 lines in total: the old version is 95 lines, the new one about 205 lines across 6 files, and the golden master about 65 lines.

### The starting point

A method `process(Map<String, Object> req)` takes a map-shaped request and returns the string `"OK:<orderId>:<total>"` or `"ERROR:<code>"`. An excerpt:

```java
public String process(Map<String, Object> req) {
    String cid = (String) req.get("cid");
    String items = (String) req.get("items");   // "sku:qty:price;sku:qty:price"
    String v = (String) req.get("voucher");
    String t = (String) req.get("tier");
    String pm = (String) req.get("pm");
    double sub = 0;
    int cnt = 0;
    if (cid != null && !cid.isEmpty()) {
        if (items != null) {
            String[] arr = items.split(";");
            for (int i = 0; i < arr.length; i++) {
                try {
                    String[] p = arr[i].split(":");
                    int q = Integer.parseInt(p[1]);
                    double pr = Double.parseDouble(p[2]);
                    if (q > 0) { sub = sub + q * pr; cnt = cnt + q; }
                } catch (Exception e) {
                    // ignore bad item
                }
            }
            if (cnt == 0) return "ERROR:EMPTY";
            double d = 0;
            if (t != null) {
                if (t.equals("GOLD")) {
                    if (sub > 1000000) { d = sub * 0.1; } else { d = sub * 0.05; }
                } else if (t.equals("SILVER")) {
                    if (sub > 1000000) { d = sub * 0.05; }
                }
            }
            // ... vouchers SALE50 / PCT20 / FREESHIP, 30000 shipping, 5000000 COD limit,
            // payment method check, static counter++, DB.add(...), System.out.println(...)
```

Smells: one-letter names, magic numbers, `double` for money, `catch (Exception e)` swallowing errors, five levels of nesting, parsing/pricing/saving/logging mixed in one function, static state (`counter`, `DB`), and a result string callers have to parse again.

### Step 1: a golden master before touching anything

There were no tests, so I used a **golden master**: generate lots of inputs, run them through the old code, record the outputs, and every later version must produce **exactly** the same.

```java
List<Map<String, Object>> cases = cases(7, 20_000);   // fixed seed: same inputs every run

List<String> before = cases.stream().map(new legacy.OrderProcessor()::process).toList();

List<String> savedRows = new ArrayList<>();
AtomicInteger ids = new AtomicInteger(1000);
CheckoutService svc = new CheckoutService(
        (id, cid, total, pm) -> savedRows.add(id + "," + cid + "," + total + "," + pm),
        () -> "O" + ids.incrementAndGet());
List<String> after = cases.stream().map(svc::process).toList();
// compare before/after element by element, and savedRows with legacy.OrderProcessor.DB
```

The generator deliberately mixes in bad values: null or empty customer ids, item lines with missing fields, negative quantities, non-numeric prices, `1e5`, a fractional `7777.5`, unknown vouchers and tiers, unknown payment methods, orders big enough to hit the COD limit. The 20,000 cases split into 8,495 successes, 5,057 missing customers, 3,948 empty orders, 2,179 bad payment methods and 321 over the COD limit, so every branch is exercised.

### Steps 2 to 5: refactor step by step

In a real project each step below is its own commit with a green golden master (for this post I ran the golden master on the final version and on the experiments in the next section):

1. **Pull parsing out to the boundary**: `LegacyRequestParser` turns the untyped map into a typed `OrderRequest`; everything messy (casts, string splitting, the `"COD"` default) lives there.
2. **Organizing data**: `record OrderLine(sku, quantity, unitPrice)`, `enum Tier`, `enum PaymentMethod`, `BigDecimal` for money, named constants for every threshold.
3. **Replace conditional with polymorphism**: `sealed interface Voucher` with `FixedAmount`, `Percentage`, `FreeShipping` and a `Voucher.fromCode(code)` factory.
4. **Extract a pure core**: `PriceCalculator.price(request)` returns a `PriceBreakdown` (subtotal, two discounts, shipping), with no I/O and no state.
5. **Typed results, injected dependencies**: `sealed interface CheckoutResult` (`Placed`, `Rejected` with an `enum RejectReason`); the repository and id generator come in through the constructor. The old `process(map)` is now a one-line adapter for existing callers.

The service layer afterwards:

```java
CheckoutResult checkout(Map<String, Object> rawRequest) {
    return switch (parser.parse(rawRequest)) {
        case Parsed.Invalid invalid -> new CheckoutResult.Rejected(invalid.reason());
        case Parsed.UnknownPaymentMethod unknown -> new CheckoutResult.Rejected(UNSUPPORTED_PAYMENT_METHOD);
        case Parsed.Valid valid -> place(valid.request());
    };
}

private CheckoutResult place(OrderRequest request) {
    BigDecimal total = calculator.price(request).total();
    if (request.paymentMethod() == PaymentMethod.COD && total.compareTo(COD_LIMIT) > 0) {
        return new CheckoutResult.Rejected(RejectReason.COD_LIMIT_EXCEEDED);
    }
    long roundedTotal = total.setScale(0, RoundingMode.HALF_UP).longValueExact();
    String orderId = orderIds.get();
    repository.save(orderId, request.customerId(), roundedTotal, request.paymentMethod());
    return new CheckoutResult.Placed(orderId, roundedTotal);
}
```

Final result: **20,000 cases, 0 differences**, and the 8,495 "saved" rows are identical (run on JDK 21).

### What the golden master caught

Halfway through I tried a harmless-looking "improvement": round the tier discount to whole dong as soon as it's computed, because "money should be an integer". The golden master went red at once: **338 of 20,000 cases differed by one dong**.

:::pitfall[Rounding at an intermediate step shifts the total]{level=senior}
One case: 7 items at `7777.5`, a GOLD customer. Subtotal `54442.5`, 5% off is `2722.125`, plus `30000` shipping. The old code rounds **once at the end**: `81720.375` becomes `81720`. Rounding the discount first (`2722`) gives `81720.5`, which becomes `81721`. One dong times tens of thousands of orders is a reconciliation mismatch with the payment gateway and accounting. The rounding rule (at which step, `HALF_UP` or `HALF_EVEN`) is a **business rule** that must be written down and tested, not an implementation detail the person refactoring gets to decide.
:::

A green golden master doesn't mean identical behaviour for every input either. A probe with "weird" values the generator never produced:

| Item line | Old code | New code |
|---|---|---|
| `A:1:NaN` | `OK:...:0` (an order for 0 dong!) | `ERROR:EMPTY` |
| `A:1:19900d` | `OK:...:49900` (`Double.parseDouble` accepts a `d` suffix) | `ERROR:EMPTY` |
| `A:1: 19900` | `OK:...:49900` (leading whitespace ignored) | `ERROR:EMPTY` |
| `A:1:Infinity` | `ERROR:COD_LIMIT` | `ERROR:EMPTY` |
| `A:1:-50000` | `OK:...:-20000` | `OK:...:-20000` |

:::pitfall[A golden master only protects the inputs the generator produces]{level=senior}
20,000 green cases, yet four differences sat outside the generated input space: `Double.parseDouble` accepts `NaN`, `Infinity`, `d`/`f` suffixes and surrounding whitespace, while `new BigDecimal(String)` doesn't. Lesson: list the **places where a refactor swaps a library or a type** (here `double` to `BigDecimal`) and probe their edges separately; look at property-based testing (jqwik) to get edge values into the generator. And don't "fix" things in the same commit: record the differences as deliberate decisions.
:::

My decisions: a `NaN` price producing a 0-dong order is a bug and the new behaviour is better, so it stays, called out in the PR as a **deliberate behaviour change** with its own test. Negative prices create negative totals in both versions: a real bug, but fixing it is a commit **after** the refactor, so reviewers can see which is refactoring and which is a fix. The old code's `System.out` lines are not in the golden master; if any system reads that log, it needs pinning down too.

## 7. Code review

The last part of the slides (goals, checklist, process, attitude, TODO/NIT/OPTIONAL/FYI labels, PR size, resolving disagreements) is covered in depth in [effective code review](/en/posts/code-review-hieu-qua) and [resolving disagreements and sample reviews](/en/posts/code-review-bat-dong-va-review-mau). For a refactoring PR, the most important thing is to state "this commit doesn't change behaviour, and the golden master is the evidence", so the reviewer can focus on design.

## 8. Recap

Four "-ables"; abstraction reduces complexity; inconsistency breeds unknown unknowns; read and practise. And **clean code is not the goal.** It is balanced against delivery speed, how the team collaborates and performance. The old checkout function served for years before being refactored; the reason to refactor it was that it was **about to change a lot**, not that it was ugly.

## Exercises

### Exercise 1: Add a voucher type

Task: add a `BIG100` voucher worth 100,000 off orders of at least 1,000,000 (after the tier discount). Then answer: could a "buy 2 get 1 free" voucher be added the same way?

Solution: one line in the factory, without touching `PriceCalculator` or the service:

```java
case "BIG100" -> Optional.of(new FixedAmount(new BigDecimal("100000"), new BigDecimal("1000000")));
```

The golden master still shows 0 differences, and two dedicated tests ran: a 1,200,000 order comes to `1,100,000` (free shipping), a 900,000 order gets no discount. "Buy 2 get 1" can **not** be added that way: `discountOn(BigDecimal)` only sees a single number, while this voucher needs the individual lines, so the signature must become `discountOn(List<OrderLine>, BigDecimal)`. Abstractions are designed for the variants you know about; when a new variant breaks an assumption, change the abstraction deliberately instead of bolting on a flag.

## Interview questions

### Junior

:::interview[Why not just `catch (Exception e) {}` and move on?]{level=junior}
The error vanishes without a trace, the program carries on with bad data (a `NaN` price becomes a 0-dong order), and there are no logs to investigate. Catch only what you can handle, actually handle it, or let it bubble up to the shared handler.
:::

:::interview[What makes a good error message?]{level=junior}
What failed (the type of failure), for which entity (order id, file name), why (return code, bad value), and the original exception kept as the `cause`. No sensitive data such as card numbers or tokens.
:::

:::interview[When should you write a comment?]{level=junior}
To explain **why** (a non-obvious decision), for complex algorithms, and for the contract of public interfaces in Javadoc. Not to explain what code does; rename or extract a method instead.
:::

### Mid

:::interview[Checked or unchecked exceptions for business errors in a Spring service?]{level=mid}
Usually unchecked, carrying structured data and handled centrally with `@RestControllerAdvice`. Checked exceptions spread through every signature, don't work in lambdas, and Spring itself goes unchecked (`DataAccessException`). Checked exceptions from libraries get wrapped at the boundary with their `cause`.
:::

:::interview[What's wrong with heavy mocking in unit tests?]{level=mid}
Tests get coupled to the implementation: internal refactoring turns them red even though behaviour is unchanged, so people stop refactoring. Use real value objects and pure logic, fakes for stateful dependencies, and keep mocks for interactions that are the behaviour under test. Needing many mocks usually means the class does too much.
:::

:::interview[What is a learning test?]{level=mid}
A test that checks your understanding of a third-party library (what it throws on bad input, whether it retries, its default timeout), not your own code. Rerun them on upgrades to catch semantic changes before production does.
:::

### Senior

:::interview[How do you refactor a legacy function that has no tests?]{level=senior}
Golden master first: generate many inputs including bad ones, record the old code's output, and compare after every small step made with the IDE's refactoring tools; keep refactoring commits apart from behaviour changes. Add probes wherever a type or library is swapped, because a golden master only protects what the generator produces.
:::

:::interview[How do you wrap a vendor SDK, and why?]{level=senior}
Define a port in your own types (an `SmsSender` interface, an `SmsResult`), write an adapter that is the only place importing the SDK, translate their exceptions and error codes into your semantics and keep the `cause`. Switching vendors or upgrading a major version then only touches the adapter, and service tests use a fake. An ArchUnit rule in CI stops the leak.
:::

:::interview[A refactor shifted the total by one dong on 338 of 20,000 orders. What do you do?]{level=senior}
Treat it as a behaviour change, not a detail: revert that step. When and how to round is a business rule, so ask the business owner or accounting and write it down as a tested specification. If the decision is to change it, do it in its own commit, with communication and a reconciliation plan for existing orders.
:::

:::interview[When do you not refactor?]{level=senior}
When code is ugly but stable and rarely changed, when there's no way to verify behaviour and writing the tests costs more than the benefit, or right before a risky release. Clean code is a way to lower the cost of change; where nothing changes, the benefit is close to zero.
:::

## Useful phrases for interviews

- "Before touching legacy code, I pin its current behaviour down with characterization tests."
- "This commit is behaviour-preserving, and the golden master is the evidence."
- "Swallowing that exception turns a parsing error into silently wrong data."
- "I'd keep the vendor's types behind an adapter so they never cross the boundary."
- "The rounding mode is a business rule, not an implementation detail."
- "I prefer a fake over a mock here, so the test survives refactoring."
- "Let's split this into a refactoring PR and a behaviour-change PR."
- "Clean code isn't the goal; we refactor where the code is about to change a lot."

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
