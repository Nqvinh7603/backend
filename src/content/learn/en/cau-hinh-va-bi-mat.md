---
title: Settings and secrets
goal: Run the same build of the app in different places without changing code, and keep passwords out of Git.
minutes: 35
---

On your machine the database is at `localhost` and its password is `expenses`. On the server both are different. If you edit a file and rebuild for each place, one day you will connect to the wrong database or push a real password to GitHub.

## In plain words

**Configuration** means the values that change with the place where the app runs, such as the database address or the port.

A **secret** is configuration that lets whoever has it act in place of the app: the database password, the key that signs JWTs.

An **environment variable** is a name and a value that a program receives when it is started. You have used one already: `JWT_SECRET`. The app stays the same, and each place passes in its own values.

## Try it

**Step 1.** In `application.properties`, replace the three `spring.datasource` lines:

```properties
# The defaults match compose.yaml, so the app runs on your machine without any setup.
# On the server, compose.prod.yaml sets DB_URL, DB_USER and DB_PASSWORD.
spring.datasource.url=${DB_URL:jdbc:postgresql://localhost:5432/expenses}
spring.datasource.username=${DB_USER:expenses}
spring.datasource.password=${DB_PASSWORD:expenses}
```

`${NAME:default}` means: use the variable `NAME` if it exists, otherwise use what follows the **first** colon. The file `compose.prod.yaml` arrives in the Docker Compose lesson.

**Step 2.** Try passing in a wrong password. macOS, Linux:

```bash
DB_PASSWORD=wrong ./mvnw spring-boot:run
```

PowerShell:

```text
$env:DB_PASSWORD='wrong'
.\mvnw.cmd spring-boot:run
Remove-Item Env:DB_PASSWORD
```

The app stops, and the last `Caused by` is:

```text
org.postgresql.util.PSQLException: FATAL: password authentication failed for user "expenses"
```

So the environment variable did win over the default.

**Step 3.** Create `.env.example` in the root folder. It lists the **names** of the variables a server needs, without real values:

```text
# Copy this file to .env on the server and fill in real values. Never commit .env.

# Make one with: openssl rand -hex 24
DB_PASSWORD=replace-me

# Make one with: openssl rand -base64 48
JWT_SECRET=replace-me
```

Check that `.gitignore` has these two lines. The `!` means "except this one":

```text
.env
!.env.example
```

What goes into Git and what does not:

| Value | Into Git? |
| --- | --- |
| `spring.jpa.open-in-view=false` | Yes, it is the same everywhere |
| The password `expenses` of the database on your machine | Acceptable: the port is open only to your machine and the data is for practice |
| `.env.example` | Yes, it has only names |
| `.env`, the passwords on the server, `JWT_SECRET` | **Never** |

## Inside the machine

At startup, Spring collects settings from many sources. When a name appears in more than one, the stronger source wins. The three you will meet most, strongest first:

1. A command-line argument: `--server.port=8082`
2. An environment variable: `SERVER_PORT=8081`
3. `application.properties` inside the app

With the first two set at the same time, the log says:

```text
Tomcat started on port 8082 (http) with context path '/'
```

Environment variable names have no dots, so `app.jwt.lifetime` is written `APP_JWT_LIFETIME`. Any line in the file can be overridden this way.

Then Spring fills in the `${...}` parts. In miniature:

```java run
import java.util.Map;

public class Main {
    static String resolve(String text, Map<String, String> env) {
        String inside = text.substring(2, text.length() - 1);
        int colon = inside.indexOf(':');
        String name = colon < 0 ? inside : inside.substring(0, colon);
        if (env.containsKey(name)) {
            return env.get(name);
        }
        return colon < 0 ? text : inside.substring(colon + 1);
    }

    public static void main(String[] args) {
        Map<String, String> env = Map.of("DB_USER", "app_user");
        IO.println(resolve("${DB_USER:expenses}", env));
        IO.println(resolve("${DB_PASSWORD:expenses}", env));
        IO.println(resolve("${JWT_SECRET}", env));
    }
}
```

```output
app_user
expenses
${JWT_SECRET}
```

The last line is not a typo. When Spring Boot fills a record such as `JwtProperties` and a variable has no value, it **leaves the text** `${JWT_SECRET}` as it is.

## Common mistakes

**Trusting Spring to tell you that a secret is missing.** What stops the app is the `@Size(min = 32)` you wrote in `JwtProperties`:

```text
Property: app.jwt.secret
Value: "${JWT_SECRET}"
Reason: size must be between 32 and 2147483647
```

`@NotNull` lets it through, because a piece of text is not `null`. And `@Size` catches it only by luck: `${JWT_SECRET}` is just 13 characters long. Name the variable `EXPENSE_TRACKER_JWT_SIGNING_SECRET` and the text is 37 characters long. The app then starts normally, with a key that everybody who reads the code knows.

**Expecting Spring Boot to read `.env`.** Only Docker Compose reads that file. And a variable set in one terminal window does not reach IntelliJ or another window.

**Committing a secret by accident.** Change the secret at once; deleting it from the code is not enough. A new `JWT_SECRET` makes every token issued so far invalid, so everybody has to log in again.

**Treating environment variables as a safe.** They keep secrets out of Git and out of the app file. Anyone who administers the server, or may use Docker on it, can still read them.

## Your turn

1. Change the file as in step 1. Start the app without any `DB_...` variable: it runs as before.
2. Run the app on another port, in a window where `JWT_SECRET` is set. In PowerShell, set `$env:SERVER_PORT='8081'` first:

```bash
SERVER_PORT=8081 ./mvnw spring-boot:run
```

The log must say `Tomcat started on port 8081`.

3. Create a file `.env` with the single line `JWT_SECRET=test`, then ask Git:

```bash
git check-ignore .env
git log --oneline --all -- .env
```

You are right when the first command prints `.env` (Git ignores it) and the second prints nothing (it has never been committed). Delete that `.env` file, then commit the rest.

## Check yourself

::::deep[Why does `DB_PASSWORD` have a default while `JWT_SECRET` has none?]
The default password opens only the practice database on your machine. A default JWT key would be on GitHub, and if the server ever used it, anybody could sign their own tokens.
::::

::::deep[What happens if you forget to set `DB_URL` on the server?]
The app uses the default and looks for a database at `localhost`. Usually it stops because it cannot connect, and the message says nothing about the variable you forgot.
::::

::::deep[Why not keep a second file, `application-server.properties`, with the real password in a private repo?]
Everyone with access to the repo can read the password, including tools and build machines. And changing it means changing the code and building again.
::::

## When an interviewer asks

:::interview[How do you manage settings and passwords for different environments?]{level=junior}
**I build the app once and pass in the values for each place as environment variables. Secrets never go into Git.**

The repo has only an `.env.example` with the names of the variables. The app checks its secrets at startup and refuses to run without them, so the mistake shows up during the deploy.
:::
