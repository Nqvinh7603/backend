---
title: Installing Java and IntelliJ IDEA
goal: Write and run Java programs on your own computer, without the browser.
minutes: 30
skip: When an interviewer asks
---

For eleven lessons your code has been running on a SteelReed server. From this lesson on, your code is a file on your own computer and runs there. In the next lesson you will write a game that way.

There are two things to install. The JDK (Java Development Kit) holds the compiler, which translates your code, and the JVM, which runs the translated code. IntelliJ IDEA is the program you write code in, the kind known as an IDE. Set aside about half an hour.

## Install JDK 25 (Temurin)

The version used here is Temurin 25, which is free. Java 25 is an LTS (long-term support) release, so it gets fixes for years.

On Windows, open Terminal or PowerShell and run the command below. If `winget` is missing, download the `.msi` file from [adoptium.net](https://adoptium.net/temurin/releases/?version=25), open it and keep the default options.

```bash
winget install EclipseAdoptium.Temurin.25.JDK
```

On macOS, download the `.pkg` file, also from [adoptium.net](https://adoptium.net/temurin/releases/?version=25), and open it. Choose `aarch64` for an Apple chip (M1 or later) and `x64` for an Intel chip.

On Ubuntu and Debian, run these lines one by one:

```bash
sudo apt install -y wget apt-transport-https gpg
wget -qO - https://packages.adoptium.net/artifactory/api/gpg/key/public | gpg --dearmor | sudo tee /etc/apt/trusted.gpg.d/adoptium.gpg > /dev/null
echo "deb https://packages.adoptium.net/artifactory/deb $(awk -F= '/^VERSION_CODENAME/{print$2}' /etc/os-release) main" | sudo tee /etc/apt/sources.list.d/adoptium.list
sudo apt update
sudo apt install temurin-25-jdk
```

When it is done, open a new command-line window (where you type commands: Terminal, or PowerShell on Windows) and check the version:

```bash
java -version
```

If the first line contains `openjdk version "25`, you are ready. The digits after that may differ.

If you get `not recognized` or `command not found`, you are probably typing in a window that was open before the installation. Open a new one, and if that does not help, run the installer again. A number other than 25 means the computer has another version of Java and is using that one; uninstall it if nothing needs it.

## Install IntelliJ IDEA and create a first project

Get it from [jetbrains.com/idea/download](https://www.jetbrains.com/idea/download/). On Windows, run the `.exe` file. On macOS, open the `.dmg` file for your chip and drag the icon into Applications. On Ubuntu, run `sudo snap install intellij-idea --classic`. You get a 30-day trial of the paid features (Ultimate). After that, the free part is still enough for these lessons.

Now create a project, a folder that holds one program and its settings:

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

Click the green triangle next to `void main()` and choose **Run**. The text appears in the panel at the bottom. Try deleting the `;`: IntelliJ marks the spot in red before you run anything.

## Run a Java file from the command line

Servers usually have no IntelliJ with a button to click, so you need to know how to run a program with a command. Open the **Terminal** panel in IntelliJ. These five commands work on Windows, macOS and Linux:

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

You get the same result as with the button. The command line looks for a program called `java` in a list of folders known as PATH. `java` sees the `.java` ending, so it first compiles the file to bytecode (the form of code the JVM reads), and then the JVM finds the `main` method and calls it.

If accented letters turn into question marks on Windows, the window is using an old character table that lacks those letters. Type `chcp 65001` to switch to UTF-8 and run the program again.

## Read public static void main in older code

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

`public class Main { ... }` declares a class, the part that surrounds the methods. For a compact file with only `void main()`, Java adds the class for you. `System.out.println` is the older way to print, with the same result as `IO.println`.

`public` lets code elsewhere call the method, and `static` lets it be called before any object has been created. Stage 2 explains both words properly. `String[] args` is an array of strings holding whatever is typed after the file name: with `java Main.java Lan`, `args[0]` is `"Lan"`.

To have IntelliJ convert the file you have, put the cursor on `void main()`, press `Alt + Enter` (`Option + Enter` on macOS) and choose **Convert into a regular class**.

## Your turn

1. Change `Main.java` into a program that asks for a year of birth, then prints the age reached this year.
2. Run it with the triangle, then again with `java Main.java`.
3. Click the left margin, at the line number, on the line that works out the age. The red dot that appears is a breakpoint.
4. Click the green triangle, choose **Debug**, and type the year. When the program pauses, press `F8` to move one line at a time and watch the variables in the bottom panel.

You have it right when both ways of running give the same result, and the age variable appears after you press `F8` on the line that computes it.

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
