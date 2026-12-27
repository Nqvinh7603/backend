---
title: Installing Java and IntelliJ IDEA
goal: Write and run Java programs on your own computer, without the browser.
minutes: 30
skip: When an interviewer asks
---

So far you have written code on this site. To make a program of your own, you need Java running on your computer.

## In plain words

You need two things:

- **JDK** (Java Development Kit): the compiler and the JVM together. You will install **Temurin 25**, which is free and gets updates for years (LTS).
- **IntelliJ IDEA**: the program you write code in (an IDE). It points out mistakes as you type and has a debugger built in. After the 30-day trial of Ultimate, the free part is still enough.

## Try it

**Step 1: install the JDK.**

- **Windows**: open Terminal or PowerShell and run the command below. If `winget` is missing, download the `.msi` file from [adoptium.net](https://adoptium.net/temurin/releases/?version=25), open it and keep the default options.

```bash
winget install EclipseAdoptium.Temurin.25.JDK
```

- **macOS**: download the `.pkg` file from [adoptium.net](https://adoptium.net/temurin/releases/?version=25) and open it. Choose `aarch64` for an Apple chip (M1 or later) and `x64` for an Intel chip.
- **Ubuntu, Debian**: run these lines one by one.

```bash
sudo apt install -y wget apt-transport-https gpg
wget -qO - https://packages.adoptium.net/artifactory/api/gpg/key/public | gpg --dearmor | sudo tee /etc/apt/trusted.gpg.d/adoptium.gpg > /dev/null
echo "deb https://packages.adoptium.net/artifactory/deb $(awk -F= '/^VERSION_CODENAME/{print$2}' /etc/os-release) main" | sudo tee /etc/apt/sources.list.d/adoptium.list
sudo apt update
sudo apt install temurin-25-jdk
```

**Step 2: check it.** Open a **new** command-line window (where you type commands: Terminal, or PowerShell on Windows) and type:

```bash
java -version
```

If the first line contains `openjdk version "25`, you are ready. The digits after that may differ.

**Step 3: install IntelliJ IDEA** from [jetbrains.com/idea/download](https://www.jetbrains.com/idea/download/).

- Windows: run the `.exe` file.
- macOS: open the `.dmg` file for your chip and drag the icon into Applications.
- Ubuntu: run `sudo snap install intellij-idea --classic`.

**Step 4: create a project**, a folder that holds one program and its settings.

1. On the first screen, choose **New**, **Project**, then **Java**.
2. Name it `hoc-java` ("learn Java"). Under **Build system**, choose **IntelliJ**.
3. Under **JDK**, choose the version 25 you just installed. If it is not listed, use **Add JDK from Disk**.
4. Clear **Add sample code** and click **Create**.
5. Right-click the `src` folder in the left panel, choose **New**, **Java Compact File**, and name it `Main`.

Put this in the file:

```java run
void main() {
    IO.println("Running on my own computer");
}
```

```output
Running on my own computer
```

Click the green triangle next to `void main()` and choose **Run**. The output appears in the panel at the bottom.

**Step 5: run it from the command line.** Open the **Terminal** panel in IntelliJ. These five commands work on all three systems:

| Command | What it does |
| --- | --- |
| `pwd` | Shows which folder you are in |
| `ls` | Lists the files in the folder |
| `cd src` | Goes into the folder `src` |
| `cd ..` | Goes back out one folder |
| `mkdir drafts` | Creates a folder called `drafts` |

Type `cd src`, then:

```bash
java Main.java
```

The same text appears as when you clicked the button.

## Inside the machine

When you type `java Main.java`:

1. The command line looks for a program called `java` in a list of folders called **PATH**.
2. `java` sees the `.java` ending and calls the compiler, which translates the file into bytecode.
3. The JVM runs the bytecode: it finds the `main` method and calls it.

### The older main line

Code written for older Java, and Spring Boot code, uses this form:

```java run
public class Main {
    public static void main(String[] args) {
        System.out.println("Hello");
    }
}
```

```output
Hello
```

| Word | Meaning |
| --- | --- |
| `public class Main` | A class named `Main`, the frame around the methods. For a compact file, Java adds this frame for you |
| `public` | Code elsewhere is allowed to call it |
| `static` | It can be called right away, without creating an object first |
| `void main` | Gives back nothing, and Java calls it at the start |
| `String[] args` | An array of strings holding the words typed after the file name. With `java Main.java Lan`, `args[0]` is `"Lan"` |
| `System.out.println` | The older way to print, with the same result as `IO.println` |

To let IntelliJ convert your file, put the cursor on `void main()`, press `Alt + Enter` (macOS: `Option + Enter`) and choose **Convert into a regular class**.

## Common mistakes

**`java` is not found.** The message is `not recognized` or `command not found`. Open a new window, because an old one still has the PATH from before the installation. If that fails too, run the installer again.

**`java -version` shows a number other than 25.** Your computer has several versions of Java, and another one comes first in PATH. Uninstall that one if nothing needs it.

**Accented letters turn into question marks on Windows.** The command-line window uses an old character table. Type `chcp 65001`, then run the program again.

## Your turn

1. Change `Main.java` into a program that asks for a year of birth, then prints the age reached this year.
2. Run it with the triangle, then again with `java Main.java`.
3. Click the left margin, at the line number, on the line that works out the age. The red dot that appears is a breakpoint.
4. Click the green triangle, choose **Debug**, and type the year. When the program pauses, press `F8` to move one line at a time and watch the variables in the bottom panel.

**You have it right when** both ways of running give the same result, and the age variable appears after you press `F8` on the line that computes it.

## Check yourself

::::deep[Why do you need a new command-line window after installing the JDK?]
On Windows, the installer adds Java's folder to PATH. A window reads PATH only when it opens, so the old one does not know about `java` yet.
::::

::::deep[You write `Main.java` on macOS and send it to somebody on Windows. Will it run?]
Yes, if that computer has JDK 25. The bytecode is the same everywhere, and the JVM of each operating system handles what differs.
::::

::::deep[A computer has JDK 17 and you run a file that contains only `void main()`. What happens?]
The compiler reports an error, because this form became final only in Java 25. Older versions need `public class Main` and `System.out.println`.
::::
