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

[The previous post](/en/posts/doc-ghi-file-java) only dealt with text. This one looks at the whole `java.io` class family underneath, to explain why "reading a file" has five or six different spellings, which one to use in real code, and why Java's built-in serialization is considered a security risk.

It covers byte streams vs character streams, Decorator-style wrapping, why buffering is faster, copying files properly, `InputStream.available()`, `Serializable`, `transient`, `serialVersionUID` and the risks of deserialization. Read [console I/O and text files](/en/posts/doc-ghi-file-java) first. This is the last post of the Java basics series; a good next step is [OOP](/en/posts/lap-trinh-huong-doi-tuong).

## 1. Byte streams and character streams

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

## 2. Buffering: why reading one byte at a time is slow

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

:::pitfall[`InputStream.available()` is not the file size]{level=junior}
`available()` returns an **estimate** of how many bytes can be read right now **without blocking**, not the total size of the data.

- For a `FileInputStream` on a local file it often happens to equal the remaining bytes, so the wrong code still "works" on a dev machine.
- It returns an `int`, so for files over 2 GB it is capped at `Integer.MAX_VALUE`. After a partial read it only reports what's left.
- For sockets, `System.in`, compressed streams and HTTP bodies it is usually 0, or only what has arrived in the buffer so far.

To get a file's size, use `Files.size(path)`. To read a whole stream, use `in.readAllBytes()` (Java 9) or `transferTo`; never allocate `new byte[in.available()]`.
:::

## 3. Serialization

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

**1. Copy an mp3 file with `BufferedInputStream`/`BufferedOutputStream` and time it.** Open the source with a `FileInputStream` wrapped in a `BufferedInputStream`, the destination with a `FileOutputStream` wrapped in a `BufferedOutputStream`, read and write one byte at a time, measure the time from start to finish and print `Copy completed in XXX ms`. I added the two approaches you'd actually use, for comparison, and check that each copy is identical to the original.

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

With a 20 MB file on JDK 21 on my machine: round 1 took 230 ms / 7 ms / 4 ms, round 2 took 140 ms / 3 ms / 3 ms, and all three copies were identical to the original.

- The first round is slower because the JIT hasn't compiled the loop yet and the file isn't in the OS page cache. A single measurement can't be trusted; for serious measurements use JMH.
- The task uses `System.currentTimeMillis()`. For elapsed time, prefer `System.nanoTime()`: `currentTimeMillis` is wall-clock time and can jump when NTP adjusts the clock.
- The code in the original material doesn't close its streams on failure (and has a stray `)`), so it leaks file descriptors if the copy fails halfway. try-with-resources fixes that.
- A senior would just write `Files.copy(src, dst)` for file to file and `in.transferTo(out)` for stream to stream, and would check free disk space or write to a temp file and rename it if someone may be reading the target.

**2. Read and write a small binary file with `Files`.**

```java
byte[] data = Files.readAllBytes(Path.of("logo.png"));      // the whole file in memory: small files only
System.out.println(data.length + " bytes, first byte = " + data[0]);   // signed byte: 0x89 prints as -119
Files.write(Path.of("sample.bin"), new byte[]{10, 20, 30, 40, 50});
```

Java's `byte` is signed (-128 to 127), so the `0x89` that starts every PNG file prints as `-119`. For a 0–255 value, use `Byte.toUnsignedInt(data[0])` or `data[0] & 0xFF`.

## Interview questions

### Junior

:::interview[What's the difference between byte streams and character streams, and when do you use each?]{level=junior}
Byte streams (`InputStream`/`OutputStream`) read and write raw bytes and suit any binary data: images, audio, zip files. Character streams (`Reader`/`Writer`) work with characters decoded through a charset and are meant for text. `InputStreamReader`/`OutputStreamWriter` bridge the two, and you should always pass an explicit charset (`StandardCharsets.UTF_8`).
:::

:::interview[What is a marker interface? Does `Serializable` have any methods?]{level=junior}
A marker interface has no methods; it just "tags" a class with a capability that the JVM or a library checks at runtime. `Serializable` is the classic example: `ObjectOutputStream` checks `instanceof Serializable` and throws `NotSerializableException` if it's missing. `Cloneable` works the same way. Today annotations usually serve this purpose, because they can carry extra information.
:::

### Mid

:::interview[Why is copying a file with byte-by-byte `read()` slow? How does `BufferedInputStream` help? Can `available()` tell you the file size?]{level=mid}
Each `read()` on a `FileInputStream` is a system call, so a 20 MB file costs tens of millions of switches into the kernel. `BufferedInputStream` reads 8 KB blocks into RAM and serves later `read()` calls from there. In real code, use `in.transferTo(out)` or `Files.copy`. `available()` is only an estimate of the bytes readable without blocking; it's an `int` capped at 2 GB and is usually 0 for sockets. Get the file size with `Files.size`.
:::

:::interview[What are `serialVersionUID` and `transient` for?]{level=mid}
`serialVersionUID` is the version number of a `Serializable` class. On deserialization, if the number in the data differs from the current class's, you get `InvalidClassException`. If you don't declare it, the JVM derives one from the class structure, so a small change breaks compatibility; declare it explicitly. `transient` excludes a field from serialization (passwords, caches, connections); on the way back it holds its default value and its initializer doesn't run.
:::

:::interview[Why are `java.io` classes wrapped in so many layers?]{level=mid}
It's the Decorator pattern: each layer adds exactly one capability while keeping the same type (`InputStream` or `Reader`). `FileInputStream` reads bytes from a file, `BufferedInputStream` adds a buffer, `InputStreamReader` adds charset decoding, `BufferedReader` adds `readLine`. That lets you combine them freely (buffering for a socket, `GZIPInputStream` for a compressed HTTP body) without a dedicated class for every combination. Closing the outermost layer is enough; it closes the chain inward.
:::

### Senior

:::interview[Why is Java serialization considered a security risk, and what do you use instead?]{level=senior}
`readObject()` instantiates any serializable class on the classpath named in the data and runs its hooks before your cast happens, so attackers can chain existing classes into a gadget chain for remote code execution. On top of that, the format is Java-only, brittle when classes change, and bulky. Use JSON (Jackson, with polymorphic default typing off) or Protobuf/Avro. If you're stuck with it, set an allow-list with `ObjectInputFilter` (JEP 290), and prefer records, which go through the canonical constructor on deserialization.
:::

:::interview[How do you correctly measure how long a file copy (or any piece of code) takes?]{level=senior}
Use `System.nanoTime()` (a monotonic clock), not `currentTimeMillis()` (which can jump when the clock is adjusted). Run many iterations and discard the first ones so the JIT can compile the code; for I/O, also mind the OS page cache (a second read never touches the disk). Measure on hardware and a filesystem like production's. For micro-benchmarks use JMH, which handles warm-up, forks the JVM and stops the JIT from eliminating "unused" code. Report a distribution (p50, p99), not just one average.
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
