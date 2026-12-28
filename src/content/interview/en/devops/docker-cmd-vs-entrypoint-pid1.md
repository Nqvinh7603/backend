---
title: "How do CMD and ENTRYPOINT differ? Why does the shell form stop Spring Boot from shutting down cleanly?"
level: junior
access: free
order: 350
subtopic: docker
tier: extended
tags: [docker, dockerfile, entrypoint, graceful-shutdown]
posts: [docker-cho-spring-boot]
related: [dockerfile-basics-instructions, dockerfile-spring-boot-best-practices, zero-downtime-rolling-update-graceful-shutdown]
quiz:
  question: "A Dockerfile has `ENTRYPOINT java -jar app.jar` (no square brackets). What happens on `docker stop`?"
  options:
    - "The JVM gets SIGTERM at once and shuts down cleanly as usual"
    - "Docker silently switches to exec form, so nothing changes"
    - "The shell is PID 1 and doesn't forward SIGTERM; after 10 s the JVM is SIGKILLed"
    - "The container won't start because ENTRYPOINT forbids the shell form"
  answer: 2
  why: "The shell form runs through `/bin/sh -c`, so the shell is PID 1 and doesn't pass the signal on to the JVM. When the grace period ends Docker sends SIGKILL and in-flight requests are cut."
  wrong:
    - "SIGTERM goes to PID 1, which here is `/bin/sh`. The shell does not pass it on, so the JVM never gets it."
    - "Docker keeps the form you wrote: without square brackets the command runs through `/bin/sh -c`."
    - "Shell form is valid for ENTRYPOINT and the container starts fine. The problem only shows at shutdown."
---

## Short answer

ENTRYPOINT is the main program and CMD is its default arguments. Use the exec form (a JSON array) so the JVM is PID 1 and receives the stop signal.

| | `docker run img` | `docker run img --debug` |
| --- | --- | --- |
| Only `CMD ["java","-jar","app.jar"]` | runs the app | whole command replaced by `--debug`, fails |
| `ENTRYPOINT ["java","-jar","app.jar"]` | runs the app | app gets an extra `--debug` |

**3 points to say:**

1. ENTRYPOINT is the command, CMD the arguments.
2. Shell form: the JVM never sees SIGTERM.
3. A startup script must call `exec java`.

## 1. Shell form makes `/bin/sh` PID 1

You type `docker stop`, the container takes exactly 10 seconds to go away, and the log has no line about shutdown. Open the Dockerfile and check whether ENTRYPOINT has square brackets.

```dockerfile
# shell form: /bin/sh -c ..., sh is PID 1
ENTRYPOINT java -jar app.jar
# exec form: java is PID 1 (a comment on the same line turns it into shell form)
ENTRYPOINT ["java", "-jar", "app.jar"]
```

Docker sends the stop signal, SIGTERM, to PID 1. In shell form PID 1 is `sh`, and it doesn't pass the signal on to the java process.

## 2. After the grace period, SIGKILL cuts running requests

The JVM doesn't know it is about to stop, so Spring Boot never runs graceful shutdown. Docker waits 10 seconds, Kubernetes 30 by default, and then sends SIGKILL. Requests in progress are cut off, the container ends with exit code 137, and every deploy spends that full wait.

## 3. A startup script needs `exec java` on its last line

Sometimes you have to read environment variables before starting the app, so you need a script. `exec` then lets java replace the shell and keep PID 1:

```sh
#!/bin/sh
export JAVA_OPTS="-XX:MaxRAMPercentage=75"
exec java $JAVA_OPTS -jar /app/app.jar   # exec: java becomes PID 1
```

The Dockerfile still calls the script in exec form: `ENTRYPOINT ["/app/start.sh"]`.

## Follow-up questions

- **How do you override ENTRYPOINT at run time?** `docker run --entrypoint sh img`. A shell-form ENTRYPOINT ignores both `CMD` and the arguments of `docker run`.
- **Does this happen in every image?** It depends on the shell. In `eclipse-temurin:25-jre` `sh` stays PID 1; in the `-alpine` image the shell steps aside.
- **Trap:** Setting `server.shutdown=graceful` and assuming you're covered. If the signal never reaches the JVM, that setting never runs.
