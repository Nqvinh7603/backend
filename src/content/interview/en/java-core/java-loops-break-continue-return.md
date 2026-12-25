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

**`while`** checks first and may run 0 times; **`do-while`** runs at least once; **`for`** is for a known number of iterations.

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
3. `System.exit` stops the whole JVM, `finally` does **not** run.

## 1. How do the three loops differ?

| Loop | Minimum runs | Good for |
|---|---|---|
| `while` | 0 | unknown number of runs |
| `do-while` | 1 | act first, check after: re-ask until valid |
| `for` | 0 | known number of runs |
| for-each | 0 | walking an array or list |

## 2. How do `continue` and `break` work?

`continue` is skipping one song, `break` is stopping the whole playlist.

```java
for (int i = 0; i < 5; i++) {
    if (i == 1) continue; // skip i = 1
    if (i == 3) break;    // leave the loop
    System.out.println(i); // prints 0, 2
}
```

## 3. How do you leave nested loops?

`break` leaves only the nearest loop; to leave all of them use a label, or move the loops into a method and `return`, which reads better.

```java
outer:
for (int[] row : grid)
    for (int v : row)
        if (v < 0) break outer; // leaves both loops
```

## Follow-up questions

- **Can you remove items inside a for-each?** No, it throws `ConcurrentModificationException`; use `removeIf`.
- **Why not call `System.exit` in a service?** One line stops the app for every request; only shutdown hooks run, `finally` blocks do not. Throw an exception instead.
- **Trap:** "`break` leaves all nested loops." Only the nearest one, unless you use a label.
