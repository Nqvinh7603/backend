---
title: "Java I/O: byte streams, buffering and serialization"
description: "InputStream/OutputStream vs Reader/Writer, Decorator-style wrapping, why buffering is fast, copying files properly, Serializable, serialVersionUID and deserialization risks."
date: 2026-11-17
area: java-core
level: mid
kind: concept
series: backend-fundamentals
tags: [byte-stream, buffering, decorator-pattern, serialization, deserialization-security]
---

> **Java basics** series: [1. JVM and JDK](/en/posts/java-co-ban) · [2. Hello World and the three kinds of errors](/en/posts/hello-world-va-ba-loai-loi-java) · [3. Variables and types](/en/posts/bien-va-kieu-du-lieu-java) · [4. Operators and branching](/en/posts/toan-tu-va-re-nhanh-java) · [5. Loops and methods](/en/posts/java-co-ban-phan-2) · [6. Arrays and strings](/en/posts/mang-va-chuoi-java) · [7. Console and text files](/en/posts/doc-ghi-file-java) · **8. Byte streams and serialization**

[The previous post](/en/posts/doc-ghi-file-java) only dealt with text; this one looks at the whole `java.io` class family underneath. Afterwards you'll know why "reading a file" has five or six spellings, which one to use in real code, and why Java's built-in serialization is a security risk. This is the last post of the Java basics series; a good next step is [OOP](/en/posts/lap-trinh-huong-doi-tuong).

:::summary
- Byte streams (`InputStream`/`OutputStream`) are for binary data; character streams (`Reader`/`Writer`) are for text, always with an explicit charset.
- `java.io` combines classes with the Decorator pattern: each layer adds one capability; closing the outermost one is enough.
- Unbuffered byte-by-byte reads cost one system call per byte: copying 20 MB takes ~37 seconds instead of a few ms.
- Real code: `Files.copy` for file to file, `in.transferTo(out)` for stream to stream.
- `available()` is not the file size; use `Files.size`.
- Declare `serialVersionUID` explicitly; `transient` keeps a field out of the data, and it reads back as its default value.
- #1 trap: deserializing untrusted data with `ObjectInputStream` can lead to remote code execution. Default to JSON or Protobuf.

**Picture it:** a byte stream is a pipe carrying bytes; each wrapper is a fitting screwed onto it (a tank, an adapter), and what comes out is still a pipe of the same kind.
:::

::::sheet
### Byte streams and character streams
Disks and networks only know bytes; characters exist only after decoding with a **charset**. Java has two class families for the two levels.

| | Byte stream | Character stream |
| --- | --- | --- |
| Root classes | `InputStream`, `OutputStream` | `Reader`, `Writer` |
| Used for | Images, zip, PDF | `.txt`, `.csv`, `.json` |
| Bridge | | `InputStreamReader` (byte → char) |

### Wrapping with Decorator
Each wrapper adds **one capability** while keeping the same type. Closing the outermost one is enough; it closes the inner ones.

```mermaid
flowchart TD
  F["FileInputStream: reads bytes"] --> R["InputStreamReader: decodes UTF-8"]
  R --> B["BufferedReader: blocks, readLine"]
  B --> P["Your code"]
```

### Why buffers matter
Each single-byte `read()` is a **system call** (a trip into the kernel). A buffer grabs 8 KB at a time. Copying a 20 MB file:

| Approach | Time |
| --- | --- |
| Byte by byte, no buffer | ~37 seconds |
| Buffered, still byte by byte | ~150 ms |
| `in.transferTo(out)` | ~10 ms |
| `Files.copy(src, dst)` | ~4 ms |

### Serialization in Java
**Serialization** turns an object into bytes; deserialization rebuilds it. `transient` leaves a field out, `serialVersionUID` is the version number.

```java
class User implements Serializable {
    private static final long
        serialVersionUID = 1L;
    private String name;
    private transient String password; // null
    private transient int loginCount = 5; // 0
}
```

### Picking a safe format
`readObject()` builds **any class** on the classpath; a gadget chain can run code remotely. Default to JSON or Protobuf.

- APIs, caches, messages: JSON (Jackson)
- Strict schema, high performance: Protobuf or Avro
- Spring Redis cache: a JSON serializer instead of the JDK one
- Stuck with Java serialization: allow-list via `ObjectInputFilter`

### Remember
- Always name the charset, e.g. `StandardCharsets.UTF_8`.
- A wrong charset throws nothing; it just garbles the text.
- `transient` fields read back as defaults; no initializer runs.
- Java bytes are signed: `0x89` prints as -119.
### Interview points
- Byte vs character streams? → Raw bytes for binary, versus characters for text.
- Why is `java.io` nested wrappers? → Decorator: each layer adds one capability.
- Why is Java serialization risky? → Gadget chains run code before the cast.
### Common mistakes
- Using `available()` as the file size; use `Files.size`.
- No explicit `serialVersionUID`: a small class change gives `InvalidClassException`.
- Deserializing request or cookie data with `ObjectInputStream`.
::::

## 1. Byte streams and character streams

**Key idea:** disks and networks only know bytes; characters exist only once bytes are decoded with a charset (an encoding table such as UTF-8). Java splits these two layers into two class families and combines them by wrapping one inside another.

| | Byte streams | Character streams |
| --- | --- | --- |
| Base classes | `InputStream` / `OutputStream` | `Reader` / `Writer` |
| Unit | `byte` (`read()` returns 0–255, or -1 at the end) | UTF-16 `char` (`read()` returns the char code, or -1 at the end) |
| Used for | Images, audio, video, zip, PDF, any binary data | Text: `.txt`, `.csv`, `.json`, `.html` |
| File classes | `FileInputStream`, `FileOutputStream` | `FileReader`, `FileWriter` |
| Buffered | `BufferedInputStream`, `BufferedOutputStream` | `BufferedReader` (`readLine`), `BufferedWriter` (`newLine`) |
| Bridge | | `InputStreamReader` (bytes → chars), `OutputStreamWriter` (chars → bytes) |

The wrapping is the **Decorator** pattern: each layer adds one capability (buffering, charset decoding, formatting) while keeping the same `InputStream`/`Reader` type. Closing the outermost wrapper is enough; it closes the inner ones.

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

`InputStreamReader` is where the charset gets applied. A wrong charset throws no exception; it just corrupts data: decode a UTF-8 file as ISO-8859-1 and `"Xin chào Việt Nam"` turns into `"Xin chÃ o Viá»t Nam"`.

::::deep[`FileReader`/`FileWriter` before and after Java 11]
Before Java 11, `FileReader`/`FileWriter` had no charset parameter and always used the platform default, so the same code behaved differently on Windows and Linux. Java 11 added constructors that take a `Charset`. On older code, wrap an `InputStreamReader`/`OutputStreamWriter` with `StandardCharsets.UTF_8` as in the example above.
::::

## 2. Buffering: why reading one byte at a time is slow

**Key idea:** every one-byte `FileInputStream.read()` is a system call (a call into the operating system, with a switch from user mode to kernel mode). A buffer fetches 8 KB at a time, so you pay one system call per block instead of one per byte.

- A 20 MB file read byte by byte: about 20 million system calls to read and another 20 million to write.
- `BufferedInputStream` reads an 8 KB block into RAM; later `read()` calls are served from that array, and only an empty buffer goes back to the OS.
- `BufferedOutputStream` fills 8 KB (or waits for `flush()`/`close()`) and then writes once.

It's like shopping: one trip with a full basket instead of a trip per egg.

Which layers a system call goes through (user mode, the kernel, the page cache, DMA), and why byte-by-byte reads stay slow even when the file is already in the page cache, are measured again in [I/O models: blocking, epoll and file descriptors](/en/posts/io-model-epoll-va-file-descriptor).

:::tradeoff[Copying a file: byte by byte, buffered, `transferTo` or `Files.copy`]{level=mid}
Copying a 20 MB file on JDK 21 (my machine, only the ranking matters):

| Approach | Time |
| --- | --- |
| `FileInputStream.read()` one byte at a time, no buffer | ~37 seconds |
| Wrapped in `BufferedInputStream`/`BufferedOutputStream`, still one byte at a time | ~150 ms |
| Reading into a `byte[8192]` yourself | ~15 ms |
| `in.transferTo(out)` (Java 9) | ~10 ms |
| `Files.copy(src, dst)` | ~4 ms |

- Unbuffered byte by byte is for demos only. Buffered but still calling `read()` per byte still pays one method call per byte.

- Stream to stream (say, an HTTP request body into a file): `in.transferTo(out)`.
- File to file: `Files.copy`. The JDK and the OS can copy inside the kernel, so the data never passes through the Java heap.
:::

:::pitfall[`InputStream.available()` is not the file size]{level=junior}
`available()` returns an **estimate** of how many bytes can be read right now **without blocking** (without waiting), not the total size.

- On a local file it often equals the remaining bytes, so wrong code still "works" on a dev machine.
- It's an `int`: files over 2 GB are capped at `Integer.MAX_VALUE`. After a partial read it only reports what's left.
- Sockets, `System.in`, compressed streams, HTTP bodies: usually 0, or only what has reached the buffer.

File size: `Files.size(path)`. Whole stream: `in.readAllBytes()` (Java 9) or `transferTo`; never `new byte[in.available()]`.
:::

## 3. Serialization

**Key idea:** serialization turns an object into bytes (to write to a file, send over the network, put in a cache); deserialization rebuilds the object from them. Java's built-in mechanism (`ObjectOutputStream`/`ObjectInputStream`) is brittle and dangerous, so default to JSON or Protobuf.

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

- **`Serializable`** is a marker interface (an interface with no methods that only tags a class). Every non-`transient` field must be serializable too, or you get `NotSerializableException` at runtime.
- **`transient`** keeps a field out of the data (passwords, caches, connections). On the way back it holds its default value (`null`/`0`/`false`); neither the initializer nor the constructor **runs**.
- **`serialVersionUID`** is the class's version number. If the number in the data differs from the current class's, you get `InvalidClassException`. Always declare it explicitly.
- These days you rarely call `ObjectOutputStream` yourself; you meet it indirectly through Spring Session or caches using `JdkSerializationRedisSerializer`, RMI, legacy systems.

::::deep[More on `serialVersionUID` and exceptions]
- If you don't declare it, the JVM computes one from the class structure, so adding a method or a field may make old data unreadable.
- Any value works (`1L` is common), and different classes sharing the same number is fine; change it only when you deliberately want to break compatibility.
- IDEs warn about a missing `serialVersionUID` on custom exceptions because `Throwable` implements `Serializable`, so every exception is serializable.
::::

:::pitfall[Deserializing untrusted data can lead to remote code execution]{level=senior}
`ObjectInputStream.readObject()` instantiates **any serializable class on the classpath** named in the data and runs hooks such as their `readObject` methods. Attackers chain classes that already exist in libraries (Commons Collections, Spring...) into a *gadget chain* (a sequence of abused classes) that runs arbitrary commands. The `(User)` cast happens only **after** the object graph is built, so it stops nothing. This was behind several critical vulnerabilities (WebLogic, Jenkins, JBoss around 2015–2016).

- Never deserialize data from an untrusted source (requests, cookies, an open message queue) with Java serialization.
- If you must: an allow-list with `ObjectInputFilter` (JEP 290, Java 9), e.g. `ObjectInputFilter.Config.createFilter("com.myapp.dto.*;java.base/*;!*")`, or a JVM-wide filter via `-Djdk.serialFilter=...`.
:::

:::tradeoff[Java serialization vs JSON/Protobuf]{level=senior}
| | Java serialization | JSON (Jackson) | Protobuf/Avro |
| --- | --- | --- | --- |
| Human-readable | No | Yes | No |
| Readable from other languages | Java only | Every language | Every language (with the schema) |
| Class evolution | Brittle (`serialVersionUID`, renaming a package breaks it) | Flexible: ignores unknown fields, has defaults | Clear rules based on field numbers |
| Security | High risk (gadget chains) | Safe with polymorphic default typing turned off | Safe |
| Size, speed | Large, slow | Medium | Small, fast |

- Default: JSON for APIs, caches, messages.
- Protobuf/Avro when you need a strict schema, high throughput, many services (gRPC, Kafka).
- Redis cache in Spring: configure `GenericJackson2JsonRedisSerializer` (or an equivalent JSON serializer) instead of the default JDK serializer.
- Java serialization only when forced to stay compatible with a legacy system, and always with an `ObjectInputFilter`.
:::

::::deep[Records on deserialization: safer than ordinary classes]
:::til[Records are deserialized through their canonical constructor]{level=senior}
An ordinary class is deserialized **without running its constructor**, so every check in the constructor is skipped: tweak a few bytes and you get `amount = -5` even though the constructor forbids negatives.

Records (Java 16) are different: the JVM reads the component values and then **calls the canonical constructor**. A compact constructor like `record Money(long amount, String currency) { Money { if (amount < 0) throw ... } }` still runs, and tampered data throws `InvalidObjectException`. If you're stuck with Java serialization, records are safer than ordinary classes.
:::
::::

## Exercises

Each prompt is a short paraphrase. All solutions were run on JDK 21.

**1. Copy an mp3 file with `BufferedInputStream`/`BufferedOutputStream` and time it.** Open the source with a `FileInputStream` wrapped in a `BufferedInputStream`, the destination with a `FileOutputStream` wrapped in a `BufferedOutputStream`, read and write one byte at a time, time it and print `Copy completed in XXX ms`.

::::deep[Solution to Exercise 1: three copy methods, two rounds, an identity check]
I added the two approaches you'd actually use, for comparison, and check that each copy is identical to the original.

```java
import java.io.*;
import java.nio.file.*;

public class CopyTimer {
    // What the task asks for: wrap in buffers, then copy byte by byte
    static void copyByteByByte(Path src, Path dst) throws IOException {
        try (InputStream in = new BufferedInputStream(new FileInputStream(src.toFile()));
             OutputStream out = new BufferedOutputStream(new FileOutputStream(dst.toFile()))) {
            int b;
            while ((b = in.read()) != -1) {
                out.write(b);
            }
        }   // BufferedOutputStream.close() flushes whatever is left in the buffer
    }

    // What to use when you have to copy between two streams
    static void copyWithTransferTo(Path src, Path dst) throws IOException {
        try (InputStream in = Files.newInputStream(src);
             OutputStream out = Files.newOutputStream(dst)) {
            in.transferTo(out);
        }
    }

    static void time(String label, Path src, Path dst, IOAction action) throws IOException {
        long start = System.nanoTime();             // nanoTime measures elapsed time; currentTimeMillis is wall-clock time and can jump
        action.run(src, dst);
        long ms = (System.nanoTime() - start) / 1_000_000;
        boolean same = Files.mismatch(src, dst) == -1;   // Java 12: -1 means the files are identical
        System.out.printf("%-22s %6d ms, identical: %b%n", label, ms, same);
    }

    interface IOAction { void run(Path src, Path dst) throws IOException; }

    public static void main(String[] args) throws IOException {
        Path src = Path.of("input.mp3");
        System.out.println("Size: " + Files.size(src) + " bytes");
        for (int round = 1; round <= 2; round++) {  // two rounds: the first one also pays for JIT warm-up and the page cache
            System.out.println("Round " + round);
            time("buffered, byte by byte", src, Path.of("copy1.mp3"), CopyTimer::copyByteByByte);
            time("transferTo", src, Path.of("copy2.mp3"), CopyTimer::copyWithTransferTo);
            time("Files.copy", src, Path.of("copy3.mp3"),
                 (s, d) -> Files.copy(s, d, StandardCopyOption.REPLACE_EXISTING));
        }
    }
}
```

20 MB file, JDK 21, my machine: round 1 took 230 ms / 7 ms / 4 ms, round 2 took 140 ms / 3 ms / 3 ms; all three copies were identical to the original.

- The first round is slower because the JIT hasn't compiled the loop yet and the file isn't in the page cache. A single measurement can't be trusted; for serious measurements use JMH.
- The task uses `System.currentTimeMillis()`. For elapsed time, prefer `System.nanoTime()`: `currentTimeMillis` is wall-clock time and can jump when NTP adjusts the clock.
- The code in the original material doesn't close its streams on failure (and has a stray `)`), so it leaks file descriptors if the copy fails halfway. try-with-resources fixes that.
- A senior would just write `Files.copy(src, dst)` for file to file and `in.transferTo(out)` for stream to stream, and would check free disk space or write to a temp file and rename it if someone may be reading the target.
::::

**2. Read and write a small binary file with `Files`.**

```java
byte[] data = Files.readAllBytes(Path.of("logo.png"));      // the whole file in memory: small files only
System.out.println(data.length + " bytes, first byte = " + data[0]);   // signed byte: 0x89 prints as -119
Files.write(Path.of("sample.bin"), new byte[]{10, 20, 30, 40, 50});
```

Java's `byte` is signed (-128 to 127), so the `0x89` that starts every PNG file prints as `-119`. For a 0–255 value, use `Byte.toUnsignedInt(data[0])` or `data[0] & 0xFF`.

## Remember

- Can you explain when to use a byte stream versus a `Reader`/`Writer`, and where the charset gets applied?
- Can you draw the Decorator chain `FileInputStream` → `InputStreamReader` → `BufferedReader`?
- Can you explain why byte-by-byte reads are slow, and choose between `Files.copy` and `transferTo`?
- Can you say what `serialVersionUID` and `transient` do, and what a `transient` field holds after reading back?
- Can you explain a gadget chain, and what replaces Java serialization or how `ObjectInputFilter` limits it?

## Interview questions

### Junior

:::interview[What's the difference between byte streams and character streams, and when do you use each?]{level=junior}
**Byte streams read and write raw bytes for binary data; character streams work with decoded characters and are meant for text.**

Byte streams (`InputStream`/`OutputStream`) suit images, audio, zip files. Character streams (`Reader`/`Writer`) decode through a charset. `InputStreamReader`/`OutputStreamWriter` bridge the two, and you should always pass an explicit charset (`StandardCharsets.UTF_8`).
:::

:::interview[What is a marker interface? Does `Serializable` have any methods?]{level=junior}
**A marker interface has no methods; it just tags a class with a capability. `Serializable` has none.**

The JVM or a library checks the tag at runtime: `ObjectOutputStream` checks `instanceof Serializable` and throws `NotSerializableException` if it's missing. `Cloneable` works the same way. Today annotations usually serve this purpose, because they can carry extra information.
:::

### Mid

:::interview[Why is copying a file with byte-by-byte `read()` slow? How does `BufferedInputStream` help? Can `available()` tell you the file size?]{level=mid}
**Each `read()` is a system call; a buffer fetches 8 KB at a time to cut the number of calls. `available()` does not give you the file size.**

A 20 MB file costs tens of millions of switches into the kernel. `BufferedInputStream` reads 8 KB blocks into RAM and serves later `read()` calls from there. In real code, use `in.transferTo(out)` or `Files.copy`. `available()` is only an estimate of the bytes readable without blocking; it's an `int` capped at 2 GB and is usually 0 for sockets. Get the file size with `Files.size`.
:::

:::interview[What are `serialVersionUID` and `transient` for?]{level=mid}
**`serialVersionUID` is a class's version number, checked for compatibility on read; `transient` keeps a field out of the serialized data.**

If the number in the data differs from the current class's, you get `InvalidClassException`. If you don't declare it, the JVM derives one from the class structure, so a small change breaks compatibility; declare it explicitly. A `transient` field (password, cache, connection) reads back with its default value, and its initializer doesn't run.
:::

:::interview[Why are `java.io` classes wrapped in so many layers?]{level=mid}
**It's the Decorator pattern: each layer adds exactly one capability while keeping the same type (`InputStream` or `Reader`).**

`FileInputStream` reads bytes from a file, `BufferedInputStream` adds a buffer, `InputStreamReader` adds charset decoding, `BufferedReader` adds `readLine`. That lets you combine them freely (buffering for a socket, `GZIPInputStream` for a compressed HTTP body) without a dedicated class for every combination. Closing the outermost layer is enough; it closes the chain inward.
:::

### Senior

:::interview[Why is Java serialization considered a security risk, and what do you use instead?]{level=senior}
**Because `readObject()` instantiates any class on the classpath named in the data and runs its hooks before your cast, so a gadget chain can achieve remote code execution. Use JSON or Protobuf/Avro instead.**

On top of that, the format is Java-only, brittle when classes change, and bulky. With Jackson, keep polymorphic default typing off. If you're stuck with it, set an allow-list with `ObjectInputFilter` (JEP 290), and prefer records, which go through the canonical constructor on deserialization.
:::

:::interview[How do you correctly measure how long a file copy (or any piece of code) takes?]{level=senior}
**Use `System.nanoTime()`, run many iterations with a warm-up, and use JMH for micro-benchmarks.**

`currentTimeMillis()` can jump when the clock is adjusted; `nanoTime` is a monotonic clock. Discard the first runs so the JIT can compile the code; for I/O, also mind the OS page cache (a second read never touches the disk). Measure on hardware and a filesystem like production's. JMH handles warm-up, forks the JVM and stops the JIT from eliminating "unused" code. Report a distribution (p50, p99), not just one average.
:::

## Useful phrases for interviews

- "**Buffering cuts the number of system calls** from one per byte to one per block."
- "I wouldn't **deserialize untrusted data** with Java serialization; I'd use JSON with a fixed schema instead."
- "`java.io` follows the **Decorator pattern**: each wrapper adds one capability, like buffering or decoding."
- "`Serializable` is just a **marker interface**; the stream checks for it at runtime."
- "I mark secrets as **`transient`** so they never end up in the serialized form."
- "For timing I use **`System.nanoTime`** and a proper **warm-up**, or JMH for anything serious."
- "Bumping `serialVersionUID` is a deliberate way to **break backward compatibility**."
- "For a plain file copy I just call **`Files.copy`** and let the OS do the heavy lifting."

---

Notes based on the Fundamentals of Backend course (Ronin Engineer) and the Hỏi Dân IT Java Core material, plus my own research, rewritten in my own words.
