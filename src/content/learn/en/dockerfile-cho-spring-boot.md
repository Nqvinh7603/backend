---
title: A Dockerfile for Spring Boot
goal: Pack your app into an image that runs on any machine with Docker, and know why the second build is faster than the first.
minutes: 35
---

You start your app with `./mvnw spring-boot:run`. To run it on another machine, that machine needs JDK 25, your source code, and a fresh download of every library. For PostgreSQL you typed the name of an image and that was all. Your app should be that simple to start too.

## In plain words

A **Dockerfile** lists the steps that make an image. Docker reads it from top to bottom, carries out each step and stores the result.

At run time your image needs two things: Java and the app. The JDK, Maven and the source code are needed only while **packaging**. So we use two stages. The first one packages, the second one takes only the finished product. This is called a **multi-stage build**.

## Try it

**Step 1.** Create `.dockerignore` in the root folder, next to `pom.xml`:

```text file=".dockerignore"
# Only pom.xml, the Maven wrapper and src are needed to build the image.
*
!pom.xml
!mvnw
!.mvn
!src
```

The `*` ignores everything, and `!` makes an exception. Docker cannot see ignored files, so `.env` has no way into the image.

**Step 2.** Create a file named `Dockerfile`, with no extension:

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
| `COPY` | Copy files in. With `--from=build`, copy from the earlier stage |
| `RUN` | Run a command **while building** |
| `USER app` | From here on run as the user `app`, not as `root`, the user who may do anything |
| `EXPOSE` | A note saying which port the app listens on. It does not open the port |
| `ENTRYPOINT` | The command to run **when the container starts** |

Three things happen in stage one:

- `dependency:go-offline` downloads the libraries ahead of time.
- `package` packs the app into one jar file. In the lesson after next you set up CI, where a machine runs the tests, so they are skipped here.
- `-Djarmode=tools … extract --layers` splits the jar into the libraries and your own code.

`jdk` includes the compiler, `jre` holds only what is needed to run.

**Step 3.** Build it. `-t` gives it a name, and the dot means "take the files from this folder":

```bash
docker build --progress=plain -t expense-tracker:local .
```

The first build takes a few minutes because it downloads a lot. Then take a look inside:

```bash
docker run --rm --entrypoint ls expense-tracker:local
docker run --rm --entrypoint id expense-tracker:local
```

```output
app.jar
lib
uid=999(app) gid=999(app) groups=999(app)
```

`--entrypoint` runs another command in place of `java`. There is no source code in `/app`, and the user is `app`.

## Inside the machine

Every instruction produces a **layer**: the files that this instruction added. An image is a stack of layers. Before each step Docker asks: are this step and **every step before it** the same as last time? If so, it reuses the old layer. A miniature version:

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

Not a letter of "package" changed, and still it runs again, because the step before it changed. That is why things that rarely change go at the top and things that often change go at the bottom.

Stage two follows the same reasoning. `docker history expense-tracker:local` shows 55.3 MB for the layer with the libraries and 43.6 kB for the layer with your code. After a code change, only the small layer has to travel to the server.

## Common mistakes

**Copying `src` before downloading the libraries.** The image is still correct, but changing one letter downloads every library again. In one real try the download step took 354 seconds, while in the right order it was reused at once. Your number depends on your connection.

**Putting secrets in the image.** `ENV JWT_SECRET=...` or `COPY .env` stays in the image. Anyone who downloads it can read the secret, even if a later step deleted the file. Secrets are passed in when the container starts.

## Your turn

1. Build as above, then change one error message in `AuthService` and build again. Look for these two lines; the number at the start may differ:

```text
#11 [build 5/8] RUN ./mvnw -B -q dependency:go-offline
#11 CACHED
```

`CACHED` means reused. The step `[build 7/8] RUN ./mvnw -B -q package` has to run for real.

2. Put the message back and build once more.
3. Start the app in a container:

```bash
docker run --rm expense-tracker:local
```

You got it right when the log says these two things and the container then stops by itself:

```text
Starting ExpensesApplication v0.0.1-SNAPSHOT using Java 25.0.5.1 with PID 1 (/app/app.jar started by app in /app)
Message    : Connection to localhost:5432 refused.
```

The app runs inside the image. It just cannot find a database yet, and the next lesson connects the two.

## Check yourself

::::deep[Why not run the app from the image that has the JDK and Maven?]
It would work, but it is larger, and anyone who breaks into the container finds a compiler and your source code waiting. The running app needs neither.
::::

::::deep[You add a library to `pom.xml`. Which steps have to run again?]
Everything from `COPY mvnw pom.xml ./` down, including the download. Once that step changes, every step after it loses its old layer.
::::

::::deep[What is the difference between `RUN java …` and `ENTRYPOINT ["java", …]`?]
`RUN` happens once, during the build, and its result is stored in the image. `ENTRYPOINT` runs nothing during the build; it runs every time a container starts.
::::

## When an interviewer asks

:::interview[What is worth pointing out in the Dockerfile of your Spring Boot app?]{level=junior}
**It is a multi-stage build: the first stage packages with the JDK, the second holds only the JRE and the app, and it runs as an ordinary user.**

I copy `pom.xml` and download the libraries before copying the source, so a code change does not download them again. The jar is split into layers, so each release sends only the small part with my code. Secrets are not in the image; they are passed in at run time.
:::
