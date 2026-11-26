---
title: "How do while, do-while and for differ? What is the difference between break, continue, return and System.exit?"
level: junior
access: free
order: 60
tags: [control-flow, loops]
posts: [java-co-ban-phan-2]
related: [java-arithmetic-operators-pitfalls, java-final-finally-finalize]
---

## Short answer

`while` checks the condition first, so it may run zero times; `do-while` runs the body at least once before checking; `for` puts init, condition and step on one line, ideal when the iteration count is known; for-each iterates arrays or any `Iterable`. `continue` skips the rest of the current iteration, `break` exits the loop (or `switch`), `return` leaves the whole method, and `System.exit` stops the entire JVM.

## Deep dive

```java
for (int i = 0; i < 5; i++) {
    if (i == 1) continue;   // jumps to i++ then re-checks the condition
    if (i == 3) break;      // leaves the for loop
    System.out.println(i);  // prints 0, 2
}

outer:
for (int[] row : grid) {
    for (int v : row) {
        if (v < 0) break outer;   // labeled break: exits both loops
    }
}
```

In a `for` loop the step expression (`i++`) still runs after `continue`. In a `while` loop, a `continue` placed before the counter increment easily becomes an infinite loop.

| Statement | Scope | Does `finally` run? |
|---|---|---|
| `continue` | current iteration | yes (inside a try) |
| `break` | nearest loop / switch, or a label | yes |
| `return` | current method | yes |
| `System.exit(n)` | the whole JVM, runs shutdown hooks | no |

`do-while` fits "act first, then ask": read input until it is valid, retry at least once.

## Tips & follow-ups

- Don't add/remove elements of a collection inside for-each: you get `ConcurrentModificationException`; use `Iterator.remove()` or `removeIf`.
- Senior angle: never call `System.exit` in service or library code; it kills the whole application and bypasses Spring's graceful shutdown. Throw an exception or return a result.
- Labeled break is legal, but extracting a method and using `return` usually reads better.
- **Common misconception:** "`break` exits all nested loops." It only exits the innermost one unless you use a label.
