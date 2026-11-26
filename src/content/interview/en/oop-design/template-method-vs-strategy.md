---
title: "What is Template Method, how does it differ from Strategy, and what is a hook method?"
level: junior
access: free
order: 210
tags: [template-method, behavioral-pattern, inheritance]
posts: [template-method-va-composition]
related: [strategy-pattern-spring, composition-over-inheritance, abstract-class-vs-interface]
---

## Short answer

Template Method: a parent class defines a fixed algorithm skeleton (the order of steps) in a `final` method, and subclasses override some steps. Strategy: replace the whole algorithm with another object through an interface. The core difference: Template Method uses inheritance and is chosen at compile time; Strategy uses composition and can change at runtime. A hook method is a step with a default implementation (often empty) that subclasses *may* override, unlike an `abstract` step they *must* implement.

## Deep dive

```java
public abstract class ImportJob {
    public final void run(Path file) {          // template: final
        var rows = parse(file);                 // abstract step
        validate(rows);
        beforeSave(rows);                       // hook
        save(rows);
    }
    protected abstract List<Row> parse(Path file);
    protected void validate(List<Row> rows) { /* shared default */ }
    protected void beforeSave(List<Row> rows) {} // empty hook
    protected abstract void save(List<Row> rows);
}
```

### Why the template method must be `final`
If subclasses can override `run()`, they can skip `validate` or reorder steps — breaking exactly the invariant the pattern exists to protect. Steps should be `protected` so they can't be called piecemeal from outside.

### Comparison
| | Template Method | Strategy |
|---|---|---|
| Mechanism | Inheritance | Composition |
| Changes at | Compile time | Runtime, via config |
| Scope of change | Individual steps | Whole algorithm |
| Testing | Need a subclass | Mock/fake each strategy |

In Spring, `JdbcTemplate` and `RestTemplate` are really Template Method in **callback** form — the skeleton (open connection, handle errors, close) is fixed and you pass a `RowMapper` like a strategy. That's a good blend of both.

## Tips & follow-ups

- When steps vary independently (source × format), Template Method multiplies classes; switch to composition.
- Don't call abstract/hook methods from the parent's constructor.
- JDK examples: `AbstractList.get` (a step) with a ready-made `iterator()`, `HttpServlet.service` dispatching to `doGet`/`doPost`.
- **Common misconception:** "`@Transactional` on a template step takes effect." Internal calls via `this` bypass the proxy, so the annotation is ignored.
