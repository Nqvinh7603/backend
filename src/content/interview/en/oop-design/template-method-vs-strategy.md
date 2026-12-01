---
title: "What is Template Method, how does it differ from Strategy, and what is a hook method?"
level: junior
access: free
order: 420
subtopic: structural-behavioral-patterns
tags: [template-method, behavioral-pattern, inheritance]
posts: [template-method-va-composition]
related: [strategy-pattern-spring, composition-over-inheritance, abstract-class-vs-interface]
quiz:
  question: "In Template Method, why is the skeleton method usually declared `final`?"
  options:
    - "So the JVM can inline it and run faster"
    - "To force subclasses to override every step"
    - "So subclasses cannot change the order, only fill in steps"
    - "So the algorithm can be swapped at runtime like Strategy"
  answer: 2
  why: "A `final` skeleton keeps the order fixed; subclasses fill abstract steps and may override optional hooks. Swapping the whole algorithm at runtime is Strategy, not Template Method."
---

## Short answer

**Template Method**: the parent keeps a **fixed algorithm skeleton** in a **`final`** method and subclasses **override some steps** (inheritance, chosen at compile time). **Strategy**: **swap the whole algorithm** for another object through an interface (composition, changed at runtime).

```mermaid
flowchart TD
  T["process: final<br/>fixed skeleton"] --> A["Abstract step:<br/>subclass must implement"]
  T --> H["Hook: has a default,<br/>subclass may override"]
  S["Strategy"] -->|"swapped at runtime"| X["The whole algorithm"]
```

**3 points to say:**

1. Template Method: the skeleton is **`final`** so subclasses can't change the order; subclasses **only fill in steps**.
2. A **hook** is an optional step with a default (often empty); an **abstract** step is mandatory.
3. Strategy **replaces the whole algorithm at runtime**; Spring templates (`JdbcTemplate`…) = **fixed skeleton + strategy-like callbacks**.

## 1. What does Template Method look like?

```java
public abstract class ImportJob {
    public final void run(Path file) {            // the template: final
        var rows = parse(file);                   // abstract step
        validate(rows);
        beforeSave(rows);                         // hook
        save(rows);
    }
    protected abstract List<Row> parse(Path file);
    protected void validate(List<Row> rows) { /* shared default */ }
    protected void beforeSave(List<Row> rows) {}  // empty hook
    protected abstract void save(List<Row> rows);
}
```

## 2. Why must the template method be `final`?

- If a subclass could override `run()`, it could **skip `validate`** or **reorder steps**: breaking exactly the invariant the pattern protects.
- Steps should be **`protected`** so they can't be called piecemeal from outside.

## 3. How does Template Method differ from Strategy?

| Criterion | Template Method | Strategy |
|---|---|---|
| Mechanism | inheritance | composition |
| Changes at | compile time | runtime, by configuration |
| What varies | individual steps | the whole algorithm |
| Testing | requires a subclass | mock/fake each strategy |

## 4. How does Spring combine them?

`JdbcTemplate` and `RestTemplate` are Template Methods in **callback** form: the skeleton (open the connection, handle errors, close) is fixed, and you **pass a `RowMapper` in as a strategy**. A good combination of both.

## Follow-up questions

- **When do you drop Template Method?** When steps vary independently (source × format), classes multiply; switch to composition.
- **JDK examples?** `AbstractList` (the `get` step + a ready-made `iterator()`), `HttpServlet.service` calling `doGet`/`doPost`.
- **Can you call hooks from the constructor?** No; the parent constructor must not call abstract/hook methods.
- **Trap:** "`@Transactional` on a template step will take effect." Internal calls through `this` bypass the proxy, so the annotation is ignored.
