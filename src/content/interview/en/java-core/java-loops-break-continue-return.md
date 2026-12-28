---
title: "How do while, do-while and for differ? What is the difference between break, continue, return and System.exit?"
level: junior
access: pro
order: 240
subtopic: types-operators
tier: extended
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
  why: "`System.exit` starts JVM shutdown and never returns: shutdown hooks run, `finally` does not. `break`/`return` still run `finally`."
  wrong:
    - "`finally` runs only when control leaves `try`; `System.exit` never returns, so that moment never comes."
    - "The exit code is just a number for the OS; with any value the JVM shuts down without running `finally`."
    - "The compiler treats `System.exit` like any method call and cannot know it never returns, so the code compiles."
---

## Short answer

`while` checks first and may run 0 times, `do-while` runs at least once, and `for` fits a known number of iterations. To stop partway, use `break` or `return`.

```mermaid
flowchart TD
  C["continue"] -->|"skip the rest"| L["Next iteration"]
  B["break"] -->|"leave nearest loop"| M["Statement after loop"]
  R["return"] -->|"leave the method"| K["Back to caller"]
  X["System.exit"] -->|"stop the JVM"| J["Shutdown hooks run<br/>finally does not"]
```

**3 points to say:**

1. `continue` skips a turn, `break` leaves the nearest loop.
2. `return` leaves the whole method, `finally` still runs.
3. `System.exit` stops the whole JVM, `finally` does not run.

## 1. Choosing `for`, `while` or `do-while`

To read a file until it runs out of lines, use `while`: you don't know the line count in advance, and an empty file should run zero times. To keep asking a user until the input is valid, use `do-while`, because you have to ask once before there is anything to check.

Use `for` when you know the count or need the index. If you only need to visit each element of an array or list, for-each is the shortest and leaves no index to get wrong.

## 2. `continue` skips one turn, `break` ends the loop

```java
for (int i = 0; i < 5; i++) {
    if (i == 1) continue; // skip i = 1
    if (i == 3) break;    // leave the loop
    System.out.println(i); // prints 0, 2
}
```

At `i = 1` control jumps straight to `i++`, so nothing is printed. At `i = 3` the loop ends and 4 is never looked at.

## 3. Leaving two nested loops with a label or `return`

A `break` in the inner loop leaves only the inner loop, and the outer one carries on. Put a label on the outer loop to leave both:

```java
outer:
for (int[] row : grid)
    for (int v : row)
        if (v < 0) break outer; // leaves both loops
```

Better still, move this into a method and `return` when you find the value, so the next reader doesn't have to hunt for the label.

## Follow-up questions

- **Can you remove items inside a for-each?** Don't. `ArrayList` usually throws `ConcurrentModificationException` on the next turn. Use `removeIf`.
- **Why not call `System.exit` in a service?** It shuts the app down for every request in flight. Shutdown hooks run, `finally` blocks do not. Throw an exception instead.
- **Trap:** Expecting `break` to leave every nested loop. The code compiles, the outer loop keeps going and may overwrite the result you just found.
