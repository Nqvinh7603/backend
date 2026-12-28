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

Template Method: the parent keeps the algorithm's skeleton in a `final` method and subclasses fill in the steps. Strategy: swap the whole algorithm for another object at runtime.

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

## 1. `run()` fixes the order of steps for every file type

Importing CSV and importing Excel differ in how the file is read, but the order is the same: read, process before saving, then save. `ImportJob` writes that order once, in `run()`.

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

Subclasses have to write `parse` and `save`. `beforeSave` is a hook method: a class that needs to filter out bad rows overrides it, the others ignore it. `run()` is `final` so subclasses can't skip a step or change the order.

## 2. Template Method uses inheritance, Strategy takes an object from outside

With Template Method the behavior is tied to the subclass at compile time, and testing one step means building a subclass. A Strategy is an object you pass in, so it can change at runtime and each one is tested on its own. If every variant must follow the same order, choose Template Method. If the behavior changes per request, choose Strategy.

## 3. `JdbcTemplate` keeps a fixed skeleton and takes a `RowMapper`

`JdbcTemplate` opens the connection, runs the SQL, handles errors and closes up. It doesn't know which object a result row should become, so you pass in a `RowMapper`. The fixed skeleton is the Template Method idea, the `RowMapper` plays the Strategy, and you never write a subclass.

## Follow-up questions

- **When do you drop Template Method?** When steps vary independently (source × format) and classes multiply; switch to composition.
- **Examples in the JDK?** `InputStream.read(byte[])` calls the abstract `read()`. In the Servlet API: `HttpServlet.service` calls `doGet`, `doPost`.
- **Trap:** Put `@Transactional` on the `final` `run()` and no transaction is opened, because Spring's CGLIB proxy can't override a `final` method.
