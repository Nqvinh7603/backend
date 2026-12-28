---
title: Settings and secrets
goal: Run the same build of the app in different places without changing code, and keep passwords out of Git.
minutes: 35
---

`application.properties` says the database is at `localhost` and the password is `expenses`. On a server the address is different, and the password must be too. You could edit the file and rebuild for each place, but forgetting to change it back just once causes a serious problem: either the app on your machine writes to the real database, or the real password is on GitHub.

Values that change with the place are called configuration. It is better to have one build of the app and let each place pass in its own configuration.

## Read environment variables in application.properties

You have passed a value into the app from outside before, with `JWT_SECRET`. That is an environment variable: a name and a value that a program receives when it is started. Do the same for the three `spring.datasource` lines:

```properties
# The defaults match compose.yaml, so the app runs on your machine without any setup.
# On the server, compose.prod.yaml sets DB_URL, DB_USER and DB_PASSWORD.
spring.datasource.url=${DB_URL:jdbc:postgresql://localhost:5432/expenses}
spring.datasource.username=${DB_USER:expenses}
spring.datasource.password=${DB_PASSWORD:expenses}
```

`${DB_URL:...}` means: use the variable `DB_URL` if it exists, otherwise use the default value written after the first colon. You will create the `compose.prod.yaml` mentioned in the comment in the Docker Compose lesson.

To make sure the app reads the environment variable, pass in a wrong password. On macOS, Linux:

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

It used your password `wrong` and ignored the default. Keep in mind that a variable set in one terminal window does not reach IntelliJ or another window.

## Keep secrets out of Git with .env and .gitignore

The password `expenses` may stay in the file, because the database port is open only to your machine and the data is for practice. The password on the server and `JWT_SECRET` must never go into Git. Anyone with the password may get into the database, and anyone with `JWT_SECRET` can create login tokens. A value that has to be kept private like this is called a secret.

On the server, the secrets will live in a file called `.env`. Whoever sets up the server has to know what to fill in, so Git keeps a sample with only the names. Create `.env.example` in the root folder:

```text
# Copy this file to .env on the server and fill in real values. Never commit .env.

# Make one with: openssl rand -hex 24
DB_PASSWORD=replace-me

# Make one with: openssl rand -base64 48
JWT_SECRET=replace-me
```

Then check that `.gitignore` has these two lines. The first tells Git to ignore `.env`, and the `!` in the second means "except this one":

```text
.env
!.env.example
```

It is Docker Compose that reads `.env`. Spring Boot does not, so putting one in the project folder and running `./mvnw` changes nothing.

If you ever commit a secret, change the secret at once. Deleting it in a later commit is not enough, because Git history still has it. A new `JWT_SECRET` makes every token issued so far invalid and everybody has to log in again.

## Override Spring settings by order of precedence

At startup, Spring collects settings from many sources. If several sources set the same value, Spring uses the one with the higher precedence. The three you will meet most, highest first:

1. A command-line argument: `--server.port=8082`
2. An environment variable: `SERVER_PORT=8081`
3. `application.properties` inside the app

Set both the command-line argument and the environment variable, and the app uses port 8082 from the command line:

```text
Tomcat started on port 8082 (http) with context path '/'
```

Environment variable names have no dots, so `app.jwt.lifetime` is written `APP_JWT_LIFETIME`. Any line in `application.properties` can be overridden by an environment variable this way.

## Check for a missing JWT_SECRET at startup

Once everything is collected, Spring replaces the `${...}` parts with real values. The Java code below imitates that step:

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

The last line shows what Spring Boot really does. When it fills a record such as `JwtProperties` and a variable has no value, it leaves the text `${JWT_SECRET}` as it is. With the variable missing, your app refuses to start only because of the `@Size(min = 32)` you wrote in that record:

```text
Property: app.jwt.secret
Value: "${JWT_SECRET}"
Reason: size must be between 32 and 2147483647
```

With only `@NotNull` the app would still start, because the text `${JWT_SECRET}` is not `null`. And `@Size` catches it partly by luck: `${JWT_SECRET}` is just 13 characters long. Name the variable `EXPENSE_TRACKER_JWT_SIGNING_SECRET` and the text is 37 characters long. The app then starts normally, with a key that everybody who reads the code knows.

An environment variable keeps the secret out of Git and out of the app file, but anyone who administers the server, or may use Docker on it, can still read it.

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
