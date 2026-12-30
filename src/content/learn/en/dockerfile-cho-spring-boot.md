---
title: A Dockerfile for Spring Boot
goal: Pack your app into an image that runs on any machine with Docker, and know why the second build is faster than the first.
minutes: 35
---

To try your app, somebody has to install JDK 25, download your source code and wait while Maven fetches every library. Once the app is an image, all they need is Docker. The steps go in a file named `Dockerfile`, which Docker reads from top to bottom, running each instruction.

## .dockerignore keeps .env out of the image

**`.dockerignore` keeps the `.env` file, which holds passwords, out of the image.**

Create `.dockerignore` in the root folder, next to `pom.xml`:

```text file=".dockerignore"
# Only pom.xml, the Maven wrapper and src are needed to build the image.
*
!pom.xml
!mvnw
!.mvn
!src
```

The `*` ignores everything, and `!` keeps a file. `COPY` cannot see ignored files.

Do not write `ENV JWT_SECRET=...` in the Dockerfile either. Anyone who downloads the image can read that key, even if a later step deleted it. Pass passwords and keys in when the container starts.

## A multi-stage Dockerfile separates building from running

**The first stage packages the app with the JDK and Maven, and the second keeps only Java and the packaged app.**

This is called a multi-stage build, and each stage starts with `FROM`. Create a file named `Dockerfile`, with no extension:

```dockerfile file="Dockerfile"
# Stage 1: build the jar with the JDK. Nothing from this stage ends up in the final image unless we copy it.
FROM eclipse-temurin:25-jdk-noble AS build
WORKDIR /build

# Dependencies change rarely. Downloading them in their own step lets Docker reuse it when only the code changed.
COPY mvnw pom.xml ./
COPY .mvn .mvn
RUN ./mvnw -B -q dependency:go-offline

COPY src src
# The tests already ran in CI, and they need Docker themselves.
RUN ./mvnw -B -q package -DskipTests && cp target/expenses-*.jar app.jar
RUN java -Djarmode=tools -jar app.jar extract --layers --destination layers

# Stage 2: only the Java runtime and our app.
FROM eclipse-temurin:25-jre-noble
WORKDIR /app
RUN useradd --system --no-create-home app

# From the part that changes least to the part that changes most.
COPY --from=build /build/layers/dependencies/ ./
COPY --from=build /build/layers/spring-boot-loader/ ./
COPY --from=build /build/layers/snapshot-dependencies/ ./
COPY --from=build /build/layers/application/ ./

USER app
EXPOSE 8080
# By default Java uses only a quarter of the container's memory for objects.
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "app.jar"]
```

| Instruction | Meaning |
| --- | --- |
| `FROM … AS build` | Start from an existing image and call this stage `build` |
| `WORKDIR` | The working folder inside the image |
| `COPY` | Copy files in. `--from=build` copies from the earlier stage |
| `RUN` | Run a command while building |
| `USER app` | From here on run as `app`, not as `root`, the user who may do anything |
| `EXPOSE` | A note saying which port the app listens on, does not open it |
| `ENTRYPOINT` | The command to run when the container starts |

The three `RUN` lines in the first stage:

1. Download the libraries ahead of time.
2. Put your compiled code and the libraries into one jar file. Tests are skipped because you will soon have CI, a system that runs them every time you push code.
3. Split the jar into the libraries and your own code, for a reason explained in the layer cache section below.

## docker build creates the image from the Dockerfile

**`docker build` creates an image that holds only the app and its libraries, with no source code or Maven.**

`-t` gives the image a name, and the dot at the end means the files come from this folder:

```bash
docker build --progress=plain -t expense-tracker:local .
```

The first build takes a few minutes because it downloads the libraries. Then look at what the image contains. `--entrypoint` runs another command in place of `java`:

```bash
docker run --rm --entrypoint ls expense-tracker:local
docker run --rm --entrypoint id expense-tracker:local
```

```output
app.jar
lib
uid=999(app) gid=999(app) groups=999(app)
```

## The layer cache makes Docker rebuild faster

**Docker reuses the steps that match the last build, and runs everything again from the first changed step on.**

Every instruction that changes files, such as `COPY` and `RUN`, produces a layer that is kept, which is called the layer cache. For `COPY`, Docker compares file contents too. This program imitates the rule:

```java run
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public class Main {
    static final Set<String> cache = new HashSet<>();

    static void build(List<String> steps) {
        String key = "";
        for (String step : steps) {
            key = key + " > " + step;
            boolean isNew = cache.add(key);
            System.out.println((isNew ? "RUN    " : "REUSE  ") + step);
        }
    }

    public static void main(String[] args) {
        build(List.of("copy pom.xml", "download libraries", "copy src version 1", "package"));
        System.out.println("--- change one line of code");
        build(List.of("copy pom.xml", "download libraries", "copy src version 2", "package"));
    }
}
```

```output
RUN    copy pom.xml
RUN    download libraries
RUN    copy src version 1
RUN    package
--- change one line of code
REUSE  copy pom.xml
REUSE  download libraries
RUN    copy src version 2
RUN    package
```

The "package" step runs again because the step right before it changed. So put things that rarely change at the top. If you copy `src` first, every code change downloads all the libraries again, which took 354 seconds in one test run.

The jar is split for the same reason. `docker history expense-tracker:local` shows 55.3 MB for the library layer and 43.6 kB for your code. After a code change, only the small layer goes to the server.

## Your turn

1. Build as above, then change one error message in `AuthService` and build again. Look for these two lines; the number at the start may differ:

```text
#11 [build 5/8] RUN ./mvnw -B -q dependency:go-offline
#11 CACHED
```

`CACHED` means that Docker reused the old layer. The step `[build 7/8] RUN ./mvnw -B -q package` has to run again, without `CACHED`.

2. Put the message back and build once more.
3. Start the app in a container:

```bash
docker run --rm expense-tracker:local
```

You got it right when the log has these two lines and the container then stops by itself:

```text
Starting ExpensesApplication v0.0.1-SNAPSHOT using Java 25.0.5.1 with PID 1 (/app/app.jar started by app in /app)
Message    : Connection to localhost:5432 refused.
```

The app starts inside the container. It stops because it cannot reach a database yet, and the next lesson connects the two.

## Check yourself

::::deep[Why not run the app from the image that has the JDK and Maven?]
It would work, but it is larger, and anyone who breaks into the container finds a compiler and your source code there. The running app needs neither.
::::

::::deep[You add a library to `pom.xml`. Which steps have to run again?]
Everything from `COPY mvnw pom.xml ./` down, including the download. Once that step changes, no step after it can reuse its old layer.
::::

::::deep[What is the difference between `RUN java …` and `ENTRYPOINT ["java", …]`?]
`RUN` happens once, during the build, and its result is stored in the image. `ENTRYPOINT` runs nothing during the build; it runs every time a container starts.
::::

## When an interviewer asks

:::interview[What is worth pointing out in the Dockerfile of your Spring Boot app?]{level=junior}
**It is a multi-stage build: the first stage packages with the JDK, the second holds only the JRE and the app, and it runs as an ordinary user.**

I copy `pom.xml` and download the libraries before copying the source, so a code change does not download them again. The jar is split into layers, so each release sends only the small part with my code. Secrets are not in the image; they are passed in at run time.
:::
