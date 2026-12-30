---
title: Reading and writing files
goal: Save data to a file so it is still there after you close the program.
minutes: 16
---

Last night you entered 20 expenses and shut the computer down; this morning the list is empty. Variables and objects live in RAM, memory that is taken back when the program stops.

## Write and read a file with Files.writeString and Files.readAllLines

**For data to survive closing the program, you have to write it to a file on the disk.**

This program creates a temporary file to try things out and deletes it at the end:

```java run
void main() throws IOException {
    Path file = Files.createTempFile("expenses", ".csv");
    Files.writeString(file, "2026-12-26,Phở bò,45000\n");
    Files.writeString(file, "2026-12-27,Petrol,90000\n", StandardOpenOption.APPEND);

    List<String> lines = Files.readAllLines(file);
    IO.println("Lines: " + lines.size());
    for (String line : lines) {
        String[] parts = line.split(",");
        IO.println(parts[1] + ": " + parts[2]);
    }
    Files.delete(file);
}
```

```output
Lines: 2
Phở bò: 45000
Petrol: 90000
```

| Code | Meaning |
| --- | --- |
| `Path` | The location of a file, such as `Path.of("expenses.csv")` |
| `writeString` | Writes a string, with `\n` as the line break |
| `APPEND` | Adds to the end of the file |
| `readAllLines` | Reads the whole file, one list element per line |
| `split(",")` | Cuts a line at the commas. This kind of file is called CSV |

`throws IOException` has to be there because reading and writing can fail even when the code is correct, for example when the disk is full. It is a checked exception, so Java makes you handle it or declare it.

If you forget `APPEND`:

```java run
void main() throws IOException {
    Path file = Files.createTempFile("expenses", ".csv");
    Files.writeString(file, "Pho,45000\n");
    Files.writeString(file, "Petrol,90000\n");
    IO.println(Files.readAllLines(file));
    Files.delete(file);
}
```

```output
[Petrol,90000]
```

`writeString` clears the old contents before it writes, and it gives no warning.

## Handle NoSuchFileException when the file does not exist

**On the very first run the file does not exist yet, so check with `Files.exists(file)` before reading.**

```java fails
void main() throws IOException {
    IO.println(Files.readAllLines(Path.of("not-yet.csv")));
}
```

```output
java.nio.file.NoSuchFileException: not-yet.csv
```

- The file is missing: use an empty list.
- The file is there and you still get the error: print `file.toAbsolutePath()` to see where Java is looking. A path like `not-yet.csv` starts from the folder where you run the program.

## Store Vietnamese text with the UTF-8 encoding

**Vietnamese text shows correctly only when a file is read with the same encoding it was written with.**

A disk can hold only bytes, which are numbers from 0 to 255. An encoding says which letter becomes which bytes. The most common is UTF-8, and the `Files` methods here use it by default.

```java run
void main() throws IOException {
    Path file = Files.createTempFile("text", ".txt");
    Files.writeString(file, "Phở");
    IO.println("Phở".length() + " characters, " + Files.size(file) + " bytes");
    Files.delete(file);
}
```

```output
3 characters, 5 bytes
```

`ở` takes three bytes. If another program reads this file with a different encoding, the letters show up as strange symbols, although the bytes are still correct.

## Close files with try-with-resources

**Open a file in the parentheses of `try` and it is closed when the block ends, even after an exception.**

This is called try-with-resources. Use it for a file of several gigabytes, which takes a lot of RAM to read in one go:

```java
try (BufferedReader reader = Files.newBufferedReader(file)) {
    String line = reader.readLine();
    while (line != null) {
        IO.println(line);
        line = reader.readLine();
    }
}
```

`readLine()` returns the next line, or `null` at the end of the file. Forget to close files often enough and the program cannot open any more, because the operating system limits how many are open at once. `readAllLines` and `writeString` close theirs.

It works for any object with the interface `AutoCloseable`, meaning it has a `close()` method. Step through and notice that `close()` runs before the `catch` block:

```java trace
class Notebook implements AutoCloseable {
    @Override
    public void close() {
        IO.println("Notebook closed");
    }
}

void main() {
    try (Notebook book = new Notebook()) {
        IO.println("Writing");
        throw new IllegalStateException("disk full");
    } catch (IllegalStateException e) {
        IO.println("Error: " + e.getMessage());
    }
}
```

```output
Writing
Notebook closed
Error: disk full
```

## Your turn

Do this one on your own computer, because it needs a real file.

1. Create `Diary.java` with `void main() throws IOException` and `Path file = Path.of("diary.txt")`.
2. Ask the user for a sentence with `IO.readln("How was today? ")`.
3. Add one line to the end of the file: `LocalDate.now()` (today's date), a comma, the sentence, and `\n` at the end. Call `Files.writeString(file, line, StandardOpenOption.CREATE, StandardOpenOption.APPEND)`, where `line` is that text. `CREATE` makes the file if it does not exist.
4. Read the file back, then print the number of lines and each line.

To check your work, run `java Diary.java` three times and enter three sentences, one of them with accents, such as `Phở ngon`. The third run must print 3 lines with the accents intact. Opening `diary.txt` in your code editor shows the same 3 lines. Delete the file and run again: it prints 1 line and no error.

## Check yourself

::::deep[Why does a file written on one computer show strange symbols on another?]
The two sides use different encodings. The data is not damaged: read it with the encoding it was written with and the text shows correctly.
::::

::::deep[What does a plain `reader.close()` on the last line miss, compared with try-with-resources?]
If a line above it throws, the `close()` line never runs and the file stays open. Try-with-resources closes it in both cases.
::::

::::deep[Two programs read the tracker, each adds one expense and writes the whole file back. What happens?]
The one that writes last wipes out the other one's expense. A file by itself has no way to put several writers in order. That is one reason people use a database, which you will meet in the next stage.
::::

## When an interviewer asks

:::interview[What is try-with-resources for?]{level=junior}
**It makes sure that what you opened, such as a file or a connection, is closed when the `try` block ends, even after an exception.**

It takes any object with the `AutoCloseable` interface and calls `close()` for you. Several resources are closed in reverse order. Compared with closing in `finally`, it is shorter and harder to forget.
:::
