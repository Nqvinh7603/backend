---
title: "Clean code: error handling, boundaries and behaviour-preserving refactoring"
description: "Why a \"just tidying\" refactor still shifts money: hidden behaviour lives in error paths, SDK boundaries, type changes and rounding. Pin behaviour with a golden master first, wrap SDKs behind adapters, and review AI-written characterization tests and refactors."
date: 2026-11-18
area: oop-design
level: senior
kind: practice
series: backend-advanced
tags: [clean-code, refactoring, characterization-test, checked-exception, anti-corruption-layer]
---

> **Clean code** series: [1. Code that humans and AI can read](/en/posts/clean-code-dat-ten-ham-va-luong-dieu-khien) · **2. Error handling, boundaries and refactoring**

:::summary
```mermaid
flowchart LR
  K["Pin behaviour:<br/>golden master"] --> B["One small<br/>refactor step"]
  B --> S{"Identical<br/>output?"}
  S -->|yes| C["Separate<br/>refactor commit"]
  S -->|no| R["Revert<br/>that step"]
```

- Refactoring changes structure and keeps observable behaviour; hidden behaviour sits in error paths, boundaries and type changes.
- Pin behaviour first with a golden master: 20,000 fixed-seed inputs, the new code must match the old exactly.
- A golden master only protects the inputs its generator produces; type or library swaps need their own probes.
- Third-party SDK types live only in the adapter; domain errors are unchecked; a `catch` leaves consistent state.
- AI writes characterization tests and mechanical refactor steps fast; you review the inputs and every difference.

**Read on if:** you are about to let an AI refactor untested legacy code, or you have to review a "pure refactor" PR.
:::

::::sheet
### Handling errors properly
Treat a `try` block like a transaction: **`catch` must leave the state consistent**. Catch only where you can act (retry, fallback); handle the rest centrally.

```java
throw new PaymentException(
  "Failed to capture payment " + paymentId
  + " for order " + orderId
  + ": gateway returned 402", cause);
```

### Checked or unchecked
A **checked exception** forces callers to `catch` or declare `throws`, so it spreads through signatures. Spring services use **unchecked** for domain errors.

| Kind | When to use |
| --- | --- |
| Checked | Errors callers often recover from locally |
| Unchecked | Default for domain exceptions |
| Wrap | Library checked ones, at the boundary, keep `cause` |

### Mock, fake or real object
Tests check **behaviour**, not a copy of the implementation. Mocking everything and `verify`ing each call breaks tests on refactor.

- **Real object**: value objects, pure logic
- **Fake** (HashMap, `Clock.fixed`): stateful dependencies
- **Mock**: when the interaction itself is the behaviour
- Real SQL, Kafka: Testcontainers, not mocked JDBC

### Wrap the SDK behind an adapter
Third-party types live only in the **adapter**; the core talks through its own interface. Switching vendors means writing a new adapter.

```mermaid
flowchart TD
  S["Service"] --> P["Port: SmsSender"]
  P --> A["Adapter: AcmeSmsSender"]
  A --> V["Acme SDK"]
  R["ArchUnit in CI"] -.->|"blocks vendor imports"| S
```

### Safe refactoring with a golden master
Refactoring changes structure and **keeps behaviour**. Record the old code's output on many inputs; every later version must match exactly.

```mermaid
flowchart TD
  A["Generate 20,000 inputs, fixed seed"] --> B["Run old code, record output"]
  B --> C["One small refactor step"]
  C --> D{"Identical output?"}
  D -->|yes| E["Separate refactor commit"]
  D -->|no| F["Revert that step"]
```

### Remember
- Error message: what failed, for whom, why, keep `cause`.
- Needing five mocks usually means the class does too much.
- Keep refactor commits apart from behaviour changes.
- How money is rounded is a business rule.
### Interview points
- Checked or unchecked in Spring? → Unchecked domain, wrap library checked ones at boundary.
- When do you use a mock? → When the interaction is the behaviour under test.
- Refactor untested legacy code? → Golden master first, small steps, test every step.
### Common mistakes
- Rounding money at an intermediate step: off by 1 in 338/20,000 orders.
- Trusting the golden master for all inputs: `double` to `BigDecimal` needs probes.
- Logging and rethrowing at every layer: one error logged five times.
::::

## 1. The real problem

Say an AI refactors a 95-line checkout function, the PR says "pure refactor", the existing unit tests stay green. A 20,000-order golden master goes red: 338 orders are off by one dong because the discount is rounded too early. No old test checked rounding.

## 2. Why refactors change behaviour without tests noticing

**Key idea:** unit tests check what their author thought of; hidden behaviour lives where nobody looked: error paths, boundaries with other people's code, type changes and rounding.

```mermaid
flowchart TD
  P["Observable behaviour"] --> H["Happy path:<br/>existing tests cover it"]
  P --> E["Error paths:<br/>swallowed exceptions"]
  P --> B["Boundaries:<br/>SDK codes and semantics"]
  P --> T["Type changes:<br/>double to BigDecimal"]
  P --> R["Rounding,<br/>order of operations"]
  E --> G["Only a golden master<br/>and probes catch these"]
  B --> G
  T --> G
  R --> G
```

| Where behaviour hides | Example | Why old tests miss it |
| --- | --- | --- |
| Error paths | `catch (Exception e)` quietly drops a bad item line | tests only feed valid input |
| Boundaries | the SDK returns `4xxx` codes for errors on your side | a mock returns whatever you told it to |
| Type changes | `Double.parseDouble` accepts `NaN`, `new BigDecimal(String)` doesn't | nobody generates `NaN` |
| Rounding | round each step or once at the end | one dong off looks right |

Not just Java: swapping `float64` for a decimal type in Go, `Number` for a decimal library in Node.js, or `SUM(ROUND(x))` for `ROUND(SUM(x))` in SQL does the same.

## 3. Mental model

**Key idea:** pin behaviour first, change structure second, and let each commit change only one of the two; at a boundary, translate foreign things into your own types exactly once.

| Technique | Use when | Don't use when |
| --- | --- | --- |
| Golden master (bulk characterization test) | untested legacy code with comparable output (strings, numbers, saved rows) | output contains timestamps or random ids you can't fix |
| Edge-value probes | the refactor changes a type or a parsing library | you only rename or extract with the IDE |
| Fake instead of mock | stateful dependencies (repository, clock) | the interaction is the behaviour (exactly one email sent) |
| Adapter around an SDK | SDKs and other teams' APIs change versions and throw odd errors | stable standard libraries such as `java.time` |
| Checked exception | library APIs, failures the caller recovers from on the spot | domain errors in a Spring service |
| Rewrite from scratch | a small module whose behaviour is fully pinned by tests | a large system that is still changing |

Ugly code nobody touches can stay; prioritise code that is both complex and frequently changed.

## 4. In Java

**Key idea:** one test comparing old and new code on the same inputs makes every later step safe; the rest is habits at error paths and boundaries.

```java
@Test
void refactorKeepsBehaviour() {
    List<Map<String, Object>> cases = cases(7, 20_000);   // fixed seed, bad inputs included

    List<String> before = cases.stream().map(new legacy.OrderProcessor()::process).toList();

    List<String> savedRows = new ArrayList<>();
    AtomicInteger ids = new AtomicInteger(1000);
    CheckoutService svc = new CheckoutService(
            (id, cid, total, pm) -> savedRows.add(id + "," + cid + "," + total + "," + pm),
            () -> "O" + ids.incrementAndGet());
    List<String> after = cases.stream().map(svc::process).toList();

    assertEquals(before, after);   // element by element, "ERROR:<code>" included
    // and compare savedRows with legacy.OrderProcessor.DB: side effects are behaviour too
}
```

Error paths, exceptions, boundaries and tests are detailed in the folds below. Other languages: Go keeps golden files in `testdata/`; Node.js has Jest snapshot tests; C# has Verify; Java also has ApprovalTests.

::::deep[The whole post at a glance]
```mermaid
flowchart LR
  SDK[Third-party SDK] --> AD[Adapter]
  AD -->|"wrap checked exceptions"| SV["Service: unchecked exceptions"]
  AU[ArchUnit] -.->|blocks type leaks| AD
  T{What does the test use?} -->|pure logic| O[Real object]
  T -->|stateful dependency| FK[Fake]
  T -->|interaction is the behaviour| MK[Mock]
  GM[Golden master] --> SS[Small steps]
  SS --> CO[Separate refactor commits]
```

Picture it: a golden master is a photo of the room before you tidy it: afterwards you compare every corner with the photo.
::::

::::deep[Error handling: four rules, checked or unchecked, checked exceptions in lambdas]
Consistent state, messages you can read at 3 a.m., and catching only where you can do something.

**Four rules**

| Rule | What it means |
| --- | --- |
| **Write the `try / catch / finally` skeleton first** | if this fails, what does the caller get? |
| **Treat a `try` block like a transaction** | **a `catch` leaves the state consistent** |
| **Messages with context** | **where** (subject + verb + object), **why**, keep the `cause` |
| **Centralised handling** | catch where you **can do something** (retry, fall back, translate to a domain error) |

:::pitfall[An exception halfway through leaves a half-updated object]{level=senior}
```java
void applyPromotion(Cart cart, Promotion promo) {
    cart.setDiscount(promo.amount());          // changed
    cart.setPromoCode(promo.code());           // changed
    inventory.reserveGift(promo.giftSku());    // throws
}
```
Fix: do what can fail first, assign state at the end, or use immutable objects (`cart.withPromotion(...)`).
:::

```java
throw new PaymentException("Error");                                    // useless when reading logs at 3 a.m.
throw new PaymentException("Failed to capture payment " + paymentId
        + " for order " + orderId + ": gateway returned 402 (insufficient funds)", cause);
```

Keep card numbers and tokens out of messages: messages go straight into logs.

**The four rules in detail**

- For code that can fail (I/O, network calls, parsing), write the error-handling frame before the logic. In modern Java, `finally` is almost always try-with-resources.
- The caller carries on with a `Cart` that has the discount but no gift; `cart.withPromotion(...)` returns a new one. A transaction means either everything inside the `try` succeeds or the state is as it was. For the database, let `@Transactional` roll back, and remember it cannot roll back an outbound HTTP call.
- Sensitive data (card numbers, tokens) in a message leaks through the logs. A good message has three parts: the type and severity of the failure, where, and why. The second one tells you at once what broke, for which entity and why, and keeps the `cause` for the original stack trace.
- Don't `try/catch` to log and rethrow at every layer (one error logged five times); let everything else bubble up to one shared handler. In Spring that is a `@RestControllerAdvice` returning `ProblemDetail`, covered in [Spring Boot error handling](/en/posts/xu-ly-loi-spring-boot); the basics are in [exceptions in Java](/en/posts/exception-trong-java).

**Checked or unchecked**

A **checked exception** must be caught or declared with `throws`, so it ripples up every signature and leaks details like `SQLException`; an **unchecked** one (a subclass of `RuntimeException`) doesn't.

:::tradeoff[Checked or unchecked exceptions in application code]{level=senior}
- **Checked**: library APIs, failures recoverable on the spot (`IOException` when reading a user-chosen file); awkward in lambdas and streams.
- **Unchecked**: the framework default (Spring translates `SQLException` into `DataAccessException`); no compiler reminder.
- Spring service: unchecked domain exceptions, library checked ones wrapped **at the boundary** with their `cause`.
:::

**Checked and unchecked: the cost of each**

- Checked exceptions are enforced by the compiler and remind the caller. They fit failures the caller **routinely can** recover from on the spot, in a library API that should force users to think about them. The extra cost: signatures propagate.
- Unchecked is the default in most modern frameworks: Spring translates into the unchecked `DataAccessException` hierarchy; JPA and Kotlin have no checked exceptions. With no compiler reminder you need centralised handling and documentation (`@throws` in Javadoc).
- Domain exceptions carry structured data.

**The checked/unchecked table and using checked exceptions in lambdas**

Summary:

| | Checked | Unchecked |
|---|---|---|
| Definition | Checked by the compiler; failures outside the program's control; methods must catch or declare `throws` | Not checked at compile time; usually logic errors; no `throws` needed |
| Pros | Reminds callers to handle them | Preserves encapsulation, low cost |
| Cons | Violates Open-Closed (a new `throws` at a low layer ripples up every signature), breaks encapsulation (leaks details like `SQLException`) | Easy to forget to handle |
| Use for | Critical libraries | General applications |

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
::::

::::deep[Comments and formatting]
Comments are for saying **why**; formatting is the machine's job.

| | When |
| --- | --- |
| **Do** comment | complex algorithms, non-obvious decisions, **the contract of public interfaces** |
| **Don't** | explain what code does; rename or extract instead |

:::pitfall[Comments aren't compiled, so they end up lying]{level=mid}
`// retry 3 times` sits above a line that now reads `maxAttempts = 5`. Push information into places that get checked: a constant name (`MAX_PAYMENT_ATTEMPTS`), a type (`Duration` instead of `long timeoutMs`), a test (`shouldRetryFiveTimesBeforeGivingUp`).
:::

Formatting: Spotless with google-java-format (`spotlessCheck` fails CI), Checkstyle for naming conventions.

**Good comment examples and why to automate formatting**

- A non-obvious reason: "`LinkedHashMap` because display order must follow insertion order". An interface contract: which parameters may be null, what is thrown, whether it is idempotent.
- Code gets edited, the comment doesn't: readers trust the comment and misdiagnose.
- `spotlessCheck` fails CI on a formatting violation. Configure it once and stop arguing about braces in reviews.
::::

::::deep[Tests: real objects, fakes or mocks]
A test holds only the details that drive the result, and checks behaviour rather than restating the implementation.

A test data builder with valid defaults: `anOrder().tier(GOLD).subtotal("1200000").build()`. Mocking everything and `verify`-ing every call just restates the implementation.

:::tradeoff[Mocks, fakes or real objects in unit tests]{level=senior}
| Use | For | Example |
| --- | --- | --- |
| **Real objects** | value objects, pure logic | `PriceCalculator`, `Voucher` |
| **Fakes** | stateful dependencies | a `HashMap` repository, `Clock.fixed` |
| **Mocks** | when the interaction **is** the behaviour | exactly one email sent, the right event published |
| **Testcontainers** | real integration (SQL, Kafka) | instead of mocked JDBC |

Needing five mocks usually means the class does too much.
:::

**Relevant details, fakes and mocks**

- A test for "GOLD customers get 10% off above 1 million" doesn't need an address or a date of birth: include only relevant details.
- Mocking every collaborator: reordering internal calls turns the test red even though behaviour didn't change.
- There is no reason to mock real objects.
- Fakes are simple working implementations: tests assert on the end result instead of a call sequence, so they survive refactoring.
- Mocks also fit slow, hard-to-build dependencies.
- How to set up slice tests and Testcontainers in Spring Boot: [testing Spring Boot](/en/posts/test-spring-boot-slice-va-testcontainers).
::::

::::deep[Boundaries: an adapter around the Acme SDK, ArchUnit, learning tests]
Wrap third-party SDKs behind an adapter that speaks your types, so changes on their side touch one place.

Libraries, SDKs and other teams' APIs are **unpredictable**: they change versions and semantics and throw odd exceptions. Don't pass their objects around your system.

Example: an SMS SDK from "Acme" that throws checked exceptions with numeric codes.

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

Switching vendors only takes a new adapter; tests use a fake `SmsSender`; the "4xxx means our fault" convention lives in one place.

A **learning test** checks your assumptions about the library ("throws 4001 for a non-E.164 number", "does it retry by itself").

:::pitfall[Once vendor types leak into the domain, you can't switch vendors]{level=senior}
With `AcmeSmsResponse` in service signatures, an entity (an `acme_status` column) or a Kafka event, switching vendors takes weeks. ArchUnit in CI: "only `..adapter.sms..` may depend on `com.acme..`".
:::

**Ports and adapters, anti-corruption layer and learning tests**

- Don't accept or return third-party objects in your public APIs. The reference picture is the hexagonal, or ports and adapters, architecture: the core only talks through its own interfaces.
- Run on JDK 21 (with a simulated SDK): a successful send returns `Sent`, and code 5003 becomes `SmsUnavailableException` with the `cause` preserved.
- In DDD, when the other side is a whole different model (an ERP, a core banking system), this layer grows and is called an **anti-corruption layer** (a layer that stops a foreign model from corrupting yours). The adapter pattern itself is in [Adapter and Factory](/en/posts/adapter-va-factory-pattern).
- Learning test example: "the client throws 4001 for a non-E.164 number". Also ask "what is the default timeout"; rerun them when upgrading the SDK and you know at once whether semantics changed.
- Once vendor types leak in, the vendor has become part of your domain; upgrading the SDK's major version also becomes a multi-week project. Early warning sign: the vendor's package imported outside the adapter folder.
::::

::::deep[The refactoring workflow, Fowler's four groups of techniques, incremental or rewrite]
Change structure **without changing observable behaviour**, made safe by tests first and small steps.

| # | Step |
| --- | --- |
| 1 | **Characterization tests first**: record what the code *currently* does, bugs included |
| 2 | **Small steps, run the tests after each**; if red, revert the step instead of debugging |
| 3 | **Use the IDE's automated refactorings** (Extract Method, Rename, Change Signature) |
| 4 | **Keep refactoring commits separate from behaviour changes** |

**Fowler's four groups of techniques and the "3 classes, 10 files" note**

Martin Fowler's catalogue groups the techniques into four:

| Group | Example techniques | Concrete example |
|---|---|---|
| Composing methods | Extract Method, Replace Temp with Query, Inline | Extract `domesticBaseFee(cart)` from the fee function |
| Moving features between objects | Move Method, Extract Class, Hide Delegate | Move the line-amount calculation into `OrderLine.amount()` |
| Organizing data | Replace Magic Number with Constant, Replace Primitive with Object, Replace Type Code with Class | `"GOLD"` becomes `enum Tier`, `double` money becomes `BigDecimal` |
| Dealing with generalization | Replace Conditional with Polymorphism, Extract Interface, Replace Inheritance with Delegation | An `if (v.equals("SALE50"))` chain becomes `sealed interface Voucher` |

A note you often see is "best practices: 3 in-depth classes, 10 files, unit tests". I read it as a scope limit for one refactoring: don't go more than about three class levels deep or touch more than about ten files in one change, and have unit tests first. That fits the four-step workflow above.

Characterization tests record even behaviour that looks like a bug. The IDE's automated refactorings are more reliable than hand edits, including at distant call sites. Separate commits mean the reviewer asks one question only: did behaviour change?

:::tradeoff[Refactor incrementally or rewrite in one go]{level=senior}
- **Incrementally** (a code-level strangler fig): there is always a working version; for a while two ways coexist.
- **Rewrite**: you chase an old system that is still changing, and lose the tacit knowledge in odd `if` branches.
- Prioritise code that is **both complex and frequently changed**; ugly code nobody touches can stay.
:::

**Strangler fig and the cost of a rewrite**

- Measure "frequently changed" by commits touching the file. Strangler fig: wrap, replace piece by piece, delete the old. Each step is low-risk, but it takes discipline.
- A rewrite is tempting because it's "clean from day one"; odd `if` branches are often years of bug fixes. Rarely worth it unless the module is small and its behaviour is fully pinned by tests.
::::

::::deep[Case study: refactoring a checkout function behind a golden master]
A 20,000-case golden master gave a refactor with 0 differences, and caught a rounding bug that eyes missed.

A checkout function I wrote with every legacy "speciality", refactored following the workflow in the fold above.

**The starting point**

`process(Map<String, Object> req)` returns `"OK:<orderId>:<total>"` or `"ERROR:<code>"`. Smells: one-letter names, magic numbers, `double` for money, `catch (Exception e)` swallowing errors, five levels of nesting, static state (`counter`, `DB`).

**Code size and an excerpt of the legacy process() method**

The method takes a map-shaped request. Two more smells: parsing/pricing/saving/logging mixed in one function, and a result string callers have to parse again.

The goal is a refactor of realistic size: at least 300 lines, several classes, business logic, few comments, getters/setters not counted, nothing company-sensitive. I can't put work code on a blog, so I wrote sample code. About 365 lines in total: the old version is 95 lines, the new one about 205 lines across 6 files, and the golden master about 65 lines.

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

**Step 1: a golden master before touching anything**

**Golden master**: generate many inputs, run them through the old code, record the outputs; every later version must produce **exactly** the same. A fixed seed and bad values make the 20,000 cases exercise every branch.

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

**The input generator and how the 20,000 cases split**

The generator mixes in: null or empty customer ids, item lines with missing fields, negative quantities, non-numeric prices, `1e5`, a fractional `7777.5`, unknown vouchers and tiers, unknown payment methods, orders big enough to hit the COD limit.

| Outcome | Cases |
|---|---|
| Success | 8,495 |
| Missing customer | 5,057 |
| Empty order | 3,948 |
| Bad payment method | 2,179 |
| Over the COD limit | 321 |

**Steps 2 to 5: refactor step by step**

Parsing to the boundary, meaningful types, polymorphism instead of `if`, a pure pricing core, typed results. Result: **20,000 cases, 0 differences**, and the 8,495 "saved" rows are identical (JDK 21).

**The five steps in detail and the service code afterwards**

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

**What the golden master caught**

I tried rounding the tier discount as soon as it's computed: **338 of 20,000 cases were off by one dong**.

:::pitfall[Rounding at an intermediate step shifts the total]{level=senior}
7 items at `7777.5`, a GOLD customer: subtotal `54442.5`, 5% off, plus `30000` shipping.

| | Old code: rounds **once at the end** | Rounding the discount first |
| --- | --- | --- |
| Discount | `2722.125` | `2722` |
| Total | `81720.375` becomes `81720` | `81720.5` becomes `81721` |

At which step to round, and `HALF_UP` or `HALF_EVEN`, is a **business rule**, not something the person refactoring decides.
:::

**Why one dong matters**

- The early-rounding change turned the golden master red at once; it looked harmless because "money should be an integer".
- One dong times tens of thousands of orders is a reconciliation mismatch with the payment gateway and accounting.
- The rounding rule must be written down and tested.

A green golden master doesn't mean identical behaviour for every input: a probe with "weird" values found four differences.

:::pitfall[A golden master only protects the inputs the generator produces]{level=senior}
`Double.parseDouble` accepts `NaN`, `Infinity`, `d`/`f` suffixes and surrounding whitespace; `new BigDecimal(String)` doesn't. Probe **places where a refactor swaps a library or a type** separately; property-based testing (jqwik) adds edge values.
:::

**The weird-value probe table and the decision for each difference**

A probe is a separate set of test inputs; list where types change and probe their edges, so the generator gets edge values too. 20,000 green cases, yet four differences sat outside the generated input space, where `double` became `BigDecimal`; for example a `NaN` price created a 0-dong order in the old code. Don't "fix" things in the same commit: record the differences as deliberate decisions.

| Item line | Old code | New code |
|---|---|---|
| `A:1:NaN` | `OK:...:0` (an order for 0 dong!) | `ERROR:EMPTY` |
| `A:1:19900d` | `OK:...:49900` (`Double.parseDouble` accepts a `d` suffix) | `ERROR:EMPTY` |
| `A:1: 19900` | `OK:...:49900` (leading whitespace ignored) | `ERROR:EMPTY` |
| `A:1:Infinity` | `ERROR:COD_LIMIT` | `ERROR:EMPTY` |
| `A:1:-50000` | `OK:...:-20000` | `OK:...:-20000` |

Decisions:

- A `NaN` price producing a 0-dong order is a bug and the new behaviour is better: keep it, called out in the PR as a **deliberate behaviour change** with its own test.
- Negative prices create negative totals in both versions: a real bug, but fix it in a commit **after** the refactor, so reviewers can see which is refactoring and which is a fix.
- The old code's `System.out` lines are not in the golden master; if any system reads that log, it needs pinning down too.
::::

::::deep[Code review and both parts in short]
A refactoring PR states "no behaviour change, the golden master is the evidence", so the reviewer can focus on design.

**The rest of code review**

State "this commit doesn't change behaviour". Checklist, process, TODO/NIT/OPTIONAL/FYI labels, PR size, disagreements: [effective code review](/en/posts/code-review-hieu-qua) and [resolving disagreements and sample reviews](/en/posts/code-review-bat-dong-va-review-mau).

**8. Recap**

Clean code is a way to lower the cost of change, balanced against delivery speed, collaboration and performance.

The old checkout function ran for years; refactor it because it is **about to change a lot**, not because it is ugly.

**Both parts in short**

Clean code is not the goal; it is balanced against how the team collaborates. Four "-ables"; abstraction reduces complexity; inconsistency breeds unknown unknowns; read and practise.
::::

## 5. Working with AI

**Key idea:** AI writes characterization tests and mechanical refactor steps faster than you, but it also happily "fixes" expectations to match the new code; the inputs and every difference are yours to own.

**Hand to the AI:** listing branches and edge values, writing a seeded input generator and characterization tests, proposing small refactor steps, writing the adapter and learning tests for an SDK.

**Check in AI-written code:**

- [ ] Expected values come from the **old** code's output, not recomputed with the new code or inferred by the AI.
- [ ] Inputs use a fixed seed and include failure cases: print the case count per outcome.
- [ ] The test compares side effects too (saved rows, published events), not just return values.
- [ ] Type or library swaps (`double` to `BigDecimal`) have their own probes.
- [ ] No `catch (Exception e)` swallowing errors; new exceptions keep the `cause`, messages contain no card numbers or tokens.
- [ ] No vendor package imported outside the adapter folder (`grep` or an ArchUnit rule).
- [ ] The PR description lists every behaviour difference, and behaviour changes sit in their own commit.

Is the test strict enough? Run mutation testing (PIT): it plants small bugs in the new code, and a good test goes red.

**Sample prompt:**

```text
Before refactoring the process() function below, write characterization tests:
1. List every branch and edge value (null, empty, negative, NaN, whitespace, d/f suffixes).
2. Write a generator for 20,000 inputs with a fixed seed that covers every branch; print the case count per outcome.
3. Expected values are the OLD code's output, including anything that looks like a bug. Never edit them.
4. Compare both return values and saved data.
Then refactor in small steps, running the tests and reporting differences after each.
Don't change how money is rounded. Don't create interfaces with a single implementation.
```

## 6. Exercises for the AI era

**Key idea:** practise three things: spotting what an AI's test fails to protect, deciding when to change an abstraction, and reading an incident at a boundary.

### Exercise 1: Review an AI-written golden master

An AI wrote the test below; the PR says: "20,000-case golden master, green, refactor is safe". Find what the test doesn't protect, say how to prove it, and fix it.

```java
@Test
void goldenMaster() {
    for (Map<String, Object> c : cases(7, 20_000)) {
        String before = new legacy.OrderProcessor().process(c);
        String after = svc.process(c);
        // only compare successful orders to keep it simple; failures don't affect revenue
        if (before.startsWith("OK")) assertEquals(before, after);
    }
}
```

::::deep[Solution to Exercise 1]
The test only compares the 8,495 successful cases. The other 11,505 (5,057 missing customer, 3,948 empty orders, 2,179 bad payment methods, 321 over the COD limit) are never compared, so 57% of the inputs protect nothing.

And it only protects one direction: if the new code wrongly rejects a valid order, it goes red, but if the new code wrongly **accepts** an order that should be rejected, it stays green. Prove it with a mutant: make the new parser treat an unknown payment method as `COD`. The old code returns `ERROR:...`, the `if` skips it, the test stays green, and 2,179 bad orders are now placed.

Fix: compare every element (`assertEquals(before, after)` on the whole list), compare the saved data too, and print the case count per outcome to see that the generator covers every branch. "Failures don't affect revenue" is wrong: accepting an order that should be rejected (over the COD limit, a `NaN` price) is exactly how you lose money.
::::

### Exercise 2: Choose between two designs for a new voucher

After the refactor, `Voucher` has `discountOn(BigDecimal subtotal)`; adding `BIG100` (100,000 off orders of at least 1,000,000) takes one line. Now the business wants "buy 2 get 1 free". The AI offers two options: (A) keep the signature, add a `boolean buyTwoGetOne` flag and a `List<OrderLine> lines` field the service sets before calling; (B) change the signature to `discountOn(List<OrderLine>, BigDecimal)`. Choose, explain, and say what would change your choice.

::::deep[Solution to Exercise 2]
One line in the factory, without touching `PriceCalculator` or the service:

```java
case "BIG100" -> Optional.of(new FixedAmount(new BigDecimal("100000"), new BigDecimal("1000000")));
```

The golden master still shows 0 differences, and two dedicated tests ran: a 1,200,000 order comes to `1,100,000` (free shipping), a 900,000 order gets no discount.

"Buy 2 get 1" can **not** be added that way: `discountOn(BigDecimal)` only sees a single number, while this voucher needs the individual lines, so the signature must become `discountOn(List<OrderLine>, BigDecimal)`. Abstractions are designed for the variants you know about; when a new variant breaks an assumption, change the abstraction deliberately instead of bolting on a flag.

So choose (B). Option (A) hides an ordering constraint: forget to set `lines` before the call and the discount is wrong with no error anywhere. That is an unknown unknown, and the boolean flag invites a second and a third flag.

What would change the choice: if `Voucher` is an open interface other teams implement (a plugin), changing the signature breaks their code. Then add the new method with a `default` that delegates to the old one, mark the old one `@Deprecated`, and remove it after a release cycle. Either way, the golden master must keep 0 differences for the existing vouchers.
::::

### Exercise 3: Read an incident after an SDK upgrade

A made-up scenario: after upgrading Acme's SMS SDK to a new major version, the OTP delivery rate drops from 99.2% to 71%, with no 5xx alert at all. The log keeps repeating `SmsResult.Rejected: provider rejected +8490...: rate limited (code 4290)`. The adapter is the one in the "Boundaries" fold (`vendorCode / 1000 == 4` returns `Rejected`). Diagnose it, say what you do in the first 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 3]
**Diagnosis:** the new SDK uses code `4290` for rate limiting, a transient failure that succeeds on retry. The adapter puts every `4xxx` code in "our fault, retrying won't help", so it returns `Rejected` and never retries. `Rejected` is a normal result, not an exception, so no 5xx alert fires.

**First 15 minutes:** roll back to the old SDK version (fastest, known good), or hotfix the adapter so `4290` throws `SmsUnavailableException` and the layer above retries with backoff. Add an alert on the `Rejected` rate, not only on exceptions.

**Root-cause fix:**

- Replace the `/ 1000` rule with an explicit table of error codes; unknown codes default to transient and log a warning.
- Write learning tests for error-code semantics ("which code means rate limit, is there a retry-after header") and rerun them on every SDK upgrade. This is exactly what learning tests are for.
- Chart send results by type (`Sent`, `Rejected`, `Unavailable`) on the dashboard.

Because Acme's types live only in the adapter, the whole fix sits in one class.
::::

::::deep[References]
Checked in November 2026:

- [`UncheckedIOException` (Java SE 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/io/UncheckedIOException.html): since 1.8, constructors require an `IOException` cause, `getCause()` returns `IOException`.
- [Martin Fowler's refactoring catalogue](https://refactoring.com/catalog/).
- [ArchUnit](https://www.archunit.org/), [jqwik](https://jqwik.net/) (property-based testing), [PIT mutation testing](https://pitest.org/).
- Snapshot and approval tests: [Jest snapshot testing](https://jestjs.io/docs/snapshot-testing), [Verify for .NET](https://github.com/VerifyTests/Verify), [ApprovalTests.Java](https://github.com/approvals/ApprovalTests.Java).
::::

## Remember

- [ ] Pin behaviour with a golden master before touching legacy code; compare side effects too.
- [ ] Count inputs per outcome; type and library swaps need their own probes.
- [ ] Keep refactoring commits apart from behaviour changes; rounding money is a business rule.
- [ ] A `catch` leaves consistent state and keeps the `cause`; domain errors unchecked, library checked ones wrapped at the boundary.
- [ ] SDK types live only in the adapter; rerun learning tests on every SDK upgrade.
- [ ] Review AI-written tests: expectations come from the old code, failure cases are not filtered out.

## Useful phrases for interviews

- "Before touching legacy code, I pin its current behaviour down with characterization tests."
- "This commit is behaviour-preserving, and the golden master is the evidence."
- "Swallowing that exception turns a parsing error into silently wrong data."
- "I'd keep the vendor's types behind an adapter so they never cross the boundary."
- "The rounding mode is a business rule, not an implementation detail."
- "I prefer a fake over a mock here, so the test survives refactoring."
- "Let's split this into a refactoring PR and a behaviour-change PR."
- "Clean code isn't the goal; we refactor where the code is about to change a lot."
