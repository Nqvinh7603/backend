---
title: A Dockerfile for Spring Boot
goal: Pack your app into an image that runs on any machine with Docker, and know why the second build is faster than the first.
minutes: 35
---

Somebody wants to try your app on their own machine. That means installing JDK 25, downloading your source code and waiting while Maven fetches every library. For PostgreSQL, you only had to type the name of an image.

Your app can become an image too. The steps for making it are written in a file named `Dockerfile`, which Docker reads from top to bottom, running each instruction.

## .dockerignore keeps .env out of the image

While making an image, Docker takes files from your project folder. Some of them must not end up in the image, above all `.env`, which holds passwords and secret keys. Create `.dockerignore` in the root folder, next to `pom.xml`:

```text file=".dockerignore"
# Only pom.xml, the Maven wrapper and src are needed to build the image.
*
!pom.xml
!mvnw
!.mvn
!src
```

The `*` ignores everything, and `!` marks a file to keep. `COPY` cannot see ignored files, so `.env` cannot get into the image.

Do not write `ENV JWT_SECRET=...` in the Dockerfile either. Once a secret is in an image, anyone who downloads the image can read it, even if a later step deleted it. Secrets are passed in only when the container starts.

## A multi-stage Dockerfile separates building from running

Packaging the app takes the JDK, Maven and the source code. Running it takes only Java and the app. So the Dockerfile below has two stages, each starting with a `FROM` line: the first one packages the app, the second one copies in only the packaged app. This is called a multi-stage build. Create a file named `Dockerfile`, with no extension:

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
| `RUN` | Run a command while building |
| `USER app` | From here on run as the user `app`, not as `root`, the user who may do anything |
| `EXPOSE` | A note saying which port the app listens on. It does not open the port |
| `ENTRYPOINT` | The command to run when the container starts |

In the first stage, `dependency:go-offline` downloads the libraries ahead of time and `package` turns the app into one jar file, which holds your compiled code together with the libraries. The tests are skipped here because you will soon have CI, a system that runs them every time you push code. `-Djarmode=tools … extract --layers` splits the jar into the libraries and your own code. The section on the layer cache below explains why.

The two stages use two different images: the `jdk` one includes the compiler, the `jre` one holds only what is needed to run Java.

## docker build creates the image from the Dockerfile

`-t` gives the image a name, and the dot at the end means "take the files from this folder":

```bash
docker build --progress=plain -t expense-tracker:local .
```

The first build takes a few minutes because it downloads a lot. When it is done, look at what the image contains; `--entrypoint` runs another command in place of `java`:

```bash
docker run --rm --entrypoint ls expense-tracker:local
docker run --rm --entrypoint id expense-tracker:local
```

```output
app.jar
lib
uid=999(app) gid=999(app) groups=999(app)
```

The image has no source code and no Maven, and the app runs as the user `app`.

## The layer cache makes Docker rebuild faster

The second build is much faster. Every instruction that changes files, such as `COPY` and `RUN`, produces a layer holding those changes, and Docker keeps the layers. Before each step it checks whether this step and every step before it are the same as last time; for `COPY` it compares the contents of the files too. If they are the same, it reuses the old layer. This is called the layer cache. The program below imitates that rule:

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

The "package" step did not change at all, and still it runs again, because the step right before it changed. So things that rarely change belong at the top. If you swap them and copy `src` before downloading the libraries, the image is still correct, but changing one letter downloads everything again. In one test run, that download step alone took 354 seconds.

The jar is split for the same reason. `docker history expense-tracker:local` shows 55.3 MB for the layer with the libraries and 43.6 kB for the layer with your code. After a code change, only the small layer has to be sent to the server.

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
