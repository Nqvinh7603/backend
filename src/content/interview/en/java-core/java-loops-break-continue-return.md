---
title: "How do while, do-while and for differ? What is the difference between break, continue, return and System.exit?"
level: junior
access: free
order: 240
subtopic: types-operators
tags: [control-flow, loops]
posts: [java-co-ban-phan-2]
related: [java-arithmetic-operators-pitfalls, java-final-finally-finalize]
quiz:
  question: "`try { System.exit(0); } finally { cleanup(); }`: does `cleanup()` run?"
  options:
    - "No: `System.exit` stops the whole JVM, so `finally` does not run"
    - "Yes, because `finally` always runs, whatever happens in `try`"
    - "Yes, but only when the exit code is non-zero"
    - "Compile error: code after `exit` is unreachable"
  answer: 0
  why: "`System.exit` halts the JVM at once, skipping `finally` and the service's graceful shutdown. `break`/`return` still run `finally`."
---

## Short answer

**`while` checks first** (may run 0 times), **`do-while` runs at least once**, **`for` puts init, condition and step** on one line. `continue` skips the iteration, `break` leaves the nearest loop, `return` leaves the method, **`System.exit` stops the whole JVM**.

```mermaid
flowchart TD
  C["continue"] -->|"skip the rest"| L["Next iteration"]
  B["break"] -->|"leave nearest loop"| M["Statement after loop"]
  R["return"] -->|"leave the method"| K["Back to caller"]
  X["System.exit"] -->|"stop the JVM"| J["Shutdown hooks run<br/>finally does not"]
```

**3 points to say:**

1. **`while`** checks first (0+ times), **`do-while`** runs at least once (retries, reading input), **`for`** when the count is known.
2. `continue` skips the iteration (in a `for`, `i++` still runs); **`break` leaves only the nearest loop**, use `break label` or extract a method and `return` for nested loops.
3. **`System.exit`** stops the whole JVM and `finally` does not run; never use it in service code, it bypasses graceful shutdown.

## 1. How do the three loops differ?

| Loop | Condition checked | Minimum runs | Good for |
|---|---|---|---|
| `while` | before the body | 0 | unknown number of iterations |
| `do-while` | after the body | 1 | "act, then ask": read input until valid, retry |
| `for` | before the body | 0 | known number of iterations |
| for-each | automatic | 0 | arrays or `Iterable` |

## 2. How do `continue` and `break` work?

```java
for (int i = 0; i < 5; i++) {
    if (i == 1) continue;   // jumps to i++ and the condition check
    if (i == 3) break;      // leaves the for loop
    System.out.println(i);  // prints 0, 2
}
```

- In `for`, `i++` **still runs** after `continue`.
- In `while`, a `continue` placed before the counter increment easily becomes an **infinite loop**.

## 3. How do you leave several nested loops?

```java
outer:
for (int[] row : grid) {
    for (int v : row) {
        if (v < 0) break outer;   // labeled break: leaves both loops
    }
}
```

Valid, but extracting a method and using `return` usually reads better.

## 4. How do `break`, `return` and `System.exit` differ?

| Statement | Scope | Does `finally` run? |
|---|---|---|
| `continue` | current iteration | yes (if inside try) |
| `break` | nearest loop / switch, or the label | yes |
| `return` | current method | yes |
| `System.exit(n)` | the whole JVM, runs shutdown hooks | no |

## Follow-up questions

- **Can you remove elements inside a for-each?** No, you get `ConcurrentModificationException`; use `Iterator.remove()` or `removeIf`.
- **Why not call `System.exit` in a service?** It kills the whole application and skips Spring's graceful shutdown. Throw an exception or return a result.
- **Trap:** "`break` exits all nested loops." It only exits the nearest one, unless labeled.
