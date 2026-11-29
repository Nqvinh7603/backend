---
title: "How do while, do-while and for differ? What is the difference between break, continue, return and System.exit?"
level: junior
access: free
order: 240
subtopic: types-operators
tags: [control-flow, loops]
posts: [java-co-ban-phan-2]
related: [java-arithmetic-operators-pitfalls, java-final-finally-finalize]
---

## Short answer

**`while` checks first** (may run 0 times), **`do-while` runs at least once**, **`for` puts init, condition and step** on one line. `continue` skips the rest of this iteration, `break` leaves the nearest loop, `return` leaves the whole method, **`System.exit` stops the whole JVM**.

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

## Summary

- `while` 0+ times, `do-while` 1+ times, `for` when the count is known.
- `continue` skips an iteration, `break` leaves the nearest loop, `return` leaves the method.
- `break label` to leave several loops.
- Never use `System.exit` in service code.

## Follow-up questions

- **Can you remove elements inside a for-each?** No, you get `ConcurrentModificationException`; use `Iterator.remove()` or `removeIf`.
- **Why not call `System.exit` in a service?** It kills the whole application and skips Spring's graceful shutdown. Throw an exception or return a result.
- **Trap:** "`break` exits all nested loops." It only exits the nearest one, unless labeled.
