---
title: Maven
goal: Use a library somebody else wrote, and know how it got onto your machine.
minutes: 25
---

An expense has the note `Pho bo, large`. You cut the line with `split(",")` and the note is split into two parts. In the stage 2 project you got around it by putting the note last, but when somebody else sends you a file, the order of its columns is up to them.

CSV is a text file with one record per line and commas between the columns. Reading it correctly means handling many cases, and people have already written that code and shared it for free. Such ready-made code is called a library. It comes as a `.jar` file, a zip archive full of `.class` files.

## Declare a library in pom.xml

Maven is a program that downloads libraries and builds Java projects. You write which library you need in a file called `pom.xml`; Maven downloads it and compiles it together with your code.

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

The note with the comma is still whole. `setHeader()` and `setSkipHeaderRecord(true)` say that the first line holds column names, which is why `row.get("note")` can look a value up by name. `total += x` is short for `total = total + x`.

In `pom.xml`, the lines `groupId`, `artifactId` and `version` say who wrote a library, what it is called and which version you want. Together they are its coordinates. The three near the top are the coordinates of your own project. `maven.compiler.release` is the Java version to compile for.

## Find the .jar file in .m2 and Maven Central

There is no `.jar` anywhere in your project folder. So where does Java get `CSVFormat` from?

```mermaid
flowchart LR
    A["pom.xml"] --> B["Maven"]
    B -->|"looks here first"| C["Store on your disk: .m2"]
    C -->|"not there yet"| D["Maven Central"]
    D -->|"downloads .jar"| C
    C -->|"classpath"| E["javac and java"]
```

Maven keeps downloaded libraries in a store on your machine, the folder `.m2/repository` inside your user folder, and looks there first. If the file is missing, Maven downloads it from Maven Central, the public online store of Java libraries, and keeps it in `.m2` so the next build does not have to.

Then it hands the list of `.jar` files to `javac` and `java`. The list of places where Java may look for classes is the classpath. An `import` line downloads nothing; it only lets you call a class by its short name.

Open the **Maven** panel on the right and look under **Dependencies**. You declared one library and there are three:

```text
com.example:expense-reader:jar:1.0
\- org.apache.commons:commons-csv:jar:1.14.1:compile
   +- commons-io:commons-io:jar:2.20.0:compile
   \- commons-codec:commons-codec:jar:1.19.0:compile
```

`commons-csv` has a `pom.xml` of its own, which says it needs the other two, so Maven fetched them as well. A library pulled in like this is a transitive dependency.

## Fix "package does not exist" when a library is missing

If you delete the `<dependency>` block, or add it to `pom.xml` and forget to sync, the same code no longer compiles:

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

This error means Java cannot find that package on the classpath. Put the `<dependency>` block back and sync. Do not download the `.jar` and copy it in by hand, because the next person who downloads your code will be missing it again.

One wrong letter in the coordinates and Maven reports `Could not find artifact`, with the coordinates it looked for. Compare them letter by letter with the library's page on [central.sonatype.com](https://central.sonatype.com).

## Run the build steps: compile, test, package

The steps that turn code into a `.jar` file are together called the build. Maven does them in a fixed order, and asking for one step runs every step before it too.

| Step | Work |
| --- | --- |
| `compile` | Compiles `src/main/java` into `target/classes` |
| `test` | Compiles and runs the tests in `src/test/java` |
| `package` | Packs a `.jar` file into `target` |

Every Maven project keeps its code in `src/main/java`, so in a project you have never seen you know where to look. The `target` folder can always be created again, so put `target/` in `.gitignore` and do not commit it.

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

It also downloads indirect libraries, the ones your libraries need. When two libraries need different versions of the same thing, Maven keeps only one, and `mvn dependency:tree` shows you which.
:::
