# Expense tracker API

A small, complete Spring Boot API: people register, log in, write down what they spend, group it into categories and see a
total for each month. Nobody can see the rows of anybody else. It is the project that stages 4 and 5 of
`src/data/learn.ts` build, so every lesson quotes its code from here.

Java 25, Spring Boot 4.2.1 (webmvc, validation, data-jpa, flyway, security, OAuth2 resource server, actuator),
PostgreSQL 19, Testcontainers 2. No Lombok and no MapStruct: records and constructors.

## Run it

You need JDK 25 and Docker.

```bash
docker compose up -d --wait                          # PostgreSQL on 127.0.0.1:5432
export JWT_SECRET="$(openssl rand -base64 48)"       # the app does not start without it
./mvnw spring-boot:run                               # http://localhost:8080
```

```bash
./mvnw verify        # 16 tests; Testcontainers starts its own postgres:19
```

| Request | What it does |
| --- | --- |
| `POST /api/auth/register`, `POST /api/auth/login` | make an account, get a token that lasts one hour |
| `GET /api/expenses?month=2026-12&categoryId=1&page=0&size=20` | list, newest first; every parameter is optional |
| `POST /api/expenses`, `GET` `PUT` `DELETE /api/expenses/{id}` | one expense |
| `GET` `POST /api/categories` | categories |
| `POST /api/categories/{id}/merge-into/{otherId}` | move all expenses, then delete the first category, in one transaction |
| `GET /api/reports/monthly?month=2026-12` | total for each category |

[docs/http-session.md](docs/http-session.md) holds 52 real requests and answers, mistakes included.
[docs/steps-session.md](docs/steps-session.md) holds the real answers of every lesson step.

## The lessons and their files

`steps/<lesson>/` holds only the files that the lesson adds or changes. `REMOVED` lists the files it deletes, and
`variants/` holds versions that are wrong on purpose. To get the whole project as it stands after a lesson:

```bash
steps/assemble.sh ba-lop /tmp/ba-lop
steps/assemble.sh transactional /tmp/crash 1-crash-without-transactional
```

After the last step, the code is the same as in the main project, apart from three things that stage 5 adds (actuator with
its open health path, settings read from the environment, and the test libraries) and the report, which the reader writes alone.

Paths below start at `src/main/java/com/example/expenses/` unless they say otherwise.

### Stage 4: the web and Spring Boot

| # | Lesson | Quote from | What is new |
| --- | --- | --- | --- |
| 1 | `web-chay-the-nao` | `docs/http-session.md`: "The app is alive", "A path that does not exist" | no code |
| 2 | `json-va-rest` | `docs/http-session.md`: "Expenses" | no code |
| 3 | `maven` | `steps/maven/`: `pom.xml`, `ExpenseReader.java`, `expenses.csv` | a project on its own with one library |
| 4 | `spring-boot-dau-tien` | `steps/spring-boot-dau-tien/`: `ExpensesApplication`, `HelloController`, `pom.xml` | the first endpoint |
| 5 | `nhan-du-lieu-tu-request` | `steps/nhan-du-lieu-tu-request/`: `expense/Expense` (a record), `expense/ExpenseController` | path, query and body; data in a map |
| 6 | `dependency-injection` | `steps/dependency-injection/`: `expense/ExpenseRepository`, `expense/ExpenseController` | the map moves to its own class |
| 7 | `ba-lop` | `steps/ba-lop/`: `expense/ExpenseService`, `common/TimeConfig` | a rule: no date in the future |
| 8 | `noi-postgresql` | `steps/noi-postgresql/`: `compose.yaml`, `table.sql`, `application.properties`, `expense/ExpenseRepository` | `JdbcClient`; the service does not change |
| 9 | `flyway` | `steps/flyway/`: `V1__create_expense.sql`, `pom.xml` | the table comes from a migration |
| 10 | `jpa-entity-va-repository` | `steps/jpa-entity-va-repository/`: `expense/Expense` (an entity), `expense/ExpenseRepository` (an interface) | `ddl-auto=validate` |
| 11 | `dto-va-validation` | `steps/dto-va-validation/`: `ExpenseRequest`, `ExpenseResponse`, `ExpenseController` | `@Valid` |
| 12 | `tra-loi-dung-chuan` | `steps/tra-loi-dung-chuan/`: `common/ApiExceptionHandler`, `common/NotFoundException`, `common/InvalidFieldException`, `ExpenseController` | ProblemDetail, 201, 204, 404, PUT |
| 13 | `quan-he-va-n-plus-1` | `steps/quan-he-va-n-plus-1/`: `V2__create_category.sql`, `category/*`, `Expense`, `ExpenseRepository`; variants `1-lazy-without-graph`, `2-eager` | `@ManyToOne`, `@EntityGraph` |
| 14 | `transactional` | `steps/transactional/`: `category/CategoryService#merge`, `ExpenseService#update`; three variants | all or nothing |
| 15 | `phan-trang` | `steps/phan-trang/`: `common/PageResponse`, `ExpenseRepository#search`, `ExpenseService#list`, `ExpenseController#list` | `Page`, a fixed order, a maximum size |
| 16 | `dang-ky-va-mat-khau` | `steps/dang-ky-va-mat-khau/`: `V3__create_app_user.sql`, `auth/AppUser`, `auth/AuthService#register`, `auth/SecurityConfig` | password hashes; every path still open |
| 17 | `dang-nhap-bang-jwt` | `steps/dang-nhap-bang-jwt/`: `auth/JwtProperties`, `auth/JwtConfig`, `auth/TokenService`, `auth/SecurityConfig`, `auth/AuthService#login` | every path locked except two |
| 18 | `du-lieu-cua-ai-nguoi-nay-xem` | `steps/du-lieu-cua-ai-nguoi-nay-xem/`: `V4__add_owner.sql`, `auth/CurrentUser`, `ExpenseRepository#findByIdAndOwnerId`, `ExpenseService#find` | 404 for the rows of others |
| 19 | `du-an-api-so-chi-tieu` | the main project; `report/*` is the new part | the report |

### Stage 5: tests, Docker and going live

| # | Lesson | Quote from |
| --- | --- | --- |
| 1 | `unit-test` | `src/test/.../expense/ExpenseServiceTest.java` (a fixed `Clock`), `expense/ExpenseService#rejectFutureDate` |
| 2 | `test-api` | `src/test/.../expense/ExpenseControllerTest.java` |
| 3 | `test-voi-database-that` | `src/test/.../TestcontainersConfiguration.java`, `ApiClient.java`, `ExpenseFlowTest.java`, `expense/ExpenseRepositoryTest.java` (counts queries), `category/CategoryMergeRollbackTest.java` |
| 4 | `log-va-tim-loi` | `common/ApiExceptionHandler#handleUnexpected`, the `log.info` line in `CategoryService#merge`, and the failed starts below |
| 5 | `cau-hinh-va-bi-mat` | `src/main/resources/application.properties`, `auth/JwtProperties`, `.env.example`, `.gitignore` |
| 6 | `docker-la-gi` | `compose.yaml` |
| 7 | `dockerfile-cho-spring-boot` | `Dockerfile`, `.dockerignore` |
| 8 | `docker-compose` | `compose.yaml`, then `compose.prod.yaml` |
| 9 | `github-actions` | `.github-example/workflows/ci.yml` (jobs `test` and `image`) |
| 10 | `thue-server-va-ssh` | nothing: the lesson sets up an empty Ubuntu server |
| 11 | `len-server-voi-https` | `Caddyfile`, `compose.prod.yaml`, `.env.example`, the `deploy` job of `ci.yml` |
| 12 | `sao-luu-va-khoi-phuc` | `scripts/backup.sh`, `scripts/restore.sh` |
| 13 | `lam-viec-voi-ai` | the list below: every item is something that looked right and was not |

## Mistakes that really happened here

Each of these was seen in a run, so a lesson can quote the message.

| Where | What happens |
| --- | --- |
| `application.properties` | When `JWT_SECRET` is not set, Spring does not complain about it. The secret becomes the text `${JWT_SECRET}`. Only `@Size(min = 32)` in `JwtProperties` stops the start: `Value: "${JWT_SECRET}"`, `Reason: size must be between 32 and 2147483647`. |
| `ExpenseRequest` | With `long amount`, a missing amount is a 400 that names no field: Jackson 3 refuses it (``Cannot map `null` into type `long` ``) before validation runs. With `Long` and `@NotNull`, the answer names the field. |
| Query with an optional date | `(:from is null or e.spentOn >= :from)` works while `from` is null and fails when it has a value: `could not determine data type of parameter $2`. The same pattern with a `Long` works. |
| Flyway | It refuses a database whose tables were made by hand: `Found non-empty schema(s) "public" but no schema history table`. |
| Entity as request body | `POST {"id": 1, ...}` changed row 1 instead of adding a row. |
| `save` on a changed category | `ExpenseResponse.from(expenses.save(expense))` outside a transaction saved the row and still answered 500 (`LazyInitializationException`): `save` returned a copy whose category was not loaded. |
| `LAZY` without `@EntityGraph` | With `open-in-view=false` this is an error (`no session`), not an N+1. Changing it to `EAGER` hides the error and brings the N+1: 4 queries for 3 expenses. |
| `@Modifying` without `@Transactional` | `No active transaction for update or delete query`. |
| `@WebMvcTest` | It does not load `SecurityConfig`. Without `@Import(SecurityConfig.class)` the tests are still green, but they test the default rules of Spring Boot, not ours. |
| BCrypt | At most 72 bytes, not 72 letters: 40 times "ậ" is already 120 bytes, so `AuthService` counts bytes. |
| Failed login on a protected path | The 401 has an empty body. The reason is in the `WWW-Authenticate` header. |
| `eclipse-temurin:25-jre-noble` | It has no `curl` and no `wget`, so the usual health check fails. `compose.prod.yaml` uses bash instead. |

## Try the production setup on your own machine

```bash
docker build -t expense-tracker:local .
cp .env.example .env     # then set SITE_ADDRESS=localhost, APP_IMAGE=expense-tracker:local, both secrets,
                         # HTTP_PORT=8081 and HTTPS_PORT=8443
docker compose -f compose.prod.yaml up -d --wait
curl -k https://localhost:8443/actuator/health       # -k: for localhost, Caddy signs the certificate itself
scripts/backup.sh
scripts/restore.sh backups/expenses-....dump         # into a new database, expenses_restore
```

`docker compose -f compose.prod.yaml down -v` removes everything again, data included.

## Left out on purpose

A limit on login attempts, refresh tokens, changing a password, renaming or deleting a category. The API works without them,
and they are good next exercises.
