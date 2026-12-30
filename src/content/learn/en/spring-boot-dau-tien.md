---
title: Your first Spring Boot app
goal: Run a web server on your machine, call it from a browser, and know who calls your method.
minutes: 30
---

In How the web works you wrote a server that answers one request and exits. A real one serves many people at once, reads all sorts of headers, converts JSON and reports errors properly. For those parts Java developers usually use Spring, a framework (ready-made code that gives an application its structure).

## Create a Spring Boot project and run a /hello endpoint

**Spring Boot is built on Spring, configures libraries that work together and includes a web server, so a new project runs right away.**

Open [start.spring.io](https://start.spring.io), choose the following and leave the rest alone:

- Project: **Maven**
- Spring Boot: 4.2.1, or a newer 4.2 without SNAPSHOT in its name
- Group: `com.example`, Artifact: `expenses`
- Java: **25** (the page starts at 17, so change it)
- Dependencies: **Spring Web**

Press **Generate**, unzip the file, open the folder `expenses` in IntelliJ and wait for Maven to finish downloading.

| File | What it is for |
| --- | --- |
| `pom.xml` | Lists the libraries |
| `ExpensesApplication.java` | Contains the `main` method |
| `application.properties` | The settings of the application |
| `mvnw`, `mvnw.cmd` | Run Maven without installing it; the first time, they download it |

Create a class `HelloController` in the same package as `ExpensesApplication`. It has one endpoint (a path that accepts requests), `/hello`:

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

Press the green triangle in `ExpensesApplication`, or type `./mvnw spring-boot:run` in the project folder (Windows: `.\mvnw.cmd spring-boot:run`). The log contains these two lines; Tomcat is the included web server:

```text
Tomcat started on port 8080 (http) with context path '/'
Started ExpensesApplication in 0.65 seconds (process running for 0.813)
```

Open `http://localhost:8080/hello` in your browser:

```text
Hello from the expense tracker
```

The program does not exit, because it is waiting for the next request. To stop it, press the red square, or `Ctrl + C` in the terminal. If you forget and start it again, the old one is still using the port, so stop the old one first:

```text
Web server failed to start. Port 8080 was already in use.
```

## Spring finds and calls your method through annotations

**You never call `hello()` yourself. At startup, Spring reads the annotations to know which method to call for which request.**

An annotation is a word that starts with `@`, extra information attached to a class or a method. It runs nothing by itself; a program has to read it.

| Annotation | What Spring does |
| --- | --- |
| `@SpringBootApplication` | Looks for annotated classes in the package of `ExpensesApplication` and its subpackages |
| `@RestController` | Creates one object of the class, and writes what its methods return into the body of the response |
| `@GetMapping("/hello")` | Adds to a table of paths: for a request `GET /hello`, call this method |

If you put a controller in `com.example.web`, outside `com.example.expenses`, Spring does not find it. The application still starts and reports no error, but calling `/hello` gives 404.

`@SpringBootApplication` also turns on auto-configuration: when the classpath (the classes and libraries the program can use) contains Tomcat and Spring MVC, the web part of Spring, it starts a server on port 8080. Both come from `pom.xml`:

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-webmvc</artifactId>
</dependency>
```

This is a starter, a library that brings in a group of libraries that work together. It needs no `version`, because the `<parent>` block at the top of the file has already chosen one.

## DispatcherServlet sends a request to the right controller

**The DispatcherServlet is a Spring object that receives every request, looks in the table of paths and calls the right method.**

```mermaid
flowchart LR
    A["Browser"] -->|"GET /hello"| B["Tomcat, port 8080"]
    B --> C["DispatcherServlet"]
    C -->|"looks it up, calls"| D["HelloController"]
    D -->|"returned string"| C
```

Tomcat reads bytes from the network and turns them into a request. The code below imitates the lookup with a `Map`; `() -> …` is a lambda that takes no parameters:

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

## Your turn

1. Follow along above until you see the greeting.
2. Run `curl -i http://localhost:8080/hello` (Windows: `curl.exe`). `-i` prints the headers too. It is right when the first line contains `200`.
3. Open `http://localhost:8080/nothing`: you get an error page with `status=404`.
4. Add a method `about()` with `@GetMapping("/about")` that returns a sentence of yours. Call it right away and you get 404; restart the application and you get 200, because Spring builds the table of paths only at startup.
5. Add the line `server.port=8081` to `application.properties`, restart, and see the number change in the `Tomcat started` line. Then remove that line.
6. Save your work as a commit: `git init`, `git add .`, `git commit -m "First Spring Boot app"`. The project already has a `.gitignore`.

The next lessons build on this project.

## Check yourself

::::deep[You never wrote `new HelloController()`. Who creates that object, and when?]
Spring creates it once, at startup, because the class has the annotation `@RestController`.
::::

::::deep[Remove `@RestController` but keep `@GetMapping`. What does `/hello` give?]
404. Spring creates no object of this class, so it does not read the annotations on its methods either. The code still compiles.
::::

::::deep[Why does the program keep running after `main` has finished?]
Tomcat is still waiting for requests on another thread. A Java program ends by itself only when threads like that have stopped.
::::

## When an interviewer asks

:::interview[What is the difference between Spring and Spring Boot?]{level=junior}
**Spring is a framework that creates and connects objects, with modules for the web and data access. Spring Boot configures Spring for you and includes a web server.**

Spring Boot looks at the classpath to work out what you need: with Spring MVC and Tomcat there, it starts a web server. If you define an object yourself, Spring Boot usually uses yours instead of its default configuration.
:::
