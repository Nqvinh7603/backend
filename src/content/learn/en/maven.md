---
title: Maven
goal: Use a library somebody else wrote, and know how it got onto your machine.
minutes: 25
---

An expense has the note `Pho bo, large`. You cut the line with `split(",")` and the note breaks in two. In the project lesson you avoided this by putting the note last. You cannot do that with other people's files, and reading CSV correctly has more cases than you would think. Somebody has already written that part.

## In plain words

A **library** is code written by others for you to call, packed into a `.jar` file. That file is a zip archive full of `.class` files.

**Maven** is a program that takes care of libraries and of the build, the steps that turn code into something that runs. You write what you need in a file called `pom.xml`. Maven downloads it, downloads the libraries that library needs, and compiles.

`pom.xml` is like the ingredient list of a dish. Send the list to anyone and they can buy everything themselves; you do not have to send the shopping bag.

## Try it

1. In IntelliJ choose **New**, **Project**, **Java**. Name it `expense-reader`, set **Build system** to **Maven**, pick JDK 25 and clear **Add sample code**.
2. Open `pom.xml` and replace everything with this:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
    xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
    <modelVersion>4.0.0</modelVersion>

    <groupId>com.example</groupId>
    <artifactId>expense-reader</artifactId>
    <version>1.0</version>

    <properties>
        <maven.compiler.release>25</maven.compiler.release>
        <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
    </properties>

    <dependencies>
        <dependency>
            <groupId>org.apache.commons</groupId>
            <artifactId>commons-csv</artifactId>
            <version>1.14.1</version>
        </dependency>
    </dependencies>
</project>
```

3. Press the **Sync Maven Changes** button that has appeared in the corner of the editor. This is when Maven downloads the library.
4. Create a file `expenses.csv` in the root folder, next to `pom.xml`:

```text
spentOn,note,amount
2026-12-20,"Pho bo, large",60000
2026-12-21,Parking,5000
```

5. Right-click `src/main/java`, choose **New**, **Java Class**, and type `com.example.expenses.ExpenseReader`. IntelliJ creates the package `com.example.expenses` as well. Put this in the file:

```java
package com.example.expenses;

import java.io.IOException;
import java.io.Reader;
import java.nio.file.Files;
import java.nio.file.Path;

import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVRecord;

public class ExpenseReader {

    public static void main(String[] args) throws IOException {
        CSVFormat format = CSVFormat.DEFAULT.builder().setHeader().setSkipHeaderRecord(true).get();
        long total = 0;
        try (Reader reader = Files.newBufferedReader(Path.of("expenses.csv"))) {
            for (CSVRecord row : format.parse(reader)) {
                IO.println(row.get("note") + ": " + row.get("amount"));
                total += Long.parseLong(row.get("amount"));
            }
        }
        IO.println("Total: " + total);
    }
}
```

Run it with the green triangle:

```text
Pho bo, large: 60000
Parking: 5000
Total: 65000
```

The note with the comma is still whole.

- `groupId`, `artifactId` and `version` together are the **coordinates**: who wrote it, what it is called, which version. The three lines near the top are the coordinates of your own project.
- `maven.compiler.release` is the Java version to compile for.
- `setHeader()` and `setSkipHeaderRecord(true)` say that the first line holds column names, not data. That is why `row.get("note")` can look a value up by name.
- `total += x` is short for `total = total + x`.

## Inside the machine

```mermaid
flowchart LR
    A["pom.xml"] --> B["Maven"]
    B -->|"looks here first"| C["Store on your disk: .m2"]
    C -->|"not there yet"| D["Maven Central"]
    D -->|"downloads .jar"| C
    C -->|"classpath"| E["javac and java"]
```

1. Maven reads `pom.xml` and looks for the `.jar` files in the store on your machine, the folder `.m2/repository` inside your user folder.
2. If a file is missing, Maven downloads it from **Maven Central**, the public store of the Java world, and keeps it there. The next project that needs the same version does not download it again.
3. Maven hands the list of `.jar` files to `javac` and `java`. That list is the **classpath**: the places where Java may look for classes. `import` downloads nothing; it only lets you call a class by its short name.

Open the **Maven** panel on the right and look under **Dependencies**. You declared one library and got three:

```text
com.example:expense-reader:jar:1.0
\- org.apache.commons:commons-csv:jar:1.14.1:compile
   +- commons-io:commons-io:jar:2.20.0:compile
   \- commons-codec:commons-codec:jar:1.19.0:compile
```

`commons-csv` has a `pom.xml` of its own, which declares that it needs the other two. Maven follows the trail to the end. A library that is pulled in this way is a **transitive dependency**.

Maven also runs its work in a fixed order. Ask for one step and every step before it runs too:

| Step | Work |
| --- | --- |
| `compile` | Compiles `src/main/java` into `target/classes` |
| `test` | Compiles and runs the tests in `src/test/java` |
| `package` | Packs a `.jar` file into `target` |

Everybody keeps their code in `src/main/java`, so Maven does not have to ask. Open a Maven project you have never seen and you know where to look for the code.

## Common mistakes

**Having the `import` but not the entry in `pom.xml`**, or editing `pom.xml` and forgetting to sync:

```java fails
import org.apache.commons.csv.CSVFormat;

public class Main {
    public static void main(String[] args) {
        IO.println(CSVFormat.DEFAULT);
    }
}
```

```output
error: package org.apache.commons.csv does not exist
```

The class is not on the classpath. Add the `<dependency>` block and sync. Do not download the `.jar` and copy it into the project by hand.

**Mistyping the coordinates.** Maven reports `Could not find artifact` with the coordinates it looked for. Compare them letter by letter with the library's page on [central.sonatype.com](https://central.sonatype.com).

**Committing the `target` folder.** It can always be created again. Keep `target/` in `.gitignore`.

## Your turn

1. Run the program above. It is right when the last line is `Total: 65000`.
2. Delete the `<dependency>` block, sync, run again and read the error. Put the block back and sync.
3. In the **Maven** panel open **Lifecycle** and double-click `package`. It is right when there is a file `target/expense-reader-1.0.jar`.
4. Double-click `clean`: the whole `target` folder disappears. Run the program again and it comes back.

## Check yourself

::::deep[Why can you send somebody the project without the library's `.jar` files?]
`pom.xml` states the exact names and versions. Maven on their machine downloads those same files.
::::

::::deep[Why write a `version` and not just "the latest"?]
A newer version may change how a method is called. With the version written down, the build gives the same thing today or next year, on your machine or another.
::::

::::deep[What do you lose if you delete the `.m2/repository` folder?]
Only the downloaded copies. The next build downloads them again, so it is slower and needs a network. None of your code is in there.
::::

## When an interviewer asks

:::interview[What does Maven do for a Java project?]{level=junior}
**Maven downloads the exact library versions declared in `pom.xml`, and runs the build steps in a fixed order.**

It also brings in indirect libraries. When two libraries need different versions of the same thing, Maven keeps only one, and `mvn dependency:tree` shows you which.
:::
