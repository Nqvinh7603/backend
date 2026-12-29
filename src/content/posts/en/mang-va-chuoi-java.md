---
title: "Java basics: arrays and strings"
description: "3,200 orders stuck because strings were compared with ==, a CSV export slowed down by +=, a board game that can't undo because of clone. All three come from one fact: string and array variables only hold an address."
date: 2026-11-17
area: java-core
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [arrays, multidimensional-arrays, jagged-arrays, string, stringbuilder]
---

> **Java basics** series: [1. JVM and JDK](/en/posts/java-co-ban) · [2. Hello World and the three kinds of errors](/en/posts/hello-world-va-ba-loai-loi-java) · [3. Variables and types](/en/posts/bien-va-kieu-du-lieu-java) · [4. Operators and branching](/en/posts/toan-tu-va-re-nhanh-java) · [5. Loops and methods](/en/posts/java-co-ban-phan-2) · **6. Arrays and strings**

:::summary
String and array variables hold the address of their data, so `==` compares addresses, and to compare contents you use `equals` or `Arrays.equals`. A string can't be changed once it exists, so use a `StringBuilder` when you join many of them in a loop. `clone()` on a two-dimensional array copies only the outer layer, and both copies still share their rows.
:::

::::sheet
### Declaring arrays, indexes and length
An array is a fixed-size row of adjacent cells of one type. Indexes run from 0 to `length - 1`, and reading any cell is O(1).

```java
int[] ids = new int[3];      // {0, 0, 0}
int[] primes = {2, 3, 5, 7};
primes.length;               // 4: a field, no ()
primes[4];                   // ArrayIndexOutOfBounds
// defaults: 0, false, '\u0000', null
```

### Two-dimensional and jagged arrays
Each row of a 2D array is a separate array, so rows can differ in length (a **jagged array**). Going row by row is faster because a row's cells are adjacent.

```mermaid
flowchart TD
  T["int[][] triangle"] --> R0["row 0: 1 cell"]
  T --> R1["row 1: 2 cells"]
  T --> R2["row 2: 3 cells"]
  T --> R3["row 3: 4 cells"]
```

### Comparing, printing, copying and sorting with Arrays
An array's own `equals` and `toString` ignore its contents, so use the `Arrays` class. Every built-in way to copy makes a **shallow copy**.

| Task | Right way |
| --- | --- |
| Compare content | `Arrays.equals`, `deepEquals` |
| Print | `Arrays.toString`, `deepToString` |
| Copy | `copyOf`, `clone()`, but copy a 2D array row by row |
| Sort | Primitives: dual-pivot quicksort; objects: TimSort |

### Immutable String, equals and StringBuilder
A `String` is **immutable**, meaning it can't change once created. Compare contents with `equals` and join in loops with `StringBuilder`.

- `==` is sometimes true thanks to the string pool, so don't rely on it.
- Write `"ACTIVE".equals(status)` to avoid `NullPointerException`.
- `s = s + i` in a loop costs O(n²), while `append` is amortised O(1).
- `StringBuffer` is `synchronized` and almost never needed.

### Surprising results from split, toUpperCase and length
These three `String` methods can return unexpected results.

| Code | Result |
| --- | --- |
| `"a.b".split(".")` | Empty array, because `split` takes a regex |
| `"title".toUpperCase()` on a machine set to Turkish | `"TİTLE"`, so pass `Locale.ROOT` |
| `" Java Basic ".length()` | 12, spaces included |

### Remember
- Arrays have `length`, String has `length()`, List has `size()`.
- If the size changes, use `ArrayList`, which grows about 1.5× when full.
- Deep-copy a 2D array by cloning each row.
- To join a few strings on one line, just use `+`.
### Interview points
- Why is row-by-row faster? → The cells of a row are adjacent, so the CPU cache helps.
- Why is `ArrayList.add` amortised O(1)? → Capacity grows 1.5× when full, so total copying is O(n).
- Does `volatile int[]` protect elements? → No, use `AtomicIntegerArray`.
### Common mistakes
- Comparing strings with `==` passes in tests but fails in production.
- Printing an array directly gives `[I@1b6d3586`, so use `Arrays.toString`.
- Using a 3D array for one point's coordinates, when `double[3]` or a `record` is enough.
::::

Orders from customers with the status `ACTIVE` are approved automatically. Every test passes. In production, 3,200 orders sit at `PENDING`, even though printing the status shows `ACTIVE` for all of those customers. These three lines reproduce the bug:

```java
String status = new String("ACTIVE");   // like a string read from a request
status == "ACTIVE";                     // false
"ACTIVE".equals(status);                // true
```

## Compare strings with equals instead of ==

`String` is the type for text. The variable `status` doesn't contain the six letters; it contains the address where those six letters are in memory. `==` compares the two addresses. A string read from a request or a database is built fresh in its own place, so `==` says they differ. `equals` compares the two strings character by character.

The tests didn't notice because there both strings were typed directly in the code. Java keeps such strings in a shared area of memory (the string pool), so two places that say `"ACTIVE"` get the same address, and `==` happens to be right.

Always compare strings with `equals`. Putting the fixed string on the left, as in the last line above, also protects you when the value is missing: if `status` is `null`, meaning it doesn't point anywhere yet, the result is simply `false`. The other way round, the program stops with a `NullPointerException`.

## Joining strings in a loop with StringBuilder

A string can't be changed once it exists; the word for that is immutable. `name.toUpperCase()` returns a new string in capitals while `name` stays as it was, so assign the result if you want to use it.

Because strings can't change, joining them is costly. For `csv += line`, Java builds a new string, copies everything so far into it, and only then adds the new line. By line 50,000 it is copying the 49,999 lines before it. A `StringBuilder` keeps a piece of memory that can change and just goes on writing at the end:

```java
StringBuilder sb = new StringBuilder();
for (String line : lines) sb.append(line).append('\n');
String csv = sb.toString();
```

I ran both with 50,000 lines of a little over 30 characters each on JDK 25: `+=` took about 2 seconds and `StringBuilder` about 4 milliseconds. For three or four pieces on a single line, keep using `+`, which is easier to read.

## An array is a row of cells numbered from 0

To hold many values of the same type, use an array:

```java
int[] scores = {7, 9, 5};
scores[0];                    // 7
scores.length;                // 3
scores[3];                    // ArrayIndexOutOfBoundsException: Index 3 out of bounds for length 3
IO.println(scores);           // [I@4470f8a6
Arrays.toString(scores);      // [7, 9, 5]
```

The cells sit side by side in memory, so Java takes the address of the first one, adds to it, and lands on any cell directly, however long the array is. In exchange, the number of cells is fixed when you create it. For a cart or a list of results that grows and shrinks, use an `ArrayList`, which moves to a larger array by itself when it is full. In everyday code I nearly always use `ArrayList` and keep arrays for large rows of numbers or things of a known size, like a game board.

An array variable also holds just an address. Print it directly and you see something like `[I@4470f8a6`, and comparing the contents of two arrays takes `Arrays.equals`.

## clone() on a 2D array makes only a shallow copy

Writing `b = a` copies the address, so both names point at one array. For a separate copy you have to copy the data, for example with `a.clone()`:

```mermaid
flowchart LR
  A["Variable a"] --> O["Object on the heap"]
  B["Variable b = a"] --> O
  C["Variable c = copy"] --> O2["Another object,<br/>same content"]
```

The "heap" is the area of memory where arrays and objects live. For a single row of numbers, `clone()` is enough. A game board is different, because it is a two-dimensional array. In Java that is an array in which each cell holds the address of a row:

```java
int[][] grid = {{1, 2}, {3, 4}};
int[][] copy = grid.clone();
copy[0][0] = 99;
grid[0][0];                   // 99, the original changed too

int[][] deep = new int[grid.length][];
for (int r = 0; r < grid.length; r++) deep[r] = grid[r].clone();
```

`clone()` only copies the outer array, that is, the addresses of the rows. The two boards therefore share every row. This is called a shallow copy. The last two lines copy one row at a time, and only then are the two boards really separate.

## split takes a regex, toUpperCase depends on the locale

The `String` methods `split` and `toUpperCase` are used all the time, and both can give results you don't expect:

```java
"a.b".split(".");                   // empty array
"a.b".split("\\.");                 // [a, b]
"a,b,,c,,".split(",");              // [a, b, , c]
"a,b,,c,,".split(",", -1);          // [a, b, , c, , ]
"title".toUpperCase(Locale.ROOT);   // TITLE
```

`split` cuts a string by a pattern (a regex), and in a pattern a dot means any character, so you have to write `\\.`. It also drops empty cells at the end, so a CSV line whose last two columns are blank comes out two cells short if you forget the `-1`. Real CSV files also have commas inside values; for those, use a library.

`toUpperCase()` with no argument follows the language set on the machine, and some languages capitalise the letter i differently from English. For codes, column names and headers, add `Locale.ROOT` so that every machine gives the same result.

## Exercises

### Exercise 1: Find the bug in a tic-tac-toe undo feature

An AI writes an undo feature and says "each move stores an independent copy of the board". You press undo and the last piece is still there. Where is the bug, which test catches it, and how do you fix it?

```java
void play(int r, int c, char who) {
    history.push(board.clone());   // board is a char[3][3]
    board[r][c] = who;
}
void undo() { board = history.pop(); }
```

::::deep[Solution to Exercise 1]
`board` is two-dimensional, so `clone()` only copies the addresses of the three rows. `board[r][c] = who` writes into a shared row, and the copy in the history gets the piece as well.

Test: start with an empty board, call `play(0, 0, 'X')` and then `undo()`; `board[0][0]` should be a space. The current code still gives `X`.

Fix it by copying row by row, like `deep` above. A neater way is to store only where the move was, `record Move(int r, int c)`, and undo by clearing that one cell. It uses less memory and leaves nothing to copy wrongly.
::::

### Exercise 2: toUpperCase fails on a server set to Turkish

The program works on the test machine. On the new server, every request with the header `X-Title-Mode: title` is rejected. The code is `if (mode.toUpperCase().equals("TITLE"))`, and the new server is set to Turkish (`tr_TR`). Why, and how do you fix it?

::::deep[Solution to Exercise 2]
Turkish has two letters i, and the dotted `i` keeps its dot when capitalised. On that machine `"title".toUpperCase()` gives `"TİTLE"`, one character away from `"TITLE"`.

If it has to work again right now, start the program with `-Duser.language=en`.

In the code: `mode.equalsIgnoreCase("title")`, or `toUpperCase(Locale.ROOT)`. Add a test that calls `Locale.setDefault(Locale.forLanguageTag("tr-TR"))` before checking, so this bug shows up on your own machine.
::::

## Useful phrases for interviews

- "Arrays are **contiguous in memory**, which makes them **cache-friendly**."
- "Array **indexes** run from zero to length minus one; anything else throws an **out-of-bounds** exception."
- "`Arrays.copyOf` makes a **shallow copy**, so the rows of a 2D array are still shared."
- "Strings are **immutable**, so I build long strings with a `StringBuilder`."
- "I always compare strings with **`equals`**, putting the constant on the left to be **null-safe**."
- "For technical strings I pass **`Locale.ROOT`** to `toUpperCase` so the result doesn't depend on the server's locale."
- "I iterate in **row-major order** because each row is a contiguous block in memory."
- "I'd replace these **parallel arrays** with a list of records so the data can't get out of sync."
