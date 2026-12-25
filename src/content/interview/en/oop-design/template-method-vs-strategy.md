---
title: "What is Template Method, how does it differ from Strategy, and what is a hook method?"
level: junior
access: pro
order: 520
subtopic: behavioral-patterns
tier: extended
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
  wrong:
    - "The JIT can inline non-`final` methods too. `final` here is a design decision, not an optimisation."
    - "Forcing an override is what `abstract` on each step does. `final` does the reverse: it forbids overriding the skeleton."
    - "`final` makes the skeleton more rigid, not more flexible. Swapping the algorithm at runtime is Strategy."
---

## Short answer

**Template Method**: the parent keeps **a fixed algorithm skeleton** in a **`final`** method and subclasses **fill in the steps**. **Strategy**: **swap the whole algorithm** for another object at runtime.

```mermaid
flowchart TD
  T["process: final<br/>fixed skeleton"] --> A["Abstract step:<br/>subclass must implement"]
  T --> H["Hook: has a default,<br/>subclass may override"]
  S["Strategy"] -->|"swapped at runtime"| X["The whole algorithm"]
```

**3 points to say:**

1. A `final` skeleton keeps the order fixed.
2. A hook is an optional step with a default.
3. Strategy swaps the whole algorithm at runtime.

## 1. What does Template Method look like?

Like a pho recipe: simmering the bones, blanching the noodles and pouring the broth are fixed steps; each shop only changes the seasoning within each step.

```java
public abstract class ImportJob {
    public final void run(Path file) {   // skeleton: final
        var rows = parse(file);          // abstract step: required
        beforeSave(rows);                // hook: optional
        save(rows);
    }
    protected abstract List<Row> parse(Path file);
    protected void beforeSave(List<Row> rows) {}   // empty hook
    protected abstract void save(List<Row> rows);
}
```

`run()` is `final` so subclasses can't skip steps or reorder them.

## 2. How does it differ from Strategy?

| Criterion | Template Method | Strategy |
|---|---|---|
| Mechanism | inheritance | composition |
| Changes at | compile time | runtime |
| Scope of change | individual steps | the whole algorithm |
| Testing | needs a subclass | mock each strategy |

## 3. How does Spring combine the two?

`JdbcTemplate` is a fixed skeleton (open the connection, handle errors, close), and you **pass a `RowMapper` in as a strategy**.

## Follow-up questions

- **When do you drop Template Method?** When steps vary independently (source × format) and classes multiply; switch to composition.
- **Examples in the JDK?** `InputStream.read(byte[])` calls the abstract `read()`. In the Servlet API: `HttpServlet.service` calls `doGet`, `doPost`.
- **Trap:** "`@Transactional` on one step of the template takes effect." An internal call through `this` bypasses the proxy, so it's ignored.
