---
title: Reading and writing files
goal: Save data to a file so it is still there after you close the program.
minutes: 16
---

Last night you sat down, entered 20 expenses and shut the computer down. This morning you open the program again and the list of expenses is empty.

Variables and objects live in RAM, the memory a computer works in. When a program stops, the operating system (Windows, macOS…) takes that RAM back for something else. For the data to be there tomorrow, it has to be written to a file on the disk.

## Write and read a file with Files.writeString and Files.readAllLines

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

A `Path` is the location of a file. This one is temporary; in the real expense tracker you would write `Path.of("expenses.csv")`. `writeString` writes a string to it, with `\n` as the line break. `readAllLines` reads the whole file back, one list element per line.

One expense per line, with commas between the parts: this kind of file is called CSV. After reading, `split(",")` cuts a line into its parts.

The `throws IOException` has to be there because reading and writing files can fail even when the code is correct: the disk may be full, or somebody may have deleted the file. Java makes `IOException` a checked exception, which means the code does not compile unless you handle it or declare it with `throws`.

The second write has an extra `StandardOpenOption.APPEND`, which means add to the end. Here is what happens if you forget it:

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

The pho line is gone. Without `APPEND`, `writeString` clears the old contents before it writes, and it gives no warning.

## Handle NoSuchFileException when the file does not exist

A real program reads its data file as soon as it opens. On the very first run that file does not exist yet:

```java fails
void main() throws IOException {
    IO.println(Files.readAllLines(Path.of("not-yet.csv")));
}
```

```output
java.nio.file.NoSuchFileException: not-yet.csv
```

Check first with `Files.exists(file)`, and use an empty list if the file is missing. If you are sure the file is there and still get this error, print `file.toAbsolutePath()` to see where Java is looking. A path with only a file name, like `not-yet.csv`, is a relative path: it starts from the folder where you run the program.

## Store Vietnamese text with the UTF-8 encoding

A disk can hold only bytes, which are numbers from 0 to 255. To store letters there has to be an agreed table saying which letter becomes which bytes, called an encoding. The most common encoding today is UTF-8, and the `Files` methods in this lesson use it by default.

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

`P` and `h` take one byte each, `ở` takes three. If a file is written in UTF-8 and another program reads it with a different encoding, the Vietnamese letters show up as strange symbols. The bytes in the file are still correct; only the encoding used to read them is wrong.

## Close files with try-with-resources

For a file with a few hundred lines, `readAllLines` is enough. Reading a file of several gigabytes in one go takes a lot of RAM, so people open the file and read it line by line:

```java
try (BufferedReader reader = Files.newBufferedReader(file)) {
    String line = reader.readLine();
    while (line != null) {
        IO.println(line);
        line = reader.readLine();
    }
}
```

`readLine()` returns the next line. At the end of the file it returns `null` and the loop stops.

The operating system limits how many files a program can have open at the same time. If you keep opening files and forget to close them, at some point the program cannot open any more. `readAllLines` and `writeString` close the file for you. When you open one yourself, put it in the parentheses of `try` as above, and it is closed on leaving the block, even after an exception. This is called try-with-resources.

It works for any object with the interface `AutoCloseable`, meaning it has a `close()` method. The code below tries it with a small `Notebook` class that opens no real file. Step through it and notice that `close()` runs before the `catch` block:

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
