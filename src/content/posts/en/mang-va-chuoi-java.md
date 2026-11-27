---
title: "Java basics: arrays and strings"
description: "Why comparing or copying an address instead of the content causes bugs that only show in production: arrays as contiguous slots, immutable strings, ==/equals, shallow copies, StringBuilder, split and locales; how to review AI-written code with arrays and strings."
date: 2026-11-17
area: java-core
level: junior
kind: concept
series: backend-fundamentals
tags: [arrays, multidimensional-arrays, jagged-arrays, string, stringbuilder]
---

> **Java basics** series: [1. JVM and JDK](/en/posts/java-co-ban) · [2. Hello World and the three kinds of errors](/en/posts/hello-world-va-ba-loai-loi-java) · [3. Variables and types](/en/posts/bien-va-kieu-du-lieu-java) · [4. Operators and branching](/en/posts/toan-tu-va-re-nhanh-java) · [5. Loops and methods](/en/posts/java-co-ban-phan-2) · **6. Arrays and strings**

:::summary
```mermaid
flowchart LR
  A["Variable a"] --> O["Object on the heap"]
  B["Variable b = a"] --> O
  C["Variable c = copy"] --> O2["Another object,<br/>same content"]
```

- Array and string variables only hold an address: `==` compares addresses, `equals` (or `Arrays.equals`) compares content.
- An array is a block of contiguous, fixed-size slots: index access is O(1); if it must grow, use `ArrayList`.
- `clone()` and `Arrays.copyOf` are shallow: a copied 2D array still shares its rows.
- `String` is immutable: every "modifying" method returns a new string; concatenate in loops with `StringBuilder`, not `+=`.
- Three `String` traps: `split` takes a regex and drops trailing empty strings, `toUpperCase()` depends on the locale, `length()` counts UTF-16 units.

**Read on if:** you compare strings that come from a request, copy arrays for "undo", or review AI-written code with `split`, `==` or `+=` in a loop.
:::

::::sheet
### What an array is
An **array** is a **contiguous** block of memory with a fixed size, one element type, and indexes from 0 to `length - 1`. Being contiguous makes index access **O(1)**.

```java
int[] ids = new int[3];      // {0, 0, 0}
int[] primes = {2, 3, 5, 7};
primes.length;               // 4: a field, no ()
primes[4];                   // ArrayIndexOutOfBounds
// defaults: 0, false, '\u0000', null
```

### Two-dimensional arrays
A 2D array is an **array of arrays**: each row is its own object, so rows can differ in length (**jagged**). Row-by-row iteration is faster because a row's cells are contiguous.

```mermaid
flowchart TD
  T["int[][] triangle"] --> R0["row 0: 1 cell"]
  T --> R1["row 1: 2 cells"]
  T --> R2["row 2: 3 cells"]
  T --> R3["row 3: 4 cells"]
```

### The Arrays helpers
Arrays have no content-based `equals` or `toString`; use the `Arrays` class. Every copy method makes a **shallow copy**.

| Task | Right way |
| --- | --- |
| Compare content | `Arrays.equals`, `deepEquals` |
| Print | `Arrays.toString`, `deepToString` |
| Copy | `copyOf`, `clone()`: shallow, 2D per row |
| Sort | Primitives: dual-pivot quicksort; objects: TimSort |

### Strings are immutable
`String` is an **immutable** class: every "modifying" method returns a new string. Two rules follow: compare with `equals`, build in loops with **`StringBuilder`**.

- `==` is sometimes true thanks to the string pool; don't rely on it.
- Write `"ACTIVE".equals(status)` to avoid `NullPointerException`.
- `s = s + i` in a loop: O(n²); `append`: amortised O(1).
- `StringBuffer` is `synchronized` and almost never needed.

### String traps
Some simple-looking methods behave unexpectedly.

| Code | Result |
| --- | --- |
| `"a.b".split(".")` | Empty array: `split` takes a regex |
| `"title".toUpperCase()`, Turkish locale | `"TİTLE"`: use `Locale.ROOT` |
| `" Java Basic ".length()` | 12, counting UTF-16 units |

### Remember
- Arrays have `length`, String has `length()`, List has `size()`.
- Need growth? Use `ArrayList`, which grows ~1.5× when full.
- Deep-copy a 2D array by cloning each row.
- A few concatenations on one line can just use `+`.
### Interview points
- Why is row-by-row faster? → Row cells are contiguous, so the CPU cache helps.
- Why is `ArrayList.add` amortised O(1)? → Capacity grows ~1.5×, total copying stays O(n).
- Does `volatile int[]` protect elements? → No; use `AtomicIntegerArray`.
### Common mistakes
- Comparing strings with `==`: passes in tests, fails in production.
- Printing an array directly gives `[I@1b6d3586` instead of `Arrays.toString`.
- Using a 3D array for a point's coordinates: `double[3]` or a `record` suffices.
::::

## 1. The real problem

Tests were green, but in production 3,200 orders got stuck in `PENDING`: the code checked `status == "ACTIVE"`, and the string parsed from JSON is a different object from the literal in the code. The same month, a 50,000-line CSV built with `+=` took about 3 seconds per export; `StringBuilder` does it in 3 ms.

## 2. Why the address isn't the content

**Key idea:** arrays and strings are objects; a variable only holds the address. Comparing, copying or "modifying" without telling address from content produces bugs that only appear with real data.

```mermaid
flowchart TD
  G["int[][] grid"] --> R0["row 0"]
  G --> R1["row 1"]
  K["grid.clone()"] --> R0
  K --> R1
  S["s = s + x"] --> N["a new string every time,<br/>copying everything again"]
```

| Question | Java | Other languages |
| --- | --- | --- |
| Compare **address** or **content** | `==` compares addresses, `equals` compares content | Python `is` / `==`; JavaScript compares strings by content but arrays by address |
| **Shallow** or **deep** copy | `clone()` copies only the outer level | Go slices share a backing array; JavaScript `[...a]`, Python `list(a)` are shallow too |
| **Immutable** strings | every `String` | same in Python, JavaScript, Go, C#: repeated concatenation is O(n²) |

Because an array is contiguous, the address of element `i` is computed directly: O(1), and a sequential scan uses the CPU cache well. The price: a fixed size.

## 3. Mental model

**Key idea:** before every compare, copy or concatenation, ask "am I working on the address or the content, and how many times".

| Choice | Use when | Don't use when |
| --- | --- | --- |
| Arrays (`int[]`, `double[]`) | size known up front, large numeric data, hot loops | the element count changes; you need `contains`, `remove` |
| `ArrayList` | growable lists, API return values | a million integers on a hot path (boxing) |
| `==` | comparing with `null`, enums, primitives | comparing the content of strings, arrays, objects |
| `clone()`, `Arrays.copyOf` | 1D arrays of primitives or immutable elements | 2D arrays, arrays of mutable objects |
| `+` | a few strings on one line | concatenation in a loop |
| `StringBuilder` | concatenation in a loop, building long strings | a few fixed strings (`+` reads better) |
| Hand-written `split` | simple formats you control | CSV, logs with quotes or separators inside values |

## 4. In Java

**Key idea:** compare content with `equals` and `Arrays.equals`, deep-copy row by row yourself, concatenate in loops with `StringBuilder`, and state the locale and limit when processing technical strings.

```java
String status = new String("ACTIVE");          // like a string parsed from JSON
status == "ACTIVE";                            // false: two objects
"ACTIVE".equals(status);                       // true; constant on the left avoids NPE

int[][] grid = {{1, 2}, {3, 4}};
int[][] shallow = grid.clone();                // shares rows: changing shallow[0][0] changes grid
int[][] deep = Arrays.stream(grid).map(int[]::clone).toArray(int[][]::new);
Arrays.deepToString(grid);                     // "[[1, 2], [3, 4]]"; printing directly gives "[[I@..."

StringBuilder sb = new StringBuilder();
for (String line : lines) sb.append(line).append('\n');

"a,b,,c,,".split(",");                         // [a, b, , c]: trailing empty strings dropped
"a,b,,c,,".split(",", -1);                     // [a, b, , c, , ]
"a.b".split(".");                              // empty array: "." is a regex
"title".toUpperCase(Locale.ROOT);              // "TITLE" on every machine
```

Other languages: Go has `strings.Builder` and `slices.Clone`; C# has `StringBuilder` and `string.Equals(a, b, StringComparison.Ordinal)`; Node.js collects into an array and calls `join`. The results in the block above were run on JDK 21. Read [loops and methods](/en/posts/java-co-ban-phan-2) first, especially pass-by-value.

::::deep[One-dimensional arrays, arrays and methods, the Arrays helpers]
To read 100 scores you can't declare 100 variables; you need an **array**. `array.length` is a field; `string.length()` and `list.size()` are methods. **Picture it:** an array is a row of numbered gym lockers: knowing the number takes you straight there, but you can't bolt an extra locker onto the row.

An array is one contiguous block of fixed size, one type, indexed from 0, so access by index is O(1).

```java
double[] scores;                 // declaration (preferred style)
double scores2[];                // also legal (C style), but avoid it
scores = new double[5];          // allocate 5 elements, all 0.0

int[] ids = new int[3];          // declare + allocate
ids[0] = 7;                      // assign by index, 0 <= index < length
int[] primes = {2, 3, 5, 7};     // declare + fill in one go

for (int i = 0; i < ids.length; i++) ids[i] = i * 10;   // fill with a loop
for (int id : ids) System.out.println(id);              // read
```

| Remember | Detail |
| --- | --- |
| Default values | `0` numeric, `false` for `boolean`, `'\u0000'` for `char`, `null` for references |
| `length` | A **field**, not a method |
| Outside `[0, length)` | Throws `ArrayIndexOutOfBoundsException`; the JVM always checks bounds, so no C-style buffer overflows |
| Size | Fixed; to grow use `ArrayList` (when full it allocates one ~1.5 times larger and copies) |

A 5-element array only has indexes 0 … 4, not 0 … 5.

:::til[Array access is O(1) and cache-friendly]{level=junior}
The address of element `i` = base address + `i × element size`. Contiguous elements play well with the **CPU cache**, so iterating an `int[]` is much faster than a `LinkedList<Integer>`, even though both are O(n).
:::

```java
static int[] range(int n) {            // returns an array
    int[] result = new int[n];
    for (int i = 0; i < n; i++) result[i] = i;
    return result;
}

static void print(int[] array) {       // takes an array
    for (int i = 0; i < array.length; i++) {
        System.out.printf("a[%d] = %d%n", i, array[i]);
    }
}
```

If a method changes the elements of an array it receives, the caller sees it (see [pass-by-value](/en/posts/java-co-ban-phan-2)). Handy `Arrays` utilities:

```java
int[] copy = Arrays.copyOf(src, src.length);   // shallow copy
Arrays.sort(copy);                             // primitives: dual-pivot quicksort; objects: TimSort (stable)
int pos = Arrays.binarySearch(copy, 42);       // the array must already be sorted
System.out.println(Arrays.toString(copy));     // printing the array directly gives "[I@1b6d3586"
Arrays.equals(a, b);                           // compares contents; a == b only compares references
```

- `double scores2[]` (C style) is legal but avoid it. `length` differs from `String.length()` and `List.size()`.
- Common misconception: "assign 0 … 5 to a 5-element array".
- The CPU computes the element address instantly. The CPU cache is a small, very fast memory inside the CPU that loads whole blocks of neighbouring data.
- In other words: changes made inside the method **persist** after it returns.
::::

::::deep[Two-dimensional, jagged and multi-dimensional arrays]
2D arrays model tabular data (matrices, game boards, distance tables). In Java it is an **array of arrays**: each row is its own object.

```java
int[][] matrix = new int[2][3];          // 2 rows, 3 columns
matrix[1][2] = 9;
int[][] grid = {{1, 2}, {3, 4}, {5, 6}};

for (int r = 0; r < grid.length; r++) {
    for (int c = 0; c < grid[r].length; c++) {   // use grid[r].length; don't assume equal rows
        System.out.print(grid[r][c] + " ");
    }
    System.out.println();
}
```

Because each row is a separate array, rows can differ in length: a **jagged array**.

```java
int[][] triangle = new int[4][];        // 4 rows, no columns yet
for (int r = 0; r < triangle.length; r++) {
    triangle[r] = new int[r + 1];       // row r has r+1 elements
}
```

```mermaid
flowchart LR
  T[triangle] --> R0[row 0: 1 cell]
  T --> R1[row 1: 2 cells]
  T --> R2[row 2: 3 cells]
  T --> R3[row 3: 4 cells]
```

Row by row (`[r][c]`, `c` in the inner loop) beats column by column because a row's elements are contiguous. Quick print: `Arrays.deepToString(grid)`.

An n-dimensional array has n pairs of `[]`, e.g. `int[][][] cube = new int[2][3][4];`. Writing `new [size1]...[sizeN]` misses the element type; it should read `new int[size1]...[sizeN]`.

:::pitfall[A 3D point needs a 1D array of length 3, not a 3D array]{level=junior}
Oxyz coordinates need a **one-dimensional** array of length 3 (`double[] p = {x, y, z}`), or better, `record Point(double x, double y, double z)`. A 3D array is for volumetric data: temperature per cell `[x][y][z]`, an RGB image `[height][width][3]`.
:::

You often hear "to store the coordinates of a point in Oxyz space, use a 3D array". That example is **off**: three coordinates are just three values. An `[x][y][z]` array is the temperature at every cell of a grid.
::::

::::deep[String: internals, everyday methods, regex and locales]
**Strings** are the data a backend handles most (names, emails, JSON, SQL). "Compact strings" arrived in Java 9 ([JEP 254](https://openjdk.org/jeps/254)).

`String` is immutable: every method that "changes" it returns a new one; so compare with `equals` and build repeatedly with `StringBuilder`.

Internally it is a byte array plus an encoding flag (Latin-1 or UTF-16, "compact strings" since Java 9), so it mirrors arrays: a length, zero-based indexes, and `StringIndexOutOfBoundsException` out of range.

```java
String s = " Java Basic ";
s.length();                 // 12: both surrounding spaces count
s.trim();                   // "Java Basic": strips leading and trailing whitespace
s.strip();                  // "Java Basic" (Java 11): Unicode-aware, prefer it over trim
s.isBlank();                // false (Java 11): true if empty or whitespace only
s.charAt(1);                // 'J'
s.indexOf("a");             // 2; -1 if not found
s.lastIndexOf('a');         // 7
s.trim().substring(5);      // "Basic"
s.trim().substring(0, 4);   // "Java": the end index is exclusive
s.toUpperCase();            // " JAVA BASIC "
s.contains("Bas");          // true; there are also startsWith and endsWith
s.replace("Basic", "Core"); // " Java Core "
"a,b,,c,,".split(",");      // [a, b, , c]: trailing empty strings are dropped
String.join("-", "a", "b"); // "a-b"
"ab".repeat(3);             // "ababab" (Java 11)
"Java".equalsIgnoreCase("JAVA"); // true
char[] chars = s.toCharArray();  // string -> char array; new String(chars) goes back
```

`split`, `replaceAll` and `matches` take a **regex**: `"a.b".split(".")` returns an empty array because `.` matches any character; you need `split("\\.")`.

:::pitfall[`toUpperCase()` without arguments depends on the machine's locale]{level=mid}
With a Turkish locale, `"title".toUpperCase()` gives `"TİTLE"` and `"TITLE".toLowerCase()` gives `"tıtle"`, so `status.toUpperCase().equals("ACTIVE")` breaks on a server with a different locale. For technical strings write `toUpperCase(Locale.ROOT)` or use `equalsIgnoreCase`.
:::

- `String` is not a primitive.
- `replaceAll`/`matches` compile the pattern again on every call. `split` has a fast path for one-character separators such as `","` or `"\\."`.
- Some material claims `" Java Basic ".length()` is 13. Count again: 1 space + 4 letters + 1 space + 5 letters + 1 space = 12.
- `toUpperCase()` without arguments uses the JVM's default locale (language and region setting); `"TİTLE"` has a dotted capital I. Code comparing keys, HTTP headers or enum names is exposed. Technical strings are those not shown to users; always state the locale for them.
::::

::::deep[Comparing strings: `==`, `equals` and the string pool]
```java
String a = "hello";
String b = new String("hello");
String c = "hel" + "lo";      // a compile-time constant, folded into "hello"
a == b;                       // false: two different objects
a.equals(b);                  // true: same content
a == c;                       // true: both are the same literal in the string pool
```

The JVM shares one object for identical literals (the **string pool**), so `==` is sometimes "accidentally" true. **Always compare content with `equals`**, constant on the left (`"ACTIVE".equals(status)`) so a `null` `status` doesn't throw `NullPointerException`.
::::

::::deep[Concatenation in a loop and `StringBuilder`]
`result = result + i` in a loop copies all the old content each time: O(n²). `StringBuilder` keeps a growable array, so `append` is **amortized** O(1).

```java
StringBuilder sb = new StringBuilder();
for (int i = 0; i < 10_000; i++) sb.append(i).append(',');
sb.setLength(sb.length() - 1);   // drop the trailing comma
sb.insert(0, ">> ");             // insert at the front
sb.reverse();                    // reverse; there are also delete(start, end) and replace(start, end, str)
String result = sb.toString();
```

| Option | When |
| --- | --- |
| `+` | A few values on one line (`"Hello " + name + "!"`); the compiler optimises it |
| `StringBuilder` | Concatenating in a loop |
| `StringBuffer` | Almost never: every method is `synchronized`; each thread should build its own string |

- Each `result + i` creates a new string. "Amortized" means it occasionally has to grow the array, but spread over all calls the cost per call is constant.
- `StringBuffer` is like `StringBuilder`; older material recommends it "for multithreaded code", but that's rarely right.
- The string pool, `intern()` and a fuller comparison of the options are in [wrapper classes, BigDecimal and String](/en/posts/wrapper-bigdecimal-va-string).

A single `+` expression on one line is optimized by the compiler: since Java 9 it uses `invokedynamic` (`StringConcatFactory`, [JEP 280](https://openjdk.org/jeps/280)). The problem is only repeated concatenation into the same variable. Measured on a laptop, JDK 21: concatenating 50,000 lines (2.5 MB) with `+=` takes about 3 seconds, with `StringBuilder` about 3 ms.
::::

## 5. Working with AI

**Key idea:** AI tends to produce string code that works on English sample data, with no commas inside values, on one machine with an `en` locale; you check where real data differs.

**Hand to AI:** generate hard test inputs (empty string, whitespace only, emoji, values containing commas, Turkish `"title"`), write a deep-copy function, turn a `+=` loop into `StringBuilder` or `String.join`.

**Check yourself in AI-written code:**

- [ ] No `==` or `!=` between two `String`s or two arrays; search the repo for `== "`.
- [ ] Every `clone()` or `Arrays.copyOf` on a 2D array or an array of objects says it is shallow and why that's fine.
- [ ] No string `+=` inside a loop that can run thousands of times.
- [ ] Every `split` accounts for regex characters (`.`, `|`, `$`) and trailing empty strings (`split(sep, -1)` when needed).
- [ ] `toUpperCase`, `toLowerCase`, `String.format` on technical strings pass `Locale.ROOT`.
- [ ] CSV, JSON and URLs are parsed with a library, not a hand-written `split`.
- [ ] Index loops use `< length`, not `<= length`; 2D loops use `grid[r].length`.

**Sample prompt:**

```text
The function below reads a customer CSV file (the address column contains commas, names have Vietnamese diacritics).
1. List every place that compares, copies, splits or concatenates strings and arrays; say whether it works on address or content.
2. Name inputs that break it: a comma inside quotes, an empty last column, the tr-TR locale, emoji.
3. Write a JUnit test for each input; the test must fail against the current code if there is a bug.
Don't change the code until I agree with the list.
```

## 6. Exercises for the AI era

**Key idea:** practise judgment with arrays and strings: review AI-written code, choose how to split a string, read a locale incident.

### Exercise 1: Review an "undo" feature written by AI

A tic-tac-toe game keeps history for undo. AI wrote the function below, described as "stores an independent copy of the board on every move". After undo, the board still has the move just played. Find the bug, name a test that proves it, fix it.

```java
void play(int r, int c, char who) {
    history.push(board.clone());   // char[3][3] board
    board[r][c] = who;
}
void undo() { board = history.pop(); }
```

::::deep[Solution to Exercise 1]
`board.clone()` on a `char[][]` copies only the outer array: the copy and `board` share the three row arrays. `board[r][c] = who` also changes the copy in history, so undo returns a board that already has the move.

Test: empty board, `play(0, 0, 'X')`, `undo()`, assert `board[0][0] == ' '`. It fails with the current code.

```java
void play(int r, int c, char who) {
    history.push(Arrays.stream(board).map(char[]::clone).toArray(char[][]::new));
    board[r][c] = who;
}
```

Alternative: store only the move (`record Move(int r, int c)`) and undo by clearing that cell; it uses less memory, and the shallow-or-deep question disappears.
::::

### Exercise 2: Pick one of three proposals for splitting a CSV line

Sample line: `10023,"Hà Nội, VN",,ACTIVE,`. You need exactly 5 columns. AI proposes: (A) `line.split(",")`; (B) `line.split(",", -1)`; (C) a CSV library (Apache Commons CSV, Jackson CSV). Pick one and reject the others with reasons.

::::deep[Solution to Exercise 2]
- (A) returns exactly 5 elements, but the wrong ones: it splits `"Hà Nội` from ` VN"`, then drops the empty last column. The two bugs cancel out, so a "has 5 columns" check doesn't catch it.
- (B) keeps the empty last column but still splits the quoted value: 6 elements.
- (C) understands quotes, escapes and line breaks inside values: exactly 5 columns.

Pick (C) for any file that comes from outside. (B) is acceptable when you control the format and are sure values never contain the separator, such as an internal key `tenant:user:42` split with `split(":", -1)`.
::::

### Exercise 3: Read an incident

After moving the service to a new server cluster, 100% of `PATCH /orders/{id}/status` requests return 500. Log:

```text
java.lang.IllegalArgumentException: No enum constant com.shop.OrderStatus.ACTİVE
    at java.base/java.lang.Enum.valueOf(Enum.java:293)
    at com.shop.OrderStatus.valueOf(OrderStatus.java:3)
    at com.shop.OrderController.updateStatus(OrderController.java:41)
```

The old machines worked. Diagnose, say what you do in 15 minutes, fix the root cause.

::::deep[Solution to Exercise 3]
**Diagnosis:** the `İ` (dotted capital I) in `ACTİVE`. The code calls `OrderStatus.valueOf(input.toUpperCase())`; the new cluster's default locale is `tr-TR`, so `"active".toUpperCase()` returns `"ACTİVE"`, which matches no enum constant.

**15 minutes:** reset the JVM locale (`-Duser.language=en -Duser.country=US`, or the `LANG` environment variable) and restart; confirm the errors stop.

**Root fix:** `input.toUpperCase(Locale.ROOT)` everywhere you handle technical strings; add a test that runs with `Locale.setDefault(Locale.forLanguageTag("tr-TR"))`; enable a static-analysis rule that flags `toUpperCase()` without arguments (Error Prone, Sonar). Check `String.format` and `toLowerCase` too.
::::

::::deep[Syntax drills 1–9: the tasks]
All solutions were run on JDK 21.

1. **Sum the elements of an array.**
2. **Return the index of n in an array, or -1 if it's missing.**
3. **Largest element of a 2D array.**
4. **Symmetric array** (reads the same both ways, e.g. `[1, 2, 3, 2, 1]`), printing YES/NO.
5. **Find the value that appears more than once and whose first occurrence comes earliest**; print `NO` if there is none. N can be 100,000. Input: the first line is the number of test cases T, and each test has a line with N followed by a line of N numbers. Sample: `10 5 3 4 3 5 6` gives `5`, `1 2 3 4` gives `NO`.
6. **Multiply an N×M matrix A by its transpose.** Read several test cases (the first line is the count, then each test has `n m` followed by n rows of the matrix) and print `Test k:` before each result matrix, with exactly one space between numbers.
7. **Read 5 integers into an array and print their sum and the largest one.**
8. **Compute the total and average of `{8.5, 7.0, 9.0, 6.5, 8.0}` with for-each.**
9. **Find the winner on a 3×3 tic-tac-toe board** (a `char[3][3]`, empty cells are `' '`): a player wins with three identical marks in a row, a column or a diagonal.
::::

::::deep[Solutions 1–5: sum, search, 2D max, symmetry, first repeated value]
**1.** Use a `long` accumulator to avoid overflow:

```java
static long sum(int[] a) {
    long s = 0;
    for (int x : a) s += x;
    return s;               // or Arrays.stream(a).asLongStream().sum()
}
```

**2.** Linear search, O(n):

```java
static int indexOf(int[] a, int target) {
    for (int i = 0; i < a.length; i++) if (a[i] == target) return i;
    return -1;
}
```

**3.** Start from `Integer.MIN_VALUE`, not 0, because the array might be all negative, and handle empty rows:

```java
static int max2D(int[][] m) {
    int max = Integer.MIN_VALUE;
    boolean any = false;
    for (int[] row : m) for (int x : row) { max = Math.max(max, x); any = true; }
    if (!any) throw new IllegalArgumentException("Empty matrix");
    return max;
}
```

**4.** Same two-pointer idea as the palindrome exercise in [the loops and methods post](/en/posts/java-co-ban-phan-2):

```java
static boolean isSymmetric(int[] a) {
    for (int i = 0, j = a.length - 1; i < j; i++, j--) if (a[i] != a[j]) return false;
    return true;
}
```

**5.** With N up to 100,000, O(n²) is out. Count frequencies with a `HashMap`, then scan the array again from the start; O(n) time and O(n) memory:

```java
static String firstRepeated(int[] a) {
    Map<Integer, Integer> count = new HashMap<>();
    for (int x : a) count.merge(x, 1, Integer::sum);
    for (int x : a) if (count.get(x) > 1) return String.valueOf(x);
    return "NO";
}
// [1, 5, 3, 4, 5, 3] -> 5 (both 5 and 3 repeat, but 5 appears first)
```

The sample `10 5 3 4 3 5 6` works the same way: both 5 and 3 repeat, but 5 appears first.
::::

::::deep[Solution 6: matrix times its transpose, reading several test cases]
The result is N×N, with `C[i][j] = Σₖ A[i][k] · A[j][k]`. There's no need to build the transpose, because `Aᵀ[k][j] = A[j][k]`:

```java
static long[][] timesTranspose(int[][] a) {
    int n = a.length, m = a[0].length;
    long[][] c = new long[n][n];
    for (int i = 0; i < n; i++)
        for (int j = 0; j < n; j++) {
            long s = 0;
            for (int k = 0; k < m; k++) s += (long) a[i][k] * a[j][k];
            c[i][j] = s;
        }
    return c;   // [[1,2],[3,4]] -> [[5,11],[11,25]]
}
```

The result is always symmetric (`C[i][j] == C[j][i]`), so you can compute just the upper triangle and mirror it, halving the work.

Reading the test cases and printing the output:

```java
// import java.io.*; import java.util.StringJoiner;
public static void main(String[] args) throws IOException {
    StreamTokenizer in = new StreamTokenizer(new BufferedReader(new InputStreamReader(System.in)));
    in.nextToken(); int t = (int) in.nval;
    StringBuilder out = new StringBuilder();
    for (int test = 1; test <= t; test++) {
        in.nextToken(); int n = (int) in.nval;
        in.nextToken(); int m = (int) in.nval;
        int[][] a = new int[n][m];
        for (int i = 0; i < n; i++)
            for (int j = 0; j < m; j++) { in.nextToken(); a[i][j] = (int) in.nval; }
        out.append("Test ").append(test).append(":\n");
        for (long[] row : timesTranspose(a)) {
            StringJoiner line = new StringJoiner(" ");
            for (long v : row) line.add(Long.toString(v));
            out.append(line).append('\n');
        }
    }
    System.out.print(out);
}
```

The sample `1` / `2 2` / `1 2` / `3 4` prints `Test 1:` / `5 11` / `11 25`. `StringJoiner` takes care of "exactly one space, nothing trailing", a classic reason for wrong-answer verdicts on judge sites.
::::

::::deep[Solutions 7–9: reading an array, for-each, tic-tac-toe]
**7.** Use the first element as the starting max, not 0:

```java
Scanner in = new Scanner(System.in);
int[] a = new int[5];
for (int i = 0; i < a.length; i++) {
    System.out.print("Number " + (i + 1) + ": ");
    a[i] = Integer.parseInt(in.nextLine().trim());
}
long sum = 0;
int max = a[0];                       // start from the first element, not 0 (all values might be negative)
for (int x : a) {
    sum += x;
    if (x > max) max = x;
}
System.out.println("Sum: " + sum + ", largest: " + max);   // {3, 15, 7, 12, 15} -> 52 and 15
```

**8.**

```java
double[] scores = {8.5, 7.0, 9.0, 6.5, 8.0};
double total = 0;
for (double s : scores) total += s;
System.out.printf("Total: %.1f, average: %.2f%n", total, total / scores.length);   // 39.0 and 7.80
```

For-each doesn't give you the index. If you need to print "subject i", go back to an indexed `for`.

**9.**

```java
static char winner(char[][] b) {
    for (int i = 0; i < 3; i++) {
        if (b[i][0] != ' ' && b[i][0] == b[i][1] && b[i][1] == b[i][2]) return b[i][0];   // row i
        if (b[0][i] != ' ' && b[0][i] == b[1][i] && b[1][i] == b[2][i]) return b[0][i];   // column i
    }
    char c = b[1][1];                                                                    // both diagonals go through the centre
    if (c != ' ' && ((b[0][0] == c && b[2][2] == c) || (b[0][2] == c && b[2][0] == c))) return c;
    return ' ';                                                                          // no winner yet
}
// {{'X','O','X'}, {' ','X','O'}, {'O',' ','X'}} -> 'X' (main diagonal)
```

The same thinking applies to digital images: a greyscale image is an `int[height][width]`, a colour image an `int[height][width][3]` (R, G, B). Two common slips: writing `Int[][]` (a capital I doesn't compile), and expecting `arr[0][1]` of a freshly created array to print something other than 0; a new array is all zeros.
::::

::::deep[Lab 03: a score list with two parallel arrays]
The task: read the names and scores of 3 students, store names in a `String[]` and scores in a `double[]`; print the list, print the class average, then print the students scoring 8 or more.

Parallel arrays suit this chapter (classes come later), but they're fragile: sort one array and forget the other, and names and scores no longer match. A senior would group each student into a `record` and use a `List`.
::::

::::deep[Lab 03 solution and the record-based rewrite]
```java
import java.util.Scanner;

public class Lab03 {
    public static void main(String[] args) {
        final int n = 3;
        String[] names = new String[n];
        double[] scores = new double[n];          // names[i] and scores[i] belong to the same student
        Scanner in = new Scanner(System.in);

        for (int i = 0; i < n; i++) {
            System.out.printf("Student %d name: ", i + 1);
            names[i] = in.nextLine().strip();
            System.out.print("Score: ");
            scores[i] = Double.parseDouble(in.nextLine().trim());
        }

        System.out.println("Students:");
        double sum = 0;
        for (int i = 0; i < n; i++) {
            System.out.printf("%s - %.1f%n", names[i], scores[i]);
            sum += scores[i];
        }
        System.out.printf("Class average: %.2f%n", sum / n);

        System.out.println("Students scoring 8 or more:");
        boolean found = false;
        for (int i = 0; i < n; i++) {
            if (scores[i] >= 8) {
                System.out.printf("%s - %.1f%n", names[i], scores[i]);
                found = true;
            }
        }
        if (!found) System.out.println("(none)");
    }
}
```

With the input Nam 8.5, An 6, Huy 9: the average is `7.83`, and the students with 8 or more are `Nam - 8.5` and `Huy - 9.0`.

The rewrite with a `record` and a `List`:

```java
record Student(String name, double score) {}

List<Student> students = List.of(new Student("Nam", 8.5), new Student("An", 6), new Student("Huy", 9));
double average = students.stream().mapToDouble(Student::score).average().orElse(Double.NaN);   // 7.83...
List<String> good = students.stream().filter(s -> s.score() >= 8).map(Student::name).toList(); // [Nam, Huy]
```

`average()` returns an `OptionalDouble`, so the empty-list case has to be handled explicitly instead of silently dividing by zero.
::::

## Remember

- [ ] Explain why array access is O(1) and why row-by-row beats column-by-column.
- [ ] Tell `length`, `length()` and `size()` apart.
- [ ] Compare, print and deep-copy a 2D array.
- [ ] Explain why `==` on strings is sometimes true, and why you still use `equals`.
- [ ] Know when to use `+`, when `StringBuilder`, and why `StringBuffer` is rarely needed.
- [ ] Remember the three `String` traps: `split` takes a regex, `toUpperCase()` depends on the locale, `length()` counts UTF-16 units.
- [ ] Review AI-written code with the checklist in section 5: address or content, shallow or deep, locale and real data.

References (checked November 2026): [JEP 254 Compact Strings](https://openjdk.org/jeps/254), [JEP 280 Indify String Concatenation](https://openjdk.org/jeps/280), [`java.util.Arrays` (JDK 25)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Arrays.html), [`java.lang.String` (JDK 25)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/String.html).

## Useful phrases for interviews

- "Arrays are **contiguous in memory**, which makes them **cache-friendly**."
- "Array **indexes** run from zero to length minus one; anything else throws an **out-of-bounds** exception."
- "`Arrays.copyOf` makes a **shallow copy**, so the rows of a 2D array are still shared."
- "Strings are **immutable**, so I build long strings with a `StringBuilder`."
- "I always compare strings with **`equals`**, putting the constant on the left to be **null-safe**."
- "For technical strings I pass **`Locale.ROOT`** to `toUpperCase` so the result doesn't depend on the server's locale."
- "I iterate in **row-major order** because each row is a contiguous block in memory."
- "I'd replace these **parallel arrays** with a list of records so the data can't get out of sync."

For further reading, *Introduction to Java Programming and Data Structures* by Y. Daniel Liang (11th edition) is a good book.
