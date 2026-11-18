---
title: "Java basics: console I/O and text files"
description: "printf, Scanner and the nextLine trap, reading and writing text files with Scanner, PrintWriter, FileWriter and BufferedReader, try-with-resources and java.nio.file.Files."
date: 2026-11-17
area: java-core
level: junior
kind: concept
series: backend-fundamentals
tags: [file-io, scanner, nio-files, try-with-resources, charset]
---

> **Java basics** series: [1. JVM and JDK](/en/posts/java-co-ban) · [2. Hello World and the three kinds of errors](/en/posts/hello-world-va-ba-loai-loi-java) · [3. Variables and types](/en/posts/bien-va-kieu-du-lieu-java) · [4. Operators and branching](/en/posts/toan-tu-va-re-nhanh-java) · [5. Loops and methods](/en/posts/java-co-ban-phan-2) · [6. Arrays and strings](/en/posts/mang-va-chuoi-java) · **7. Console and text files** · [8. Byte streams and serialization](/en/posts/byte-stream-va-serialization)

Every program needs to take data in and send results out: from the keyboard, to the screen, and most of all from and to files. In a backend, reading and writing text files is everywhere: CSV imports, report exports, config files, log processing.

This post covers `printf`, `Scanner` and the `nextLine` trap, reading and writing text files with `Scanner`, `PrintWriter`, `FileReader`/`FileWriter` and `BufferedReader`/`BufferedWriter`, try-with-resources, and `java.nio.file.Files`. Read [arrays and strings](/en/posts/mang-va-chuoi-java) first. Byte streams, buffering and serialization are in the next post: [byte streams and serialization](/en/posts/byte-stream-va-serialization).

## 1. Reading and writing text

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

### `FileReader`, `FileWriter` and `BufferedWriter`

These are the "original" `java.io` classes for text files, still common in older code and in course material:

```java
try (FileReader reader = new FileReader("lines.txt", StandardCharsets.UTF_8)) {   // the charset parameter needs Java 11+
    int c;
    while ((c = reader.read()) != -1) {        // read() returns one character as an int, -1 at end of file
        System.out.print((char) c);
    }
}

try (FileWriter w = new FileWriter("log.txt")) { w.write("a\n"); }          // creates the file or OVERWRITES it
try (FileWriter w = new FileWriter("log.txt", true)) { w.write("b\n"); }    // true = append to the end
try (BufferedWriter w = new BufferedWriter(new FileWriter("log.txt", true))) {
    w.write("c");
    w.newLine();                                 // the OS-specific line separator
}
// log.txt now has 3 lines: a, b, c

Files.write(Path.of("lines.txt"), List.of("x", "y"));                              // overwrite
Files.write(Path.of("lines.txt"), List.of("z"), StandardOpenOption.APPEND);         // append
```

- `read()` returns an `int` rather than a `char` so there's room for `-1` to signal the end of the data.
- `FileWriter`, `PrintWriter` and `Files.write` all **overwrite** by default. Forget that and the old data is gone; to append you must say so (`true` or `StandardOpenOption.APPEND`).
- Reading character by character without a buffer is very slow (the reason is in [the byte streams post](/en/posts/byte-stream-va-serialization)), so in practice you read lines with `BufferedReader` or `Files.newBufferedReader`, write with `BufferedWriter`, and wrap a `PrintWriter` around it when you need `printf`.
- `%f` in `printf` prints 6 decimal places by default (`3.141593`); for fewer, say so, e.g. `%.3f`.

## 2. try-with-resources everywhere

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

## 3. `java.nio.file.Files`: the modern default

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

## Exercises

Each prompt is a short paraphrase. All solutions were run on JDK 21.

**1. Write a 3D array to a text file.**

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

**2. Read every integer in a file, sum them, and write the result to another file.** The file may contain other text, so skip tokens that aren't numbers:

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

**3. Read students from a CSV file and write a report.** Each line of `students.txt` looks like `Name,Score`. Read it with a `BufferedReader`, turn each line into a `Student` object, compute the average, then use a `PrintWriter` to write `report.txt` as an aligned table of name, score (2 decimals) and PASS/FAIL (pass at 5 or more), with the average at the bottom. Finally print `Report generated successfully to report.txt`.

```java
import java.io.BufferedReader;
import java.io.IOException;
import java.io.PrintWriter;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public class StudentReport {
    record Student(String name, double score) {
        boolean passed() { return score >= 5.0; }
    }

    // Steps 1-2: read "Name,Score" lines, skip blank lines, report bad lines with their line number
    static List<Student> readStudents(Path file) throws IOException {
        List<Student> students = new ArrayList<>();
        try (BufferedReader reader = Files.newBufferedReader(file, StandardCharsets.UTF_8)) {
            String line;
            int lineNo = 0;
            while ((line = reader.readLine()) != null) {
                lineNo++;
                if (line.isBlank()) continue;
                String[] parts = line.split(",");
                try {
                    if (parts.length != 2) throw new IllegalArgumentException("expected exactly 2 columns");
                    String name = parts[0].strip();
                    double score = Double.parseDouble(parts[1].strip());
                    if (name.isEmpty() || score < 0 || score > 10) throw new IllegalArgumentException("empty name or score outside [0, 10]");
                    students.add(new Student(name, score));
                } catch (IllegalArgumentException e) {   // NumberFormatException is an IllegalArgumentException too
                    System.err.printf("Skipping line %d \"%s\": %s%n", lineNo, line, e.getMessage());
                }
            }
        }
        return students;
    }

    // Steps 3-4: compute the average and write an aligned report
    static void writeReport(List<Student> students, Path file) throws IOException {
        try (PrintWriter out = new PrintWriter(Files.newBufferedWriter(file, StandardCharsets.UTF_8))) {
            out.println("====== STUDENT REPORT ======");
            out.printf(Locale.ROOT, "%-12s%8s%10s%n", "Name", "Score", "Pass/Fail");
            out.println("-".repeat(30));
            double sum = 0;
            for (Student s : students) {
                out.printf(Locale.ROOT, "%-12s%8.2f%10s%n", s.name(), s.score(), s.passed() ? "PASS" : "FAIL");
                sum += s.score();
            }
            out.println("-".repeat(30));
            if (students.isEmpty()) out.println("Average Score: N/A");
            else out.printf(Locale.ROOT, "Average Score: %.2f%n", sum / students.size());
            out.println("=".repeat(30));
            if (out.checkError()) throw new IOException("Failed to write " + file);
        }
    }

    public static void main(String[] args) throws IOException {
        List<Student> students = readStudents(Path.of("students.txt"));
        writeReport(students, Path.of("report.txt"));
        System.out.println("Report generated successfully to report.txt");   // step 5
    }
}
```

Run against a file with five valid lines, a blank line, a `Broken line` and a `Lan,abc` line: the two bad lines are reported on `System.err` with their line numbers, and the rest still makes it into the report:

```text
====== STUDENT REPORT ======
Name           Score Pass/Fail
------------------------------
hoidanit        8.50      PASS
Nam             6.00      PASS
An              9.20      PASS
Eric            7.50      PASS
Mai             4.25      FAIL
------------------------------
Average Score: 7.09
==============================
```

- `%-12s` left-aligns in 12 columns and `%8.2f` right-aligns in 8 with 2 decimals, so the columns line up whatever the name length. The sample in the original task is aligned by hand, and its columns drift.
- An empty file prints `N/A` instead of dividing by zero.
- `PrintWriter` doesn't throw on failed writes, so call `checkError()` before closing.
- What a senior would add: use a CSV library (Apache Commons CSV, Jackson CSV), because real CSV has quoted commas, BOMs and header rows; decide explicitly what to do with bad lines (skip and log, or fail the whole batch); write the report to a temp file and `ATOMIC_MOVE` it so nobody reads a half-written report.

## Interview questions

### Junior

:::interview[Why does `nextLine()` return an empty string right after `nextInt()`?]{level=junior}
`nextInt()` reads only the number and leaves the line break in the buffer. `nextLine()` immediately reads up to that line break and returns an empty string. Either add an extra `nextLine()` to consume it, or always read whole lines and parse them yourself.
:::

:::interview[Does `FileWriter` overwrite or append? How do you append?]{level=junior}
By default `FileWriter`, `PrintWriter` and `Files.write`/`writeString` create a new file or **overwrite** the existing one. To append: `new FileWriter(path, true)`, or `Files.writeString(path, text, StandardOpenOption.CREATE, StandardOpenOption.APPEND)`. For real logging, use a logging library, which also handles appending, file rotation and concurrent writes from many threads.
:::

### Mid

:::interview[Why use try-with-resources for files?]{level=mid}
It guarantees `close()` runs even when an exception is thrown, so buffers are flushed and file descriptors are released. If both the body and `close()` throw, the `close()` exception is attached to the primary one as a *suppressed exception*, so the original error isn't lost. Any `AutoCloseable` works with it.
:::

:::interview[`Files.readAllLines`, `Files.lines` or `BufferedReader`: which do you pick?]{level=mid}
`readAllLines`/`readString` load the whole file into memory, are concise and close the file themselves: fine for small files (config, a few MB). `Files.lines` returns a lazy `Stream<String>` with constant memory however big the file is, but it must be closed with try-with-resources. `BufferedReader.readLine` in a loop is lazy too, and suits cases where you need per-line control (counting lines, per-line error handling, stopping early). Specify the charset in all three.
:::

:::interview[Why should you specify a charset when reading or writing text? What changed in Java 18?]{level=mid}
A file only holds bytes; decode the same bytes with a different charset and you get different text, with no exception to warn you (Vietnamese turns into `Viá»t`). Before Java 18, `FileReader`, `FileWriter`, `Scanner(File)` and `String.getBytes()` used the OS default encoding, so the same code worked on macOS and broke on Windows. Since Java 18 (JEP 400), UTF-8 is the default everywhere. Still, write `StandardCharsets.UTF_8` explicitly so the code is correct on older JDKs and the intent is obvious.
:::

### Senior

:::interview[How would you process a 20 GB log file?]{level=senior}
Not with `readAllLines`; that blows the heap. Stream it line by line with `Files.lines` or a `BufferedReader` so memory stays constant, and specify the charset. If speed matters, split the file into byte ranges and process them in parallel, use memory-mapped I/O (`FileChannel.map`), or move to a stream- or batch-processing tool. Measure before you optimize.
:::

:::interview[How do you write a file so other processes never read a half-written version?]{level=senior}
Write all the content to a temp file **in the same directory** (same filesystem), close it, then rename it over the target with `Files.move(tmp, target, ATOMIC_MOVE, REPLACE_EXISTING)`. The rename is atomic at the OS level, so readers see either the old file or the complete new one. If you must be sure the data reached the disk before the rename (to survive a power cut), call `FileChannel.force(true)` on the temp file. A temp file in another directory (such as `/tmp`) may be on a different filesystem, and then the move is no longer atomic.
:::

## Useful phrases for interviews

- "I always wrap I/O in **try-with-resources** so the handle is released even on failure."
- "For a file that doesn't fit in memory, I **stream it lazily** instead of loading it all at once."
- "I always **pass an explicit charset** when turning bytes into text."
- "`FileWriter` **overwrites by default**; I pass `true` or `APPEND` when I need **append mode**."
- "We write to a temp file and do an **atomic move**, so readers never see a **partial file**."
- "We **log malformed lines** with their line number and keep processing the rest of the batch."
- "For anything beyond trivial CSV I'd use a proper parser, because **quoted fields can contain the delimiter**."
- "`PrintWriter` **swallows I/O errors**, so I check `checkError()` or use a `BufferedWriter` that throws."

---

Notes based on the Fundamentals of Backend course (Ronin Engineer) and the Hỏi Dân IT Java Core material, plus my own research, rewritten in my own words.
