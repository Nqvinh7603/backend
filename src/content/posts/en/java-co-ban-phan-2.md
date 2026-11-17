---
title: "Java basics (part 2): loops, methods, arrays and file I/O"
description: "Loops, the call stack, variable scope, pass-by-value, one- and multi-dimensional arrays, Scanner, PrintWriter, and modern file I/O in Java."
date: 2026-11-17
area: java-core
level: junior
kind: concept
series: backend-fundamentals
tags: [loops, call-stack, pass-by-value, arrays, file-io, serialization]
---

[Part 1](/en/posts/java-co-ban) covered variables, operators and branching. This part tackles the next two problems every program runs into: **doing something many times** (loops and methods) and **handling lots of data at once** (arrays and files). It also lays the groundwork for the [data structures](/en/posts/cau-truc-du-lieu) and [algorithms](/en/posts/thuat-toan-co-ban) posts.

## 1. Loops

When one or more statements need to run repeatedly, you don't copy and paste them; you wrap them in a loop. A recipe for writing any loop:

1. Identify the statements that need to repeat.
2. Wrap them in a loop.
3. Write the stop condition and the statement that updates the control variable, so the loop is guaranteed to end.

### while and do-while

```java
// while: checks the condition FIRST, so the body may never run
int countdown = 3;
while (countdown > 0) {
    System.out.println(countdown);
    countdown--;              // forget this line and the loop never ends
}

// do-while: runs the body FIRST, then checks, so it always runs at least once
Scanner in = new Scanner(System.in);
int choice;
do {
    System.out.print("Pick 1-3: ");
    choice = in.nextInt();
} while (choice < 1 || choice > 3);
```

`do-while` fits the "keep asking until the input is valid" pattern. Loop bugs usually come from two places: **a wrong condition** (`<=` instead of `<`, the classic off-by-one) or **a body that never changes the condition** (an infinite loop). An empty body is legal, as in `while (!ready()) ;`, but that kind of busy-waiting burns CPU.

### for and for-each

```java
for (int i = 0; i < 5; i++) {          // init; condition; update
    System.out.print(i + " ");
}

int[] prices = {120, 80, 45};
for (int price : prices) {             // for-each: no index, and you can't reassign elements
    System.out.print(price + " ");
}
```

:::tradeoff[Indexed `for` vs for-each]{level=junior}
Use `for` when you know the number of iterations or need the index, and for-each when you just read each element in turn. With a `List`, for-each runs on an `Iterator`, and removing elements inside the loop throws `ConcurrentModificationException`; use `list.removeIf(...)` instead.
:::

### Nested loops

```java
for (int i = 1; i <= 9; i++) {
    for (int j = 1; j <= i; j++) {
        System.out.printf("%d×%d=%-3d", j, i, i * j);
    }
    System.out.println();
}
```

The inner print runs `1 + 2 + … + 9 = 45` times, which is n(n+1)/2. Counting operations like this is how you estimate complexity: two nested loops are usually O(n²). With n = 10⁵, O(n²) means 10¹⁰ operations, which won't finish in time. The course's rule of thumb is to avoid nesting more than three levels; beyond that, extract a method or change the algorithm (a `HashMap`, sorting...).

### break, continue and labels

```java
for (int n : numbers) {
    if (n < 0) continue;     // skip the rest of this iteration
    if (n == 0) break;       // leave the loop entirely
    process(n);
}

outer:
for (int[] row : grid) {
    for (int cell : row) {
        if (cell == target) break outer;   // leave the outer loop too
    }
}
```

:::pitfall[`continue` in a `while` loop can skip the increment and loop forever]{level=junior}
After `continue`, a `while`/`do-while` loop jumps straight to the condition, whereas a `for` loop runs its update (`i++`) first and then checks the condition. That is why `continue` in a `while` loop whose increment sits at the end of the body causes an infinite loop:

```java
int i = 0;
while (i < 10) {
    if (i % 2 == 0) continue;   // BUG: i never increments again
    i++;
}
```
:::

## 2. Methods

As code grows it gets harder to read and control. Grouping a block of code that does **one thing** into a method makes it reusable, readable and testable.

```java
//  modifier  return type  name       parameters
    static    double       bmi(double weightKg, double heightM) {
        return weightKg / (heightM * heightM);
    }

static void printReceipt(String customer) {   // void: returns nothing
    if (customer == null) return;             // return; ends a void method early
    System.out.println("Customer: " + customer);
}
```

In Java a "function" is always a **method**, because it has to live inside a class. `static` methods are called through the class name; instance methods are called on an object (see the [OOP post](/en/posts/lap-trinh-huong-doi-tuong)). A method's **signature** is its name plus its parameter types. The return type is not part of it, so you can't overload two methods that differ only in return type.

### The call stack and stack frames

Each method call pushes a **stack frame** onto the current thread's stack. The frame holds the parameters, the local variables and the return address. When the method finishes, its frame is popped. Think of a stack of plates: the last one put on is the first one taken off (LIFO).

```mermaid
sequenceDiagram
  participant main
  participant total
  participant tax
  main->>total: total(items)  [push frame total]
  total->>tax: tax(subtotal)  [push frame tax]
  tax-->>total: return 8.0    [pop frame tax]
  total-->>main: return 108.0 [pop frame total]
```

What this means in practice:

- Every thread has its own stack (roughly 512 KB–1 MB by default, tuned with `-Xss`). Recursion that goes too deep throws `StackOverflowError`.
- Local variables live on the stack, so each thread has its own copy and no synchronization is needed. Objects live on the heap and can be shared between threads.
- In an exception's stack trace, the top line is the most recently pushed frame.
- Since Java 21, virtual threads keep their stacks on the heap, which is how you can have millions of them. The frame model itself is unchanged.

### Variable scope

- A **local variable** lives only inside the method (or `{}` block) that declares it. Other methods can't see it.
- A **parameter** is really just a local variable that gets its value at call time.
- A variable declared in `for (int i...)` or inside a loop body exists only within that loop. Two separate loops can both use `i`.
- Java **forbids shadowing** a local variable that is still in scope: you can't declare `i` in a loop if a local `i` was declared *above* it in the same method. A local `i` declared *after* the loop is fine, because the loop's `i` is out of scope by then.

```java
static void demo() {
    for (int i = 0; i < 3; i++) { }
    for (int i = 0; i < 3; i++) { }   // OK: separate scopes
    int i = 10;                       // OK: the loop variables are out of scope
    // for (int i = 0; ...) { }       // ERROR: i already exists in this scope
}
```

Local variables captured by a lambda or an anonymous class must be *effectively final*, meaning assigned exactly once.

### Java is always pass-by-value

:::pitfall[Java is always pass-by-value, even for objects]{level=junior}
The slides present this in a way that is easy to misread, so here is the precise version. Java **only passes by value**. For primitives, the copied value is the number itself. For reference types (arrays, objects), the copied value is the **reference**. Therefore:

```java
static void swap(int a, int b) { int t = a; a = b; b = t; }       // swaps only the copies
static void swapFirstTwo(int[] arr) { int t = arr[0]; arr[0] = arr[1]; arr[1] = t; } // mutates the shared object
static void reassign(int[] arr) { arr = new int[]{0, 0}; }         // changes only the copied reference

int x = 1, y = 2;
swap(x, y);              // x = 1, y = 2: unchanged

int[] data = {10, 20};
swapFirstTwo(data);      // data = [20, 10]: changed, both variables point to the same array
reassign(data);          // data is still [20, 10]
```
:::

```mermaid
flowchart LR
  subgraph main
    d[data: ref]
  end
  subgraph reassign
    p[arr: copy of ref]
  end
  H1[(array 20, 10)]
  H2[(new array 0, 0)]
  d --> H1
  p -. before assignment .-> H1
  p --> H2
```

:::tradeoff[Mutating an argument vs returning a new value]{level=mid}
With real pass-by-reference, a method that reassigns its parameter (`arr = new int[]{0, 0}`) would make the caller's `data` point to the new array. It doesn't, which proves Java passes by value. In API design, a method that quietly mutates an array or list passed in by the caller has a *side effect* that breeds bugs. Prefer returning a new object, or make it explicit in the name (`sortInPlace`).
:::

## 3. Arrays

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

If a method changes the elements of an array it receives, the caller sees the change (see pass-by-value above). The two copies of the slides word this differently, one says the changes are "applied" and the other that they are "kept", but they mean the same thing: changes made inside the method **persist** after it returns. Handy utilities:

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

## 4. Reading and writing text

### Writing to the console

| Method | What it does |
| --- | --- |
| `System.out.print(x)` | prints without a newline |
| `System.out.println(x)` | prints, then a newline |
| `System.out.printf(format, args...)` | prints using a format string |

```java
System.out.printf("%-10s|%8.2f|%05d%n", "Coffee", 35.5, 42);
// Coffee    |   35.50|00042
```

Common specifiers: `%d` integer, `%f` / `%.2f` floating point, `%s` string, `%b` boolean, `%c` char, `%n` the platform's line separator (prefer it to `\n`), `%-10s` left-aligned in 10 columns, `%,d` with thousands separators. `String.format` and `"...".formatted(...)` use the same syntax but return the string instead of printing it.

On a backend, don't log with `System.out`. Use a logger (SLF4J + Logback): log levels, async appenders, JSON output, trace ids.

### Reading from the console with Scanner

```java
Scanner in = new Scanner(System.in);
String word = in.next();          // one "word", stops at whitespace
int age = in.nextInt();           // likewise: nextByte, nextShort, nextLong, nextFloat, nextDouble, nextBoolean
String line = in.nextLine();      // the rest of the line, up to the line break
```

:::pitfall[`nextLine()` right after `nextInt()` returns an empty string]{level=junior}
**The `nextInt()`-then-`nextLine()` trap:** the user types `25⏎`. `nextInt()` reads `25` but **leaves the `⏎`** in the buffer. The next `nextLine()` hits that `⏎` immediately and returns an empty string, so it looks as if the input was "skipped". Two fixes:

```java
// Fix 1: consume the rest of the line
int age = in.nextInt();
in.nextLine();                          // swallow the leftover line break
String name = in.nextLine();

// Fix 2 (my preference): always read whole lines and parse them yourself
int age2 = Integer.parseInt(in.nextLine().trim());
```
:::

:::tradeoff[`Scanner` vs `BufferedReader` for reading input]{level=mid}
Always reading whole lines and parsing them yourself (`Integer.parseInt(in.nextLine().trim())`) is more consistent than mixing `nextInt()` with `nextLine()`, and makes error handling easier, since you can catch `NumberFormatException` right where you parse. For very large inputs (competitive programming, files of several hundred MB), `Scanner` is slow because it uses regular expressions; use a `BufferedReader` and split the lines yourself.
:::

### Reading a file

```java
import java.io.File;
import java.io.FileNotFoundException;
import java.util.Scanner;

try (Scanner sc = new Scanner(new File("data.txt"))) {   // the slide forgets the new before File
    while (sc.hasNext()) {          // is there another token?
        System.out.println(sc.next());
    }
} catch (FileNotFoundException e) {
    System.err.println("File not found: " + e.getMessage());
}
```

### Writing a file

```java
import java.io.PrintWriter;

try (PrintWriter out = new PrintWriter("report.txt")) {
    out.println("Report");
    out.print("Total: ");
    out.printf("%d%n", 123);
}   // try-with-resources calls close() for you, even if an exception is thrown
```

:::pitfall[`PrintWriter` never throws on a failed write]{level=mid}
`PrintWriter` has the same `print`, `println` and `printf` methods as `System.out`. Three production details the slides skip:

1. **Always close resources.** Without `close()`, buffered data can be lost and file descriptors leak. Always use try-with-resources.
2. **`PrintWriter` swallows errors:** it never throws `IOException` on a failed write; it only sets a flag you have to check with `checkError()`. For important data, prefer `Files.newBufferedWriter`, which does throw.
3. **Encoding:** specify `StandardCharsets.UTF_8`. Since Java 18, UTF-8 is the default (JEP 400), but code running on older JDKs still depends on the OS settings.
:::

:::tradeoff[`Files.readAllLines` vs `Files.lines`]{level=mid}
The modern NIO.2 (`java.nio.file`) style is shorter:

```java
Path path = Path.of("data.txt");
List<String> lines = Files.readAllLines(path);           // small file: load it all into memory
try (Stream<String> stream = Files.lines(path)) {        // large file: read lazily, line by line
    long errors = stream.filter(l -> l.contains("ERROR")).count();
}
Files.writeString(Path.of("out.txt"), "hello\n");        // write a string in one call
```
:::

## 5. Java I/O in more depth: byte streams, buffering and serialization

Section 4 only read and wrote text. This section looks at the whole `java.io` class family underneath, so it's clear why there are five or six ways to "read a file" and which one to pick in real code.

### 5.1. Byte streams and character streams

Disks and networks only know **bytes**. **Characters** appear only once bytes are decoded with a charset such as UTF-8. Java splits these two layers into two class families:

| | Byte streams | Character streams |
| --- | --- | --- |
| Base classes | `InputStream` / `OutputStream` | `Reader` / `Writer` |
| Unit | `byte` (`read()` returns 0–255, or -1 at the end) | UTF-16 `char` (`read()` returns the char code, or -1 at the end) |
| Used for | Images, audio, video, zip, PDF, any binary data | Text: `.txt`, `.csv`, `.json`, `.html` |
| File classes | `FileInputStream`, `FileOutputStream` | `FileReader`, `FileWriter` |
| Buffered | `BufferedInputStream`, `BufferedOutputStream` | `BufferedReader` (`readLine`), `BufferedWriter` (`newLine`) |
| Bridge | | `InputStreamReader` (bytes → chars), `OutputStreamWriter` (chars → bytes) |

You combine these classes by **wrapping one inside another**, which is the **Decorator** pattern: each layer adds one capability (buffering, charset decoding, formatting) while keeping the same `InputStream`/`Reader` type.

```mermaid
flowchart LR
  F["FileInputStream<br/>reads bytes from the file"] --> R["InputStreamReader<br/>decodes bytes → chars as UTF-8"]
  R --> B["BufferedReader<br/>reads in blocks, adds readLine()"]
  B --> P["Your code"]
```

```java
// Read text from any InputStream (file, socket, HTTP body) with an explicit charset
try (BufferedReader reader = new BufferedReader(
        new InputStreamReader(new FileInputStream("vi.txt"), StandardCharsets.UTF_8))) {
    String line;
    while ((line = reader.readLine()) != null) {
        System.out.println(line);
    }
}
```

The `InputStreamReader` bridge is where the charset gets applied. Decode a UTF-8 file as ISO-8859-1 and `"Xin chào Việt Nam"` turns into `"Xin chÃ o Viá»t Nam"`: no exception, just corrupted data. Before Java 11, `FileReader`/`FileWriter` had no charset parameter and always used the platform default; Java 11 added constructors that take a `Charset`. Closing the outermost wrapper is enough; it closes the inner ones.

### 5.2. Buffering: why reading one byte at a time is slow

Every `FileInputStream.read()` that fetches **one byte** is a call into the operating system (a system call), with a switch from user mode to kernel mode. A 20 MB file means about 20 million system calls to read it and another 20 million to write it. A buffer fixes that: `BufferedInputStream` reads an 8 KB block into memory, later `read()` calls are served from that array in RAM, and only when the block runs out does it go back to the OS. Writing works the same way: `BufferedOutputStream` fills 8 KB (or waits for `flush()`/`close()`) and then writes once.

:::tradeoff[Copying a file: byte by byte, buffered, `transferTo` or `Files.copy`]{level=mid}
I timed copying a 20 MB file on JDK 21 (my machine, only the ranking matters):

| Approach | Time |
| --- | --- |
| `FileInputStream.read()` one byte at a time, no buffer | ~37 seconds |
| Wrapped in `BufferedInputStream`/`BufferedOutputStream`, still one byte at a time | ~150 ms |
| Reading into a `byte[8192]` yourself | ~15 ms |
| `in.transferTo(out)` (Java 9) | ~10 ms |
| `Files.copy(src, dst)` | ~4 ms |

- Unbuffered byte-by-byte copying is only good for demonstrations; never ship it.
- Buffered but still calling `read()` per byte is vastly faster, yet it still pays one method call per byte.
- Copying between two streams (say, an HTTP request body into a file): `in.transferTo(out)`.
- Copying a file to a file: `Files.copy`. The JDK and the OS can use an in-kernel copy, so the data never passes through the Java heap.
:::

### 5.3. try-with-resources everywhere

Every stream, reader, writer, `Files.lines`, `Files.list`, `Files.walk`, connection, and file-backed `Scanner` holds an operating-system resource (a file descriptor, a socket). The rule: **whoever opens it closes it, with try-with-resources**.

```java
try (InputStream in = new BufferedInputStream(new FileInputStream("in.mp3"));
     OutputStream out = new BufferedOutputStream(new FileOutputStream("copy.mp3"))) {
    in.transferTo(out);
}   // closed in reverse order: out first, then in; out gets flushed on close
```

- Declare several resources separated by `;`; they are closed **in reverse order of opening**.
- If the `try` body throws and `close()` throws too, the `close()` exception is attached to the main one as *suppressed* (`e.getSuppressed()`), so the original error isn't lost. With the old `finally { in.close(); }` style, an exception in `finally` replaces the original one.
- Since Java 9 you can reuse an existing effectively final variable: `try (in) { ... }`.
- The `Stream<String>` from `Files.lines` must be closed too. Only `Files.readAllLines`, `readString` and `readAllBytes` close themselves, because they read everything in one go.

:::pitfall[`InputStream.available()` is not the file size]{level=junior}
`available()` returns an **estimate** of how many bytes can be read right now **without blocking**, not the total size of the data.

- For a `FileInputStream` on a local file it often happens to equal the remaining bytes, so the wrong code still "works" on a dev machine.
- It returns an `int`, so for files over 2 GB it is capped at `Integer.MAX_VALUE`. After a partial read it only reports what's left.
- For sockets, `System.in`, compressed streams and HTTP bodies it is usually 0, or only what has arrived in the buffer so far.

To get a file's size, use `Files.size(path)`. To read a whole stream, use `in.readAllBytes()` (Java 9) or `transferTo`; never allocate `new byte[in.available()]`.
:::

### 5.4. `java.nio.file.Files`: the modern default

`java.io.File` dates back to Java 1.0: many of its methods return `false` instead of saying what went wrong (`file.delete()` fails and you never learn why). NIO.2 (Java 7, `Path` + `Files`) throws informative exceptions (`NoSuchFileException`, `AccessDeniedException`), defaults to UTF-8, and covers almost every common operation:

```java
Path in = Path.of("data", "students.csv");

String all = Files.readString(in);                         // small file, UTF-8 by default
byte[] bytes = Files.readAllBytes(Path.of("logo.png"));    // small binary file
long size = Files.size(in);                                // the real size
boolean exists = Files.exists(in);

try (BufferedReader r = Files.newBufferedReader(in);       // large file: line by line, buffered
     BufferedWriter w = Files.newBufferedWriter(Path.of("report.txt"))) {
    String line;
    while ((line = r.readLine()) != null) {
        w.write(line.toUpperCase());
        w.newLine();
    }
}

Files.copy(src, dst, StandardCopyOption.REPLACE_EXISTING);
Files.createDirectories(Path.of("out", "2026", "11"));     // creates the whole directory tree
try (Stream<Path> files = Files.walk(Path.of("logs"))) {   // walks a directory tree; must be closed
    files.filter(p -> p.toString().endsWith(".log")).forEach(System.out::println);
}
```

A safe way to write a file while other processes may be reading it: write to a temp file in the **same directory**, then rename it in one step with `ATOMIC_MOVE`. Readers see either the old file or the complete new one, never a half-written file.

```java
Path target = Path.of("report.txt");
Path tmp = Files.createTempFile(target.toAbsolutePath().getParent(), "report", ".tmp");
Files.writeString(tmp, content);
Files.move(tmp, target, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
```

When do you still use `InputStream`/`Reader` directly? When the data doesn't come from a file: an HTTP body, a socket, a resource inside a jar (`getResourceAsStream`), decompressed data. `Files` hands them out when needed, too: `Files.newInputStream`, `Files.newBufferedReader`.

### 5.5. Serialization

**Serialization** turns an object into a sequence of bytes (to write to a file, send over the network, put in a cache); **deserialization** rebuilds the object from those bytes. Java's built-in mechanism uses `ObjectOutputStream`/`ObjectInputStream`:

```java
class User implements Serializable {
    private static final long serialVersionUID = 1L;
    private String name;
    private transient String password;     // not written out
    private transient int loginCount = 5;  // reads back as 0, not 5
}

try (var out = new ObjectOutputStream(Files.newOutputStream(Path.of("user.bin")))) {
    out.writeObject(user);
}
try (var in = new ObjectInputStream(Files.newInputStream(Path.of("user.bin")))) {
    User u = (User) in.readObject();       // password = null, loginCount = 0
}
```

- `Serializable` is a **marker interface**: it has no methods and only flags "this class may be serialized". Every non-`transient` field must be serializable too, or you get `NotSerializableException` at runtime.
- `transient` excludes a field from the written data (passwords, caches, connections). On the way back, the field holds its default value (`null`/`0`/`false`); neither the field initializer nor the class's constructor runs.
- `serialVersionUID` is the class's "version number". On read, the JVM compares the number in the data with the one in the current class and throws `InvalidClassException` if they differ. If you don't declare it, the JVM computes one from the class structure, so adding a method or a field may make old data unreadable. Declare it explicitly. Any value works (`1L` is common), and different classes sharing the same number is fine; change it only when you deliberately want to break compatibility.
- IDEs warn about a missing `serialVersionUID` on custom exceptions because `Throwable` implements `Serializable`, so every exception is serializable.
- These days you rarely call `ObjectOutputStream` yourself. You meet it indirectly: Spring Session or caches using `JdkSerializationRedisSerializer`, RMI, legacy systems.

:::til[Records are deserialized through their canonical constructor]{level=senior}
For an ordinary class, deserialization builds the object **without running that class's constructor**, so every check in the constructor is skipped: tweak a few bytes and you get `amount = -5` even though the constructor forbids negatives.

Records (Java 16) are handled differently: the JVM reads the component values from the stream and then **calls the canonical constructor**. A compact constructor like `record Money(long amount, String currency) { Money { if (amount < 0) throw ... } }` therefore still runs, and tampered data throws `InvalidObjectException`. If you're stuck with Java serialization, records are safer than ordinary classes.
:::

:::pitfall[Deserializing untrusted data can lead to remote code execution]{level=senior}
`ObjectInputStream.readObject()` instantiates **any serializable class on the classpath** named in the data, and runs hooks such as their `readObject` methods along the way. Attackers chain classes that already exist in libraries (Commons Collections, Spring...) into a *gadget chain* that runs arbitrary commands; the `(User)` cast happens only **after** the object graph is built, so it stops nothing. This was behind several critical vulnerabilities (WebLogic, Jenkins, JBoss around 2015–2016).

- Never deserialize data from an untrusted source (requests, cookies, an open message queue) with Java serialization.
- If you must, set an allow-list with `ObjectInputFilter` (JEP 290, Java 9), e.g. `ObjectInputFilter.Config.createFilter("com.myapp.dto.*;java.base/*;!*")`, or a JVM-wide filter via `-Djdk.serialFilter=...`.
:::

:::tradeoff[Java serialization vs JSON/Protobuf]{level=senior}
| | Java serialization | JSON (Jackson) | Protobuf/Avro |
| --- | --- | --- | --- |
| Human-readable | No | Yes | No |
| Readable from other languages | Java only | Every language | Every language (with the schema) |
| Class evolution | Brittle (`serialVersionUID`, renaming a package breaks it) | Flexible: ignores unknown fields, has defaults | Clear rules based on field numbers |
| Security | High risk (gadget chains) | Safe with polymorphic default typing turned off | Safe |
| Size, speed | Large, slow | Medium | Small, fast |

Default to JSON for APIs, caches and messages. Pick Protobuf/Avro when you need a strict schema, high throughput, or communication across many services (gRPC, Kafka). For a Redis cache in Spring, configure `GenericJackson2JsonRedisSerializer` (or an equivalent JSON serializer) instead of the default JDK serializer. Java serialization only makes sense when you're forced to stay compatible with a legacy system, and then always with an `ObjectInputFilter`.
:::

## Exercises

Each prompt is a short paraphrase. All solutions were run on JDK 21.

### Loops and methods

**1. Read numbers until the user enters 0, then print the sum.**

```java
Scanner in = new Scanner(System.in);
long sum = 0;
int n;
do {
    n = Integer.parseInt(in.nextLine().trim());
    sum += n;
} while (n != 0);
System.out.println("Sum = " + sum);
```

`do-while` fits because you always read at least one number, and adding the final 0 doesn't change the sum.

**2. Addition quiz: generate two random numbers and keep asking for their sum until the user gets it right.**

```java
var random = java.util.concurrent.ThreadLocalRandom.current();
int a = random.nextInt(1, 100), b = random.nextInt(1, 100);
Scanner in = new Scanner(System.in);
int attempts = 0;
while (true) {
    System.out.printf("%d + %d = ? ", a, b);
    attempts++;
    if (Integer.parseInt(in.nextLine().trim()) == a + b) break;
    System.out.println("Wrong, try again.");
}
System.out.println("Correct after " + attempts + " attempt(s).");
```

**3. Print the multiplication table**: see the nested-loops section above. The slide's follow-up question, "how many times does the print run?", has the answer 45.

**4. Greatest common divisor of two numbers** (e.g. 16 and 24 give 8). Euclid's algorithm: `gcd(a, b) = gcd(b, a mod b)`, stopping when `b = 0`.

```java
static long gcd(long a, long b) {
    a = Math.abs(a); b = Math.abs(b);
    while (b != 0) {
        long t = a % b;
        a = b;
        b = t;
    }
    return a;
}
```

That is O(log min(a, b)). Trying every candidate from min(a, b) downwards is O(n), far slower for 9-digit numbers.

**5. Palindromes** (strings that read the same both ways): `noon` and `et4554te` are true, `ronin` is false.

```java
static boolean isPalindrome(String s) {
    for (int i = 0, j = s.length() - 1; i < j; i++, j--) {
        if (s.charAt(i) != s.charAt(j)) return false;
    }
    return true;
}
```

Two pointers: O(n) time, O(1) extra memory. `new StringBuilder(s).reverse().toString().equals(s)` is shorter but uses O(n) extra memory.

**6. Print the first 50 primes.** **The slide's example starts with "1, 2, 3, 5…", but 1 is not prime.** A prime is greater than 1 and has exactly two divisors, 1 and itself.

```java
static boolean isPrime(int n) {
    if (n < 2) return false;
    if (n % 2 == 0) return n == 2;
    for (int d = 3; (long) d * d <= n; d += 2) {   // widen to long so d*d can't overflow
        if (n % d == 0) return false;
    }
    return true;
}

static int[] firstPrimes(int count) {
    int[] primes = new int[count];
    int found = 0;
    for (int n = 2; found < count; n++) {
        if (isPrime(n)) primes[found++] = n;
    }
    return primes;   // 2, 3, 5, 7, 11, ..., 229
}
```

If you need every prime below a large N, use the **sieve of Eratosthenes**, which runs in O(N log log N).

**7. Convert hexadecimal to decimal.** Walk from left to right, computing `result = result * 16 + digit` at each step (Horner's method).

```java
static int hexToDecimal(String hex) {
    int result = 0;
    for (char c : hex.toUpperCase().toCharArray()) {
        int digit;
        if (c >= '0' && c <= '9') digit = c - '0';
        else if (c >= 'A' && c <= 'F') digit = c - 'A' + 10;
        else throw new IllegalArgumentException("Invalid hex digit: " + c);
        result = result * 16 + digit;
    }
    return result;   // "1A" -> 26, "FF" -> 255
}
```

The standard library already has `Integer.parseInt("1A", 16)`. Write it yourself to understand the algorithm; at work, use the built-in.

### Arrays and files

**8. Sum the elements of an array.** Use a `long` accumulator to avoid overflow:

```java
static long sum(int[] a) {
    long s = 0;
    for (int x : a) s += x;
    return s;               // or Arrays.stream(a).asLongStream().sum()
}
```

**9. Return the index of n in an array, or -1 if it's missing** (linear search, O(n)):

```java
static int indexOf(int[] a, int target) {
    for (int i = 0; i < a.length; i++) if (a[i] == target) return i;
    return -1;
}
```

**10. Largest element of a 2D array.** Start from `Integer.MIN_VALUE`, not 0, because the array might be all negative, and handle empty rows:

```java
static int max2D(int[][] m) {
    int max = Integer.MIN_VALUE;
    boolean any = false;
    for (int[] row : m) for (int x : row) { max = Math.max(max, x); any = true; }
    if (!any) throw new IllegalArgumentException("Empty matrix");
    return max;
}
```

**11. Write a 3D array to a text file.**

```java
static void write3D(int[][][] cube, Path file) throws IOException {
    try (PrintWriter out = new PrintWriter(Files.newBufferedWriter(file))) {
        for (int layer = 0; layer < cube.length; layer++) {
            out.printf("Layer %d%n", layer);
            for (int[] row : cube[layer]) {
                StringJoiner line = new StringJoiner(" ");
                for (int x : row) line.add(String.valueOf(x));
                out.println(line);
            }
        }
    }
}
```

**12. Read every integer in a file, sum them, and write the result to another file.** The file may contain other text, so skip tokens that aren't numbers:

```java
static long sumIntegersInFile(Path in, Path out) throws IOException {
    long total = 0;
    try (Scanner sc = new Scanner(in)) {
        while (sc.hasNext()) {
            if (sc.hasNextLong()) total += sc.nextLong();
            else sc.next();                 // skip non-numeric tokens
        }
    }
    Files.writeString(out, total + System.lineSeparator());
    return total;
}
```

**13. Symmetric array** (reads the same both ways, e.g. `[1, 2, 3, 2, 1]`), printing YES/NO. Same two-pointer idea as the palindrome:

```java
static boolean isSymmetric(int[] a) {
    for (int i = 0, j = a.length - 1; i < j; i++, j--) if (a[i] != a[j]) return false;
    return true;
}
```

:::pitfall[`a * b / gcd(a, b)` can overflow: divide before multiplying]{level=mid}
**14. GCD and LCM for several pairs** (each number has at most 9 digits; the first line gives the number of test cases). Watch out: the LCM of two 9-digit numbers can reach about 10¹⁸. That still fits in a `long`, but you must **divide before multiplying** so the intermediate value doesn't overflow:

```java
static long lcm(long a, long b) { return a / gcd(a, b) * b; }   // not a * b / gcd

public static void main(String[] args) throws IOException {
    BufferedReader br = new BufferedReader(new InputStreamReader(System.in));
    int t = Integer.parseInt(br.readLine().trim());
    StringBuilder out = new StringBuilder();
    while (t-- > 0) {
        StringTokenizer st = new StringTokenizer(br.readLine());
        long a = Long.parseLong(st.nextToken()), b = Long.parseLong(st.nextToken());
        out.append(gcd(a, b)).append(' ').append(lcm(a, b)).append('\n');
    }
    System.out.print(out);   // buffer the output and print once; much faster than println per line
}
```
:::

**15. Find the value that appears more than once and whose first occurrence comes earliest**; print `NO` if there is none. N can be 100,000, so O(n²) is out. Count frequencies with a `HashMap`, then scan the array again from the start:

```java
static String firstRepeated(int[] a) {
    Map<Integer, Integer> count = new HashMap<>();
    for (int x : a) count.merge(x, 1, Integer::sum);
    for (int x : a) if (count.get(x) > 1) return String.valueOf(x);
    return "NO";
}
// [1, 5, 3, 4, 5, 3] -> 5 (both 5 and 3 repeat, but 5 appears first)
```

O(n) time and O(n) memory.

**16. Count the even divisors of N (N ≤ 10⁹, up to 100 test cases).** Checking every number from 1 to N is 10⁹ × 100 operations, far too slow. The insight: an odd N has no even divisors. For an even N, every even divisor has the form `2k` where `k` divides `N/2`. So you only need to count the divisors of `N/2`, which takes O(√N):

```java
static int countEvenDivisors(int n) {
    if (n % 2 != 0) return 0;
    int m = n / 2, count = 0;
    for (int d = 1; (long) d * d <= m; d++) {
        if (m % d == 0) count += (d == m / d) ? 1 : 2;
    }
    return count;
}
```

I cross-checked this against brute force for every n < 500.

**17. Multiply an N×M matrix A by its transpose.** The result is N×N, with `C[i][j] = Σₖ A[i][k] · A[j][k]`. There's no need to build the transpose, because `Aᵀ[k][j] = A[j][k]`:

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

## Interview questions

### Junior

:::interview[How do while, do-while and for differ?]{level=junior}
`while` checks first and may run zero times. `do-while` runs first and checks afterwards, so it always runs at least once. `for` packs initialization, condition and update into one line and suits a known number of iterations. For-each walks arrays or `Iterable`s when you don't need the index.
:::

:::interview[What is the difference between break and continue? What happens after continue in a for loop?]{level=junior}
`break` leaves the nearest loop (or a labeled one). `continue` skips the rest of the current iteration. In a `for` loop, the update (`i++`) runs next and then the condition is checked. In `while`/`do-while`, control jumps straight to the condition.
:::

:::interview[What are the default element values of `new int[3]`, `new boolean[2]` and `new String[2]`?]{level=junior}
`0`, `false` and `null`. Local variables have no default value; reading one before assignment is a compile error.
:::

:::interview[Why does `nextLine()` return an empty string right after `nextInt()`?]{level=junior}
`nextInt()` reads only the number and leaves the line break in the buffer. `nextLine()` immediately reads up to that line break and returns an empty string. Either add an extra `nextLine()` to consume it, or always read whole lines and parse them yourself.
:::

:::interview[What's the difference between byte streams and character streams, and when do you use each?]{level=junior}
Byte streams (`InputStream`/`OutputStream`) read and write raw bytes and suit any binary data: images, audio, zip files. Character streams (`Reader`/`Writer`) work with characters decoded through a charset and are meant for text. `InputStreamReader`/`OutputStreamWriter` bridge the two, and you should always pass an explicit charset (`StandardCharsets.UTF_8`).
:::

### Mid

:::interview[Is Java pass-by-value or pass-by-reference?]{level=mid}
Always pass-by-value. For objects, the value being copied is the reference. So a method can change the *contents* of the object the caller points to, but reassigning the parameter to another object has no effect on the caller's variable.
:::

:::interview[How do the stack and the heap differ? When do you get StackOverflowError versus OutOfMemoryError?]{level=mid}
Each thread has its own stack of frames holding locals and parameters, and a frame is freed as soon as its method returns. The heap is shared by all threads, holds objects, and is cleaned up by the GC. `StackOverflowError` comes from recursion that is too deep or has no base case. `OutOfMemoryError: Java heap space` happens when reachable objects exceed `-Xmx`, typically because of a leak (an unbounded cache, listeners that are never removed).
:::

:::interview[How is a 2D array stored in Java? Why is row-by-row iteration faster than column-by-column?]{level=mid}
It's an array of references, and each row is a separate 1D array that can have its own length. Elements within a row are contiguous, so row-major iteration uses CPU cache lines well. Column-major iteration hops between different objects and causes cache misses.
:::

:::interview[Why use try-with-resources for files?]{level=mid}
It guarantees `close()` runs even when an exception is thrown, so buffers are flushed and file descriptors are released. If both the body and `close()` throw, the `close()` exception is attached to the primary one as a *suppressed exception*, so the original error isn't lost. Any `AutoCloseable` works with it.
:::

:::interview[Why is copying a file with byte-by-byte `read()` slow? How does `BufferedInputStream` help? Can `available()` tell you the file size?]{level=mid}
Each `read()` on a `FileInputStream` is a system call, so a 20 MB file costs tens of millions of switches into the kernel. `BufferedInputStream` reads 8 KB blocks into RAM and serves later `read()` calls from there. In real code, use `in.transferTo(out)` or `Files.copy`. `available()` is only an estimate of the bytes readable without blocking; it's an `int` capped at 2 GB and is usually 0 for sockets. Get the file size with `Files.size`.
:::

:::interview[What are `serialVersionUID` and `transient` for?]{level=mid}
`serialVersionUID` is the version number of a `Serializable` class. On deserialization, if the number in the data differs from the current class's, you get `InvalidClassException`. If you don't declare it, the JVM derives one from the class structure, so a small change breaks compatibility; declare it explicitly. `transient` excludes a field from serialization (passwords, caches, connections); on the way back it holds its default value and its initializer doesn't run.
:::

### Senior

:::interview[Why is `ArrayList.add` amortized O(1) when it sits on top of a fixed-size array?]{level=senior}
When the array is full, `ArrayList` allocates one about 1.5 times larger and copies everything over, which is O(n). Because capacity grows geometrically, the total copying cost across n adds is O(n), or O(1) per add on average. If you know the size up front, use `new ArrayList<>(expectedSize)` to avoid repeated copies and the extra garbage they create.
:::

:::interview[How would you process a 20 GB log file?]{level=senior}
Not with `readAllLines`; that blows the heap. Stream it line by line with `Files.lines` or a `BufferedReader` so memory stays constant, and specify the charset. If speed matters, split the file into byte ranges and process them in parallel, use memory-mapped I/O (`FileChannel.map`), or move to a stream- or batch-processing tool. Measure before you optimize.
:::

:::interview[Why is Java serialization considered a security risk, and what do you use instead?]{level=senior}
`readObject()` instantiates any serializable class on the classpath named in the data and runs its hooks before your cast happens, so attackers can chain existing classes into a gadget chain for remote code execution. On top of that, the format is Java-only, brittle when classes change, and bulky. Use JSON (Jackson, with polymorphic default typing off) or Protobuf/Avro. If you're stuck with it, set an allow-list with `ObjectInputFilter` (JEP 290), and prefer records, which go through the canonical constructor on deserialization.
:::

:::interview[Recursion versus loops: when should you rewrite recursion as iteration in Java?]{level=senior}
Java has no tail-call optimization, so every call costs a frame. Recursion whose depth grows with the input size, such as walking a long linked list or a degenerate tree, can overflow the stack. Rewrite it as a loop with an explicit stack or queue (`ArrayDeque`). Recursion is fine when the depth is O(log n), as with balanced trees or divide and conquer.
:::

## Useful phrases for interviews

- "The loop is **bounded by** the input size, so this runs in **linear time**."
- "Two nested loops over the same input give me **quadratic complexity**, so I'd swap the inner loop for a hash lookup."
- "Java is **strictly pass-by-value**; for objects, it's the **reference** that gets copied."
- "That method **mutates its argument**, which is a hidden side effect; I'd rather return a new list."
- "Arrays are **contiguous in memory**, which makes them **cache-friendly**."
- "I always wrap I/O in **try-with-resources** so the handle is released even on failure."
- "For a file that doesn't fit in memory, I **stream it lazily** instead of loading it all at once."
- "**Buffering cuts the number of system calls** from one per byte to one per block."
- "I always **pass an explicit charset** when turning bytes into text."
- "I wouldn't **deserialize untrusted data** with Java serialization; I'd use JSON with a fixed schema instead."
- "This recursion depth is **proportional to the input**, so I'd convert it to an **iterative version** with an explicit stack."

---

Notes based on the Fundamentals of Backend course (Ronin Engineer) and the Hỏi Dân IT Java Core material, plus my own research, rewritten in my own words.
