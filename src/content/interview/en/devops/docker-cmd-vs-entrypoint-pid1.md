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

**ENTRYPOINT** is the main program; **CMD** is the default arguments, easy to override. Use the **exec form** (JSON array) so the JVM is **PID 1** and receives the stop signal.

| | `docker run img` | `docker run img --debug` |
| --- | --- | --- |
| Only `CMD ["java","-jar","app.jar"]` | runs the app | whole command replaced by `--debug`, fails |
| `ENTRYPOINT ["java","-jar","app.jar"]` | runs the app | app gets an extra `--debug` |

**3 points to say:**

1. ENTRYPOINT is the command, CMD the arguments.
2. Shell form: the JVM never sees SIGTERM.
3. A startup script must call `exec java`.

## 1. How do exec form and shell form differ?

Like calling someone directly versus through a receptionist: the receptionist (shell) takes the call but never passes "please hang up" to the person in the room (the JVM).

```dockerfile
# shell form: /bin/sh -c ..., sh is PID 1
ENTRYPOINT java -jar app.jar
# exec form: java is PID 1 (a comment on the same line turns it into shell form)
ENTRYPOINT ["java", "-jar", "app.jar"]
```

## 2. What breaks if SIGTERM never arrives?

`docker stop` (or Kubernetes deleting a pod) sends **SIGTERM** (a polite stop request). If the JVM never gets it, Spring Boot skips graceful shutdown. After the grace period (Docker 10 s, Kubernetes 30 s) comes **SIGKILL**: in-flight requests are cut, exit code 137.

## 3. What if you need a startup script?

The script reads environment variables, then runs the app. Its last line must be `exec`, so java replaces the shell as PID 1.

```sh
#!/bin/sh
export JAVA_OPTS="-XX:MaxRAMPercentage=75"
exec java $JAVA_OPTS -jar /app/app.jar   # exec: java becomes PID 1
```

## Follow-up questions

- **How do you override ENTRYPOINT at run time?** `docker run --entrypoint sh img`.
- **What does exit code 143 mean?** The app stopped after SIGTERM, as expected.
- **What else does shell form cost?** A shell-form `ENTRYPOINT` ignores `CMD` and `docker run` arguments; and every deploy waits the full 10 seconds for the kill.
- **Is that always so?** It depends on the shell in the image. In `eclipse-temurin:25-jre` `sh` stays PID 1; in the `-alpine` image the shell steps aside. With exec form you don't have to remember which.
- **Trap:** "`server.shutdown=graceful` is enough." If the signal never reaches the JVM, that setting never runs.
