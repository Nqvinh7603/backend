---
title: Reading and writing files
goal: Save data to a file so it is still there after you close the program.
minutes: 16
---

You enter 20 expenses and close the program. When you open it again, the tracker is empty. Variables and objects live in RAM, the computer's working memory. When a program stops, the operating system (Windows, macOS…) takes that RAM back.

## In plain words

A **file** is a row of **bytes** (numbers from 0 to 255) on the disk. It stays there after the program stops. Writing a file copies data from RAM to disk; reading copies it back.

The disk knows only bytes, not letters. So there has to be an agreed table that says which letter becomes which bytes. The most widely used one today is **UTF-8**, which covers Vietnamese as well.

## Try it

This program creates a temporary file to play with, then deletes it:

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

- A `Path` is the way to a file. For a file of your own, write `Path.of("expenses.csv")`.
- `writeString` writes a string. `\n` is the line break character.
- `StandardOpenOption.APPEND` means add to the end.
- `readAllLines` reads the whole file, one element per line. For a very large file, read line by line to save RAM.
- `throws IOException` lets read and write errors travel up. `IOException` is a checked exception, because correct code cannot prevent a full disk or a deleted file.

One record per line, with commas between the parts: this kind of file is called **CSV**.

## Inside the machine

The `Files` methods in this lesson use UTF-8 unless you say otherwise. The number of letters and the number of bytes can differ:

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

`P` and `h` take one byte each, `ở` needs three. Read those five bytes with a different table and you get strange symbols.

A program does not touch the disk itself. It asks the operating system to **open** the file, read or write, then **close** it. Every open file takes a place in a limited list the operating system keeps. Forget to close often enough and you cannot open any more.

`readAllLines` and `writeString` close the file for you. When you open one yourself to read line by line, use **try-with-resources**: whatever is opened in the parentheses of `try` gets closed on leaving the block, even when there is an exception.

```java
try (BufferedReader reader = Files.newBufferedReader(file)) {
    String line = reader.readLine();
    while (line != null) {
        IO.println(line);
        line = reader.readLine();
    }
}
```

A `BufferedReader` is an object that reads a file piece by piece. `readLine()` returns the next line, or `null` at the end of the file, which is where the loop stops.

Try-with-resources accepts any object with the interface `AutoCloseable`, which means it has a `close()` method. Step through and see `close()` run **before** the `catch`:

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

## Common mistakes

**Overwriting the old data.** Without `APPEND`, `writeString` clears the old contents before it writes:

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

**Reading a file that is not there yet.**

```java fails
void main() throws IOException {
    IO.println(Files.readAllLines(Path.of("not-yet.csv")));
}
```

```output
java.nio.file.NoSuchFileException: not-yet.csv
```

Having no file on the very first run is normal, so ask first with `Files.exists(file)`. If you are sure the file exists, print `file.toAbsolutePath()` to see which folder Java is looking in. A short path starts from the folder where you run the program.

## Your turn

Do this one on your own computer, because it needs a real file.

1. Create `Diary.java` with `void main() throws IOException` and `Path file = Path.of("diary.txt")`.
2. Ask the user for a sentence with `IO.readln("How was today? ")`.
3. Add one line to the end of the file: `LocalDate.now()` (today's date), a comma, the sentence, and `\n` at the end. Call `Files.writeString(file, line, StandardOpenOption.CREATE, StandardOpenOption.APPEND)`, where `line` is that text. `CREATE` makes the file if it does not exist.
4. Read the file back, then print the number of lines and each line.

**How to know it is right:** run `java Diary.java` three times and enter three sentences, one of them with accents, such as `Phở ngon`. The third run must print 3 lines with the accents intact. Opening `diary.txt` in your code editor shows the same 3 lines. Delete the file and run again: it prints 1 line and no error.

## Check yourself

::::deep[Why does a file written on one computer show strange symbols on another?]
The two sides use different tables. The bytes in the file are untouched; only the conversion from bytes to letters is wrong. Read it with the table it was written with and the text comes back.
::::

::::deep[What does a plain `reader.close()` on the last line miss, compared with try-with-resources?]
If a line above it throws, the `close()` line never runs and the file stays open. Try-with-resources closes it in both cases.
::::

::::deep[Two programs read the tracker, each adds one expense and writes the whole file back. What happens?]
The one that writes last wipes out the other one's expense. A file does not take care of several writers by itself. That is one reason people use a database, which you will meet in the next stage.
::::

## When an interviewer asks

:::interview[What is try-with-resources for?]{level=junior}
**It makes sure that what you opened, such as a file or a connection, is closed when the `try` block ends, even after an exception.**

It takes any object with the `AutoCloseable` interface and calls `close()` for you. Several resources are closed in reverse order. Compared with closing in `finally`, it is shorter and harder to forget.
:::
