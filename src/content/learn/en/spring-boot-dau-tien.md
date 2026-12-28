---
title: Your first Spring Boot app
goal: Run a web server on your machine, call it from a browser, and know who calls your method.
minutes: 30
---

In How the web works you sent and read HTTP by hand. A real server also has to serve many people at once, read all sorts of headers, convert JSON and answer errors properly. That part is the same in every application, so somebody has already written it.

## In plain words

**Spring** is a set of libraries that creates the objects of your application, connects them, and calls your methods when a request arrives. **Spring Boot** sits on top: it picks libraries that fit together, configures them for you, and brings a web server along.

Until now your code called libraries. Now it is the other way round: Spring runs first and calls your code. So you need to know how it finds your method.

## Try it

**Step 1: create the project.** Open [start.spring.io](https://start.spring.io), fill it in as below and leave the rest alone:

| Field | Choose |
| --- | --- |
| Project | **Maven** |
| Spring Boot | 4.2.1, or a newer 4.2 without SNAPSHOT in its name |
| Group | `com.example` |
| Artifact | `expenses` |
| Java | **25** (the page starts at 17, so change it) |
| Dependencies | **Spring Web** |

Press **Generate**, unzip the file, and open the folder `expenses` in IntelliJ. Wait for Maven to finish downloading. Inside you will find:

| File | What it is for |
| --- | --- |
| `pom.xml` | Declares the libraries |
| `ExpensesApplication.java` | The starting point, with `main` |
| `application.properties` | Settings of the application |
| `mvnw`, `mvnw.cmd` | Run Maven without installing it: the first time, they download Maven for you |

**Step 2: write a controller.** Create a class `HelloController` in the same package as `ExpensesApplication`:

```java
package com.example.expenses;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class HelloController {

    @GetMapping("/hello")
    public String hello() {
        return "Hello from the expense tracker";
    }
}
```

**Step 3: run it.** Press the green triangle in `ExpensesApplication`, or open a terminal in the project folder and type `./mvnw spring-boot:run` (Windows: `.\mvnw.cmd spring-boot:run`). Look for these two log lines. **Tomcat** is the web server that comes along:

```text
Tomcat started on port 8080 (http) with context path '/'
Started ExpensesApplication in 0.65 seconds (process running for 0.813)
```

The program does not exit, because it is waiting for requests. Open `http://localhost:8080/hello` in your browser:

```text
Hello from the expense tracker
```

To stop it, press the red square, or `Ctrl + C` in the terminal.

## Inside the machine

A word starting with `@` is an **annotation**: a label stuck onto code. A label does nothing by itself. Somebody has to read it and act, as the compiler does with `@Override`. Here the reader is Spring, while the application starts:

| Label | What Spring does when it sees it |
| --- | --- |
| `@SpringBootApplication` | Looks for labelled classes, from the package of this class inwards. Turns on auto-configuration |
| `@RestController` | Creates one object of this class. What its methods return is written into the body of the response |
| `@GetMapping("/hello")` | Adds a row to a table: for `GET /hello`, call this method |

**Auto-configuration** means that Spring Boot looks at the classpath. It finds Tomcat and Spring MVC (the web part of Spring), so it creates a server with default settings, on port 8080.

Where does Tomcat come from? `pom.xml` contains a **starter**, a library whose only job is to bring in a group of libraries that fit together:

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-webmvc</artifactId>
</dependency>
```

It needs no `version`, because the `<parent>` block above it has already chosen one.

And when a request comes in:

```mermaid
flowchart LR
    A["Browser"] -->|"GET /hello"| B["Tomcat, port 8080"]
    B --> C["DispatcherServlet"]
    C -->|"looks it up, calls"| D["HelloController"]
    D -->|"returned string"| C
```

Tomcat turns bytes into a request. The **DispatcherServlet** is a Spring object that receives every request, looks at the table and calls the right method. Boiled down, it is a `Map`:

```java run
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class Main {
    interface Handler {
        String handle();
    }

    public static void main(String[] args) {
        Map<String, Handler> table = new HashMap<>();
        table.put("GET /hello", () -> "Hello from the expense tracker");

        for (String request : List.of("GET /hello", "GET /nothing")) {
            Handler handler = table.get(request);
            if (handler == null) {
                IO.println(request + ": 404");
            } else {
                IO.println(request + ": 200 " + handler.handle());
            }
        }
    }
}
```

```output
GET /hello: 200 Hello from the expense tracker
GET /nothing: 404
```

`() -> …` is a lambda that takes no parameters.

## Common mistakes

**Running it twice at the same time.** The old one still holds the port, so the new one cannot open it:

```text
Web server failed to start. Port 8080 was already in use.
```

Find the running one in IntelliJ or a terminal and stop it.

**Putting a controller outside the root package.** A class in `com.example.web` is outside `com.example.expenses`, so Spring never looks there. The application still starts, says nothing, and `/hello` gives 404.

## Your turn

1. Follow the three steps above until you see the greeting.
2. Run `curl -i http://localhost:8080/hello` (Windows: `curl.exe`). `-i` prints the headers too. It is right when the first line contains `200`.
3. Open `http://localhost:8080/nothing`: you get an error page with `status=404`.
4. Add a method `about()` with `@GetMapping("/about")` that returns a sentence of yours. Call it right away and you get 404; restart and you get 200. The table of paths is built only at startup.
5. Add the line `server.port=8081` to `application.properties`, restart, and see the number change in the `Tomcat started` line. Then remove that line.
6. Save a milestone: `git init`, `git add .`, `git commit -m "First Spring Boot app"`. The project already has a `.gitignore`.

The next lessons build on this project.

## Check yourself

::::deep[You never wrote `new HelloController()`. Who creates that object, and when?]
Spring does, once, at startup. It found the class thanks to the label `@RestController`.
::::

::::deep[Remove `@RestController` but keep `@GetMapping`. What does `/hello` give?]
404. Spring creates no object of this class, so it does not read the labels on its methods either. The code still compiles.
::::

::::deep[Why does the program keep running after `main` has finished?]
Tomcat is still waiting for requests. Java exits only when no work of that kind is left.
::::

## When an interviewer asks

:::interview[What is the difference between Spring and Spring Boot?]{level=junior}
**Spring creates and connects objects and brings libraries for web and data. Spring Boot configures all that for you and includes the server.**

It looks at the classpath to work out what you need: with Spring MVC and Tomcat there, it sets up a web server. When you define something yourself, auto-configuration usually steps aside for it.
:::
