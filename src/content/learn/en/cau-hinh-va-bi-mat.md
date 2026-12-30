---
title: Settings and secrets
goal: Run the same build of the app in different places without changing code, and keep passwords out of Git.
minutes: 35
---

`application.properties` says the database is at `localhost` with the password `expenses`. On a server both must be different. If you edit the file and rebuild for each place, one day you forget to change it back: your machine writes to the real database, or the real password is on GitHub.

## Read environment variables in application.properties

**Build the app once and let each place pass in its own configuration through environment variables.**

Configuration means the values that change with the place. An environment variable is a name and a value that a program receives when it starts, like the `JWT_SECRET` you already use.

```properties
# The defaults match compose.yaml, so the app runs on your machine without any setup.
# On the server, compose.prod.yaml sets DB_URL, DB_USER and DB_PASSWORD.
spring.datasource.url=${DB_URL:jdbc:postgresql://localhost:5432/expenses}
spring.datasource.username=${DB_USER:expenses}
spring.datasource.password=${DB_PASSWORD:expenses}
```

`${DB_URL:...}` uses the variable `DB_URL` if it exists, otherwise the default after the first colon. You will create `compose.prod.yaml` in the Docker Compose lesson.

Try passing in a wrong password. On macOS, Linux:

```bash
DB_PASSWORD=wrong ./mvnw spring-boot:run
```

PowerShell:

```text
$env:DB_PASSWORD='wrong'
.\mvnw.cmd spring-boot:run
Remove-Item Env:DB_PASSWORD
```

The app ignores the default, uses the wrong password and stops:

```text
org.postgresql.util.PSQLException: FATAL: password authentication failed for user "expenses"
```

A variable only works in the terminal window where you set it. IntelliJ does not see it.

## Keep secrets out of Git with .env and .gitignore

**Secrets, such as the server password and `JWT_SECRET`, must never go into Git.**

| Value | In Git? | Why |
| --- | --- | --- |
| The password `expenses` | Yes | The database is open only to your machine and holds practice data |
| The server password | No | Whoever has it may get into the database |
| `JWT_SECRET` | No | Whoever has it can create login tokens |

On the server, secrets live in a file called `.env`. Git holds only a sample with the names, `.env.example`, in the root folder:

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

- Docker Compose reads `.env`. Spring Boot does not, so `./mvnw` never sees those variables.
- If you commit a secret, change it at once. Deleting it in a later commit is not enough, because Git history still has it.
- A new `JWT_SECRET` makes every token issued so far invalid, and everybody has to log in again.

## Override Spring settings by order of precedence

**When several sources set the same value, Spring uses the one with the higher precedence.**

The three you will meet most, highest first:

1. A command-line argument: `--server.port=8082`
2. An environment variable: `SERVER_PORT=8081`
3. `application.properties` inside the app

With the first two set together:

```text
Tomcat started on port 8082 (http) with context path '/'
```

An environment variable can override any line in `application.properties`. Its name has no dots, so `app.jwt.lifetime` becomes `APP_JWT_LIFETIME`.

## Check for a missing JWT_SECRET at startup

**If the variable is missing, the settings record receives the text `${JWT_SECRET}` itself, so check the value at startup.**

This Java code imitates how Spring replaces `${...}` with real values:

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

The app refuses to start only because of `@Size(min = 32)` in the record `JwtProperties`:

```text
Property: app.jwt.secret
Value: "${JWT_SECRET}"
Reason: size must be between 32 and 2147483647
```

| Checked with | When the variable is missing |
| --- | --- |
| `@NotNull` | The app still starts, because the text is not `null` |
| `@Size`, variable named `JWT_SECRET` | The app stops, because the text is only 13 characters long |
| `@Size`, variable named `EXPENSE_TRACKER_JWT_SIGNING_SECRET` | The app still starts, because the text is 37 characters long. Everybody who reads the code knows the key |

Anyone who administers the server, or may use Docker on it, can still read an environment variable.

## Your turn

1. Change the three `spring.datasource` lines as above. Start the app without any `DB_...` variable: it runs as before.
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

The repo has only an `.env.example` with the names of the variables. The app checks its secrets at startup and refuses to run without them, so the mistake shows up during the deploy (when the app is put on the server).
:::
