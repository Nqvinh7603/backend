---
title: "What is Template Method, how does it differ from Strategy, and what is a hook method?"
level: junior
access: free
order: 420
subtopic: structural-behavioral-patterns
tags: [template-method, behavioral-pattern, inheritance]
posts: [template-method-va-composition]
related: [strategy-pattern-spring, composition-over-inheritance, abstract-class-vs-interface]
---

## Short answer

**Template Method**: the parent class defines **a fixed algorithm skeleton** (the order of steps) in a **`final`** method, and subclasses **override some steps**. **Strategy**: **replace the whole algorithm** with another object through an interface. The core difference: Template Method uses **inheritance, chosen at compile time**; Strategy uses **composition, swapped at runtime**. A **hook method** is a step with a default implementation (often empty) that subclasses **may** override, unlike an `abstract` step they **must** implement.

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

## Summary

- Template Method: a fixed `final` skeleton, subclasses fill in steps.
- Hook: an optional step with a default; abstract: a mandatory step.
- Strategy: swap the whole algorithm at runtime.
- Spring templates = a fixed skeleton + callbacks as strategies.

## Follow-up questions

- **When do you drop Template Method?** When steps vary independently (source × format), classes multiply; switch to composition.
- **JDK examples?** `AbstractList` (the `get` step + a ready-made `iterator()`), `HttpServlet.service` calling `doGet`/`doPost`.
- **Can you call hooks from the constructor?** No; the parent constructor must not call abstract/hook methods.
- **Trap:** "`@Transactional` on a template step will take effect." Internal calls through `this` bypass the proxy, so the annotation is ignored.
