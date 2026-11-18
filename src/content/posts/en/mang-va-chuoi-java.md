---
title: "Java basics: arrays and strings"
description: "One-dimensional, two-dimensional and jagged arrays, the Arrays utilities, everyday String methods, comparing strings and StringBuilder."
date: 2026-11-17
area: java-core
level: junior
kind: concept
series: backend-fundamentals
tags: [arrays, multidimensional-arrays, jagged-arrays, string, stringbuilder]
---

> **Java basics** series: [1. JVM and JDK](/en/posts/java-co-ban) · [2. Hello World and the three kinds of errors](/en/posts/hello-world-va-ba-loai-loi-java) · [3. Variables and types](/en/posts/bien-va-kieu-du-lieu-java) · [4. Operators and branching](/en/posts/toan-tu-va-re-nhanh-java) · [5. Loops and methods](/en/posts/java-co-ban-phan-2) · **6. Arrays and strings** · [7. Console and text files](/en/posts/doc-ghi-file-java) · [8. Byte streams and serialization](/en/posts/byte-stream-va-serialization)

The problem: read 100 scores and compute the average. Declaring 100 variables isn't an option; you need a structure that holds many values of the same type. That's an **array**. And the data a backend handles most is the **string**: names, emails, JSON, SQL.

This post covers one-dimensional, two-dimensional and jagged arrays, the `Arrays` utilities, everyday `String` methods, comparing strings and `StringBuilder`. Read [loops and methods](/en/posts/java-co-ban-phan-2) first (especially pass-by-value). Next up: [console I/O and text files](/en/posts/doc-ghi-file-java).

## 1. Arrays

The problem: read 100 numbers and add them up. Declaring `number0 … number99` is not an option. An **array** is a data structure of **fixed size** that stores elements of **the same type** **contiguously** in memory, accessed by an index starting at 0.

### One-dimensional arrays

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

- Default element values: `0` for numeric types, `false` for `boolean`, `'\u0000'` for `char`, `null` for references.
- `length` is a **field**, not a method (unlike `String.length()` and `List.size()`).
- Accessing anything outside `[0, length)` throws `ArrayIndexOutOfBoundsException`. The JVM always checks bounds, so Java has no C-style buffer overflows.
- The size is fixed once created. If you need a growable array, use `ArrayList`. Internally it is also an array; when it fills up, it allocates a new one about 1.5 times larger and copies the data over.
- One slide example says "assign 0 … 5 to a 5-element array". A 5-element array only holds indexes 0 … 4.

:::til[Array access is O(1) and cache-friendly]{level=junior}
**Why is array access O(1)?** The address of element `i` = the array's base address + `i × element size`, which the CPU computes instantly. Contiguous elements also play well with the **CPU cache**: iterating over an `int[]` is much faster than iterating over a `LinkedList<Integer>`, even though both are O(n).
:::

### Arrays and methods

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

If a method changes the elements of an array it receives, the caller sees the change (see [pass-by-value](/en/posts/java-co-ban-phan-2)). The two copies of the slides word this differently, one says the changes are "applied" and the other that they are "kept", but they mean the same thing: changes made inside the method **persist** after it returns. Handy utilities:

```java
int[] copy = Arrays.copyOf(src, src.length);   // shallow copy
Arrays.sort(copy);                             // primitives: dual-pivot quicksort; objects: TimSort (stable)
int pos = Arrays.binarySearch(copy, 42);       // the array must already be sorted
System.out.println(Arrays.toString(copy));     // printing the array directly gives "[I@1b6d3586"
Arrays.equals(a, b);                           // compares contents; a == b only compares references
```

### Two-dimensional and jagged arrays

2D arrays model tabular data: matrices, game boards, a table of distances between cities. In Java, a 2D array is really an **array of arrays**: each row is its own array object.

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

Because each row is a separate array, rows can have different lengths. That is a **jagged array**:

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

A performance note: iterating row by row (`[r][c]` with `c` in the inner loop) is faster than column by column, because a row's elements are contiguous. For a quick print of a 2D array, use `Arrays.deepToString(grid)`.

### Multi-dimensional arrays

Generalizing: an n-dimensional array has n pairs of `[]`, e.g. `int[][][] cube = new int[2][3][4];`. The slide's syntax `new [size1]...[sizeN]` is missing the element type; it should read `new int[size1]...[sizeN]`.

:::pitfall[A 3D point needs a 1D array of length 3, not a 3D array]{level=junior}
The slides also say "to store the coordinates of a point in Oxyz space, use a 3D array". That example is **off**: a point with three coordinates needs a **one-dimensional** array of length 3 (`double[] p = {x, y, z}`), or better, `record Point(double x, double y, double z)`. A 3D array is for volumetric data, such as the temperature at every cell `[x][y][z]` of a grid, or an RGB image `[height][width][3]`.
:::

## 2. Strings

`String` is a class, not a primitive, and it's **immutable**: every method that "changes" a string returns a new one and leaves the original alone. Internally a string is a byte array plus a flag for its encoding (Latin-1 or UTF-16, the "compact strings" optimisation since Java 9), so many operations mirror arrays: it has a length, zero-based indexes, and an out-of-range index throws `StringIndexOutOfBoundsException`.

### Everyday methods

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

`split`, `replaceAll` and `matches` take a **regex**, not a plain string: `"a.b".split(".")` returns an empty array because `.` matches any character (you need `split("\\.")`), and `replaceAll`/`matches` compile the pattern again on every call (`split` has a fast path for one-character separators such as `","` or `"\\."`). Details in [Regex: syntax, the Java API and exercises](/en/posts/regex-cu-phap-va-bai-tap).

Some material claims `" Java Basic ".length()` is 13. Count again: 1 space + 4 letters + 1 space + 5 letters + 1 space = 12.

:::pitfall[`toUpperCase()` without arguments depends on the machine's locale]{level=mid}
`"title".toUpperCase()` uses the JVM's default locale. With a Turkish locale the result is `"TİTLE"` (a dotted capital I), and `"TITLE".toLowerCase()` gives `"tıtle"`. Code that compares keys, HTTP headers or enum names, such as `status.toUpperCase().equals("ACTIVE")`, breaks on a server with a different locale. For technical strings (as opposed to text shown to users), always write `toUpperCase(Locale.ROOT)`, or use `equalsIgnoreCase`.
:::

### Comparing strings: `==` vs `equals`

```java
String a = "hello";
String b = new String("hello");
String c = "hel" + "lo";      // a compile-time constant, folded into "hello"
a == b;                       // false: two different objects
a.equals(b);                  // true: same content
a == c;                       // true: both are the same literal in the string pool
```

The JVM shares one object for identical literals (the string pool), so `==` is sometimes "accidentally" true. Don't rely on it: **always compare content with `equals`**, and put the constant on the left (`"ACTIVE".equals(status)`) so a `null` `status` doesn't throw `NullPointerException`.

### Concatenation in a loop and `StringBuilder`

Because `String` is immutable, `result = result + i` in a loop creates a new string each time and copies all the old content, for O(n²) in total. `StringBuilder` keeps a growable array, so `append` is amortized O(1):

```java
StringBuilder sb = new StringBuilder();
for (int i = 0; i < 10_000; i++) sb.append(i).append(',');
sb.setLength(sb.length() - 1);   // drop the trailing comma
sb.insert(0, ">> ");             // insert at the front
sb.reverse();                    // reverse; there are also delete(start, end) and replace(start, end, str)
String result = sb.toString();
```

For a few values on one line (`"Hello " + name + "!"`), just use `+`; the compiler optimises it. `StringBuffer` is like `StringBuilder` but every method is `synchronized`; older material recommends it "for multithreaded code", but that's rarely right in practice: each thread should build its own string. The string pool, `intern()` and a fuller comparison of the options are in [wrapper classes, BigDecimal and String](/en/posts/wrapper-bigdecimal-va-string).

## Exercises

Each prompt is a short paraphrase. All solutions were run on JDK 21.

**1. Sum the elements of an array.** Use a `long` accumulator to avoid overflow:

```java
static long sum(int[] a) {
    long s = 0;
    for (int x : a) s += x;
    return s;               // or Arrays.stream(a).asLongStream().sum()
}
```

**2. Return the index of n in an array, or -1 if it's missing** (linear search, O(n)):

```java
static int indexOf(int[] a, int target) {
    for (int i = 0; i < a.length; i++) if (a[i] == target) return i;
    return -1;
}
```

**3. Largest element of a 2D array.** Start from `Integer.MIN_VALUE`, not 0, because the array might be all negative, and handle empty rows:

```java
static int max2D(int[][] m) {
    int max = Integer.MIN_VALUE;
    boolean any = false;
    for (int[] row : m) for (int x : row) { max = Math.max(max, x); any = true; }
    if (!any) throw new IllegalArgumentException("Empty matrix");
    return max;
}
```

**4. Symmetric array** (reads the same both ways, e.g. `[1, 2, 3, 2, 1]`), printing YES/NO. Same two-pointer idea as the palindrome exercise in [the loops and methods post](/en/posts/java-co-ban-phan-2):

```java
static boolean isSymmetric(int[] a) {
    for (int i = 0, j = a.length - 1; i < j; i++, j--) if (a[i] != a[j]) return false;
    return true;
}
```

**5. Find the value that appears more than once and whose first occurrence comes earliest**; print `NO` if there is none. N can be 100,000, so O(n²) is out. Count frequencies with a `HashMap`, then scan the array again from the start:

```java
static String firstRepeated(int[] a) {
    Map<Integer, Integer> count = new HashMap<>();
    for (int x : a) count.merge(x, 1, Integer::sum);
    for (int x : a) if (count.get(x) > 1) return String.valueOf(x);
    return "NO";
}
// [1, 5, 3, 4, 5, 3] -> 5 (both 5 and 3 repeat, but 5 appears first)
```

O(n) time and O(n) memory. The input format: the first line is the number of test cases T, and each test has a line with N followed by a line of N numbers. The exercise's sample: `10 5 3 4 3 5 6` gives `5` (both 5 and 3 repeat, but 5 appears first) and `1 2 3 4` gives `NO`.

**6. Multiply an N×M matrix A by its transpose.** The result is N×N, with `C[i][j] = Σₖ A[i][k] · A[j][k]`. There's no need to build the transpose, because `Aᵀ[k][j] = A[j][k]`:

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

The exercise reads several test cases (the first line is the count, then each test has `n m` followed by n rows of the matrix) and prints `Test k:` before each result matrix, with exactly one space between numbers:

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

**7. Read 5 integers into an array and print their sum and the largest one.**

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

**8. Compute the total and average of `{8.5, 7.0, 9.0, 6.5, 8.0}` with for-each.**

```java
double[] scores = {8.5, 7.0, 9.0, 6.5, 8.0};
double total = 0;
for (double s : scores) total += s;
System.out.printf("Total: %.1f, average: %.2f%n", total, total / scores.length);   // 39.0 and 7.80
```

For-each doesn't give you the index. If you need to print "subject i", go back to an indexed `for`.

**9. Find the winner on a 3×3 tic-tac-toe board** (a `char[3][3]`, empty cells are `' '`): a player wins with three identical marks in a row, a column or a diagonal.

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

The same thinking applies to digital images: a greyscale image is an `int[height][width]`, a colour image an `int[height][width][3]` (R, G, B). The original material writes `Int[][]` (a capital I doesn't compile) and claims `arr[0][1]` of a freshly created array prints 20; a new array is all zeros.

### Lab 03: a score list with two parallel arrays

The task, paraphrased: read the names and scores of 3 students, store names in a `String[]` and scores in a `double[]`; print the list, print the class average, then print the students scoring 8 or more.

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

With the input Nam 8.5, An 6, Huy 9: the average is `7.83`, and the students with 8 or more are `Nam - 8.5` and `Huy - 9.0`. The sample output in the original material shows "Linh - 8.5", but nobody called Linh is in the input; it should be Nam.

Parallel arrays suit this chapter (classes come later), but they're fragile: sort one array and forget the other, and names and scores no longer match. A senior would group each student into one object and use a `List`:

```java
record Student(String name, double score) {}

List<Student> students = List.of(new Student("Nam", 8.5), new Student("An", 6), new Student("Huy", 9));
double average = students.stream().mapToDouble(Student::score).average().orElse(Double.NaN);   // 7.83...
List<String> good = students.stream().filter(s -> s.score() >= 8).map(Student::name).toList(); // [Nam, Huy]
```

`average()` returns an `OptionalDouble`, so the empty-list case has to be handled explicitly instead of silently dividing by zero.

## Interview questions

### Junior

:::interview[What are the default element values of `new int[3]`, `new boolean[2]` and `new String[2]`?]{level=junior}
`0`, `false` and `null`. Local variables have no default value; reading one before assignment is a compile error.
:::

:::interview[What is the difference between `length`, `length()` and `size()`?]{level=junior}
`array.length` is a **field** of an array (no parentheses). `string.length()` is a **method** on `String` that returns the number of UTF-16 units (an emoji can count as 2). `list.size()` is a method on collections. They differ because arrays are a special JVM type, while `String` and `List` are ordinary classes.
:::

:::interview[How do you compare two strings, and two arrays, correctly?]{level=junior}
Strings: `a.equals(b)` compares content, `a == b` only compares references (sometimes true thanks to the string pool, never rely on it). Write `"CONST".equals(x)` or `Objects.equals(a, b)` to be null-safe. Arrays: an array's `equals` also only compares references, so use `Arrays.equals(a, b)`, and `Arrays.deepEquals` for multi-dimensional arrays.
:::

### Mid

:::interview[How is a 2D array stored in Java? Why is row-by-row iteration faster than column-by-column?]{level=mid}
It's an array of references, and each row is a separate 1D array that can have its own length. Elements within a row are contiguous, so row-major iteration uses CPU cache lines well. Column-major iteration hops between different objects and causes cache misses.
:::

:::interview[Why is `+` concatenation in a loop slow? How do `StringBuilder` and `StringBuffer` differ?]{level=mid}
`String` is immutable, so each `s = s + x` creates a new string and copies all the old content: n concatenations cost O(n²). `StringBuilder` keeps a growable array, so `append` is amortized O(1). `StringBuffer` has the same API but every method is `synchronized`, which is slightly slower and almost never needed, because a string under construction usually belongs to one thread. For a few values on one line, just use `+`; since Java 9 the compiler emits an optimised `invokedynamic` call for it.
:::

:::interview[What does it mean that `Arrays.copyOf` makes a shallow copy? How do you copy a 2D array?]{level=mid}
`Arrays.copyOf`, `clone()` and `System.arraycopy` copy **each cell's value**. For a primitive array that's a real copy. For an array of objects or a 2D array, each cell is a reference, so the new array still points to the same objects (or rows): changing `copy[0][0]` changes `original[0][0]` too. To deep-copy a 2D array, copy each row: `int[][] copy = new int[m.length][]; for (int i = 0; i < m.length; i++) copy[i] = m[i].clone();`.
:::

### Senior

:::interview[Why is `ArrayList.add` amortized O(1) when it sits on top of a fixed-size array?]{level=senior}
When the array is full, `ArrayList` allocates one about 1.5 times larger and copies everything over, which is O(n). Because capacity grows geometrically, the total copying cost across n adds is O(n), or O(1) per add on average. If you know the size up front, use `new ArrayList<>(expectedSize)` to avoid repeated copies and the extra garbage they create.
:::

:::interview[Which algorithms does `Arrays.sort` use for primitive and object arrays, and why do they differ?]{level=senior}
Primitive arrays use dual-pivot quicksort: very fast and memory-light, but not stable. That's fine, because two identical `5`s can't be told apart. Object arrays use TimSort: it's **stable** (equal elements keep their original order, which matters when you sort by several criteria in turn), and very fast on partially ordered data, at the cost of up to n/2 extra memory. For very large arrays there's `Arrays.parallelSort`, which runs on the ForkJoinPool.
:::

## Useful phrases for interviews

- "Arrays are **contiguous in memory**, which makes them **cache-friendly**."
- "Array **indexes** run from zero to length minus one; anything else throws an **out-of-bounds** exception."
- "`Arrays.copyOf` makes a **shallow copy**, so the rows of a 2D array are still shared."
- "Strings are **immutable**, so I build long strings with a `StringBuilder`."
- "I always compare strings with **`equals`**, putting the constant on the left to be **null-safe**."
- "For technical strings I pass **`Locale.ROOT`** to `toUpperCase` so the result doesn't depend on the server's locale."
- "I iterate in **row-major order** because each row is a contiguous block in memory."
- "I'd replace these **parallel arrays** with a list of records so the data can't get out of sync."

Most of the diagrams in the slides come from *Introduction to Java Programming and Data Structures* by Y. Daniel Liang (11th edition), a good book if you want to read further.

---

Notes based on the Fundamentals of Backend course (Ronin Engineer) and the Hỏi Dân IT Java Core material, plus my own research, rewritten in my own words.
