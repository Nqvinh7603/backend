# Every lesson step, run for real

Recorded by `docs/record-steps-session.sh`. Each answer is the status code and the body on one line.

## maven

```text
$ ./mvnw -q compile exec:java -Dexec.mainClass=com.example.expenses.ExpenseReader
Pho bo, large: 60000
Parking: 5000
Total: 65000
```

```text
$ ./mvnw dependency:tree
com.example:expense-reader:jar:1.0
\- org.apache.commons:commons-csv:jar:1.14.1:compile
   +- commons-io:commons-io:jar:2.20.0:compile
   \- commons-codec:commons-codec:jar:1.19.0:compile
```

## spring-boot-dau-tien

```text
$ GET /hello

200
Hello from the expense tracker
```

```text
$ GET /nothing

404
{"timestamp":"2026-12-27T14:13:47.105Z","status":404,"error":"Not Found","path":"/nothing"}
```

```text
INFO 77561 --- [expenses] [           main] o.s.boot.tomcat.TomcatWebServer          : Tomcat started on port 8080 (http) with context path '/'
INFO 77561 --- [expenses] [           main] c.example.expenses.ExpensesApplication   : Started ExpensesApplication in 0.65 seconds (process running for 0.813)
```

## nhan-du-lieu-tu-request

```text
$ GET /api/expenses

200
[]
```

```text
$ POST /api/expenses
{"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000}

200
{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000}
```

```text
$ POST /api/expenses
{"spentOn": "2026-12-21", "note": "Parking", "amount": 5000}

200
{"id":2,"spentOn":"2026-12-21","note":"Parking","amount":5000}
```

```text
$ GET /api/expenses/1

200
{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000}
```

```text
$ GET /api/expenses?minAmount=20000

200
[{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000}]
```

```text
$ GET /api/expenses?minAmount=abc

400
{"timestamp":"2026-12-27T14:13:50.223Z","status":400,"error":"Bad Request","path":"/api/expenses"}
```

```text
$ DELETE /api/expenses/2

200
```

An expense that does not exist: 200 and an empty body. The lesson `tra-loi-dung-chuan` fixes this.

```text
$ GET /api/expenses/99

200
```

A field is missing. `long` cannot be null, so Jackson refuses it.

```text
$ POST /api/expenses
{"spentOn": "2026-12-20", "note": "Pho bo"}

400
{"timestamp":"2026-12-27T14:13:50.256Z","status":400,"error":"Bad Request","path":"/api/expenses"}
```

```text
WARN 77967 --- [expenses] [nio-8080-exec-5] .w.s.m.s.DefaultHandlerExceptionResolver : Resolved [org.springframework.http.converter.HttpMessageNotReadableException: JSON parse error: Cannot map `null` into type `long` (set `DeserializationFeature.FAIL_ON_NULL_
```

## dependency-injection

```text
$ POST /api/expenses
{"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000}

200
{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000}
```

```text
$ GET /api/expenses

200
[{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000}]
```

## ba-lop

```text
$ POST /api/expenses
{"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000}

200
{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000}
```

```text
$ GET /api/expenses

200
[{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000}]
```

The rule of the service works, but the client sees a 500. The lesson `tra-loi-dung-chuan` fixes this.

```text
$ POST /api/expenses
{"spentOn": "2099-01-01", "note": "Pho bo", "amount": 45000}

500
{"timestamp":"2026-12-27T14:13:55.780Z","status":500,"error":"Internal Server Error","path":"/api/expenses"}
```

## noi-postgresql

The table does not exist yet:

```text
$ GET /api/expenses

500
{"timestamp":"2026-12-27T14:13:58.617Z","status":500,"error":"Internal Server Error","path":"/api/expenses"}
```

```text
org.postgresql.util.PSQLException: ERROR: relation "expense" does not exist
```

After `docker compose exec -T db psql -U expenses -d expenses < table.sql`:

```text
$ POST /api/expenses
{"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000}

200
{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000}
```

```text
$ GET /api/expenses

200
[{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000}]
```

After stopping and starting the app, the row is still there:

```text
$ GET /api/expenses

200
[{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000}]
```

## flyway

The table from the previous lesson was made by hand, so Flyway refuses to start:

```text
Caused by: org.flywaydb.core.api.FlywayException: Found non-empty schema(s) "public" but no schema history table. Use baseline() or set baselineOnMigrate to true to initialize the schema history table.
```

After emptying the database (`docker compose down -v`, then `docker compose up -d --wait`):

```text
INFO 79482 --- [expenses] [           main] o.f.core.internal.command.DbMigrate      : Migrating schema "public" to version "1 - create expense"
INFO 79482 --- [expenses] [           main] o.f.core.internal.command.DbMigrate      : Successfully applied 1 migration to schema "public", now at version v1 (execution time 00:00.007s)
```

```text
$ POST /api/expenses
{"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000}

200
{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000}
```

```text
$ select version, description, success from flyway_schema_history
 version |  description   | success 
---------+----------------+---------
 1       | create expense | t
(1 row)

```

## jpa-entity-va-repository

```text
$ GET /api/expenses?minAmount=20000

200
[{"spentOn":"2026-12-20","note":"Pho bo","amount":45000,"id":1}]
```

```text
DEBUG 79666 --- [expenses] [nio-8080-exec-2] org.hibernate.SQL                        : select e1_0.id,e1_0.amount,e1_0.note,e1_0.spent_on from expense e1_0 where e1_0.amount>=? order by e1_0.spent_on desc,e1_0.id desc
```

```text
$ POST /api/expenses
{"spentOn": "2026-12-21", "note": "Parking", "amount": 5000}

200
{"spentOn":"2026-12-21","note":"Parking","amount":5000,"id":2}
```

The entity is also the request body, so a client can send an id and change a row that already exists:

```text
$ POST /api/expenses
{"id": 1, "spentOn": "2026-12-20", "note": "Changed by a POST", "amount": 1}

200
{"spentOn":"2026-12-20","note":"Changed by a POST","amount":1,"id":1}
```

```text
$ GET /api/expenses

200
[{"spentOn":"2026-12-21","note":"Parking","amount":5000,"id":2},{"spentOn":"2026-12-20","note":"Changed by a POST","amount":1,"id":1}]
```

## dto-va-validation

```text
$ POST /api/expenses
{"id": 1, "spentOn": "2026-12-22", "note": "Bun cha", "amount": 50000}

200
{"id":3,"spentOn":"2026-12-22","note":"Bun cha","amount":50000}
```

Invalid input is refused, but the answer does not say which field is wrong. The next lesson fixes this.

```text
$ POST /api/expenses
{"spentOn": "2026-12-20", "note": " ", "amount": -5}

400
{"timestamp":"2026-12-27T14:14:15.713Z","status":400,"error":"Bad Request","path":"/api/expenses"}
```

## tra-loi-dung-chuan

```text
$ POST /api/expenses
{"spentOn": "2026-12-20", "note": " ", "amount": -5}

400
{"detail":"Some fields are not valid","status":400,"title":"Bad Request","errors":[{"field":"amount","message":"must be greater than 0"},{"field":"note","message":"must not be blank"}]}
```

```text
$ POST /api/expenses
{"spentOn": "2099-01-01", "note": "Pho bo", "amount": 45000}

400
{"detail":"Some fields are not valid","status":400,"title":"Bad Request","errors":[{"field":"spentOn","message":"must not be in the future"}]}
```

```text
$ GET /api/expenses/99

404
{"detail":"Expense 99 not found","status":404,"title":"Not Found"}
```

```text
$ PUT /api/expenses/1
{"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000}

200
{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000}
```

```text
$ DELETE /api/expenses/3

204
```

## quan-he-va-n-plus-1

```text
$ POST /api/categories
{"name": "Food"}

201
{"id":1,"name":"Food"}
```

```text
$ POST /api/categories
{"name": "Coffee"}

201
{"id":2,"name":"Coffee"}
```

```text
$ POST /api/categories
{"name": "Transport"}

201
{"id":3,"name":"Transport"}
```

```text
$ PUT /api/expenses/1
{"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000, "categoryId": 1}

200
{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000,"category":{"id":1,"name":"Food"}}
```

```text
$ PUT /api/expenses/2
{"spentOn": "2026-12-21", "note": "Parking", "amount": 5000, "categoryId": 3}

200
{"id":2,"spentOn":"2026-12-21","note":"Parking","amount":5000,"category":{"id":3,"name":"Transport"}}
```

```text
$ POST /api/expenses
{"spentOn": "2026-12-22", "note": "Ca phe sua da", "amount": 29000, "categoryId": 2}

201
{"id":4,"spentOn":"2026-12-22","note":"Ca phe sua da","amount":29000,"category":{"id":2,"name":"Coffee"}}
```

```text
$ GET /api/expenses

200
[{"id":4,"spentOn":"2026-12-22","note":"Ca phe sua da","amount":29000,"category":{"id":2,"name":"Coffee"}},{"id":2,"spentOn":"2026-12-21","note":"Parking","amount":5000,"category":{"id":3,"name":"Transport"}},{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000,"category":{"id":1,"name":"Food"}}]
```

One query for three expenses and their categories:

```text
DEBUG 80681 --- [expenses] [nio-8080-exec-3] org.hibernate.SQL                        : select e1_0.id,e1_0.amount,c1_0.id,c1_0.name,e1_0.note,e1_0.spent_on from expense e1_0 left join category c1_0 on c1_0.id=e1_0.category_id where e1_0.amount>=? order by e1_0.spent_on desc,e1_0.id desc
```

**Variant 1-lazy-without-graph**: the category is loaded late, after the session has closed.

```text
$ GET /api/expenses

500
{"detail":"Something went wrong on our side","status":500,"title":"Internal Server Error"}
```

```text
org.hibernate.LazyInitializationException: Could not initialize proxy [com.example.expenses.category.Category#2] - no session
```

**Variant 2-eager**: no error, but one query for the list and one more for every category.

```text
$ GET /api/expenses

200
[{"id":4,"spentOn":"2026-12-22","note":"Ca phe sua da","amount":29000,"category":{"id":2,"name":"Coffee"}},{"id":2,"spentOn":"2026-12-21","note":"Parking","amount":5000,"category":{"id":3,"name":"Transport"}},{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000,"category":{"id":1,"name":"Food"}}]
```

```text
DEBUG 81219 --- [expenses] [nio-8080-exec-1] org.hibernate.SQL                        : select e1_0.id,e1_0.amount,e1_0.category_id,e1_0.note,e1_0.spent_on from expense e1_0 where e1_0.amount>=? order by e1_0.spent_on de
DEBUG 81219 --- [expenses] [nio-8080-exec-1] org.hibernate.SQL                        : select c1_0.id,c1_0.name from category c1_0 where c1_0.id=?
DEBUG 81219 --- [expenses] [nio-8080-exec-1] org.hibernate.SQL                        : select c1_0.id,c1_0.name from category c1_0 where c1_0.id=?
DEBUG 81219 --- [expenses] [nio-8080-exec-1] org.hibernate.SQL                        : select c1_0.id,c1_0.name from category c1_0 where c1_0.id=?
```

## transactional

**Variant 1-crash-without-transactional**: merge Coffee (2) into Food (1), and crash between the two steps.

```text
$ POST /api/categories/2/merge-into/1

500
{"detail":"Something went wrong on our side","status":500,"title":"Internal Server Error"}
```

Half of the work stayed: the coffee is in Food, and the category Coffee is still there.

```text
$ GET /api/expenses/4

200
{"id":4,"spentOn":"2026-12-22","note":"Ca phe sua da","amount":29000,"category":{"id":1,"name":"Food"}}
```

```text
$ GET /api/categories

200
[{"id":2,"name":"Coffee"},{"id":1,"name":"Food"},{"id":3,"name":"Transport"}]
```

```text
$ PUT /api/expenses/4
{"spentOn": "2026-12-22", "note": "Ca phe sua da", "amount": 29000, "categoryId": 2}

200
{"id":4,"spentOn":"2026-12-22","note":"Ca phe sua da","amount":29000,"category":{"id":2,"name":"Coffee"}}
```

**Variant 2-crash-with-transactional**: the same crash, with `@Transactional` on `merge`.

```text
$ POST /api/categories/2/merge-into/1

500
{"detail":"Something went wrong on our side","status":500,"title":"Internal Server Error"}
```

Nothing changed: the coffee is still in Coffee.

```text
$ GET /api/expenses/4

200
{"id":4,"spentOn":"2026-12-22","note":"Ca phe sua da","amount":29000,"category":{"id":2,"name":"Coffee"}}
```

**Variant 3-modifying-without-transactional**: a `@Modifying` query refuses to run without a transaction.

```text
$ POST /api/categories/2/merge-into/1

500
{"detail":"Something went wrong on our side","status":500,"title":"Internal Server Error"}
```

```text
Caused by: jakarta.persistence.TransactionRequiredException: No active transaction for update or delete query
```

**The right version**:

```text
$ PUT /api/expenses/4
{"spentOn": "2026-12-22", "note": "Ca phe sua da, no ice", "amount": 29000, "categoryId": 2}

200
{"id":4,"spentOn":"2026-12-22","note":"Ca phe sua da, no ice","amount":29000,"category":{"id":2,"name":"Coffee"}}
```

```text
$ POST /api/categories/2/merge-into/1

200
{"category":{"id":1,"name":"Food"},"movedExpenses":1}
```

```text
$ GET /api/expenses/4

200
{"id":4,"spentOn":"2026-12-22","note":"Ca phe sua da, no ice","amount":29000,"category":{"id":1,"name":"Food"}}
```

```text
$ GET /api/categories

200
[{"id":1,"name":"Food"},{"id":3,"name":"Transport"}]
```

## phan-trang

```text
$ GET /api/expenses?page=0&size=2

200
{"items":[{"id":4,"spentOn":"2026-12-22","note":"Ca phe sua da, no ice","amount":29000,"category":{"id":1,"name":"Food"}},{"id":2,"spentOn":"2026-12-21","note":"Parking","amount":5000,"category":{"id":3,"name":"Transport"}}],"page":0,"size":2,"totalItems":3,"totalPages":2}
```

```text
DEBUG 82759 --- [expenses] [nio-8080-exec-1] org.hibernate.SQL                        : select e1_0.id,e1_0.amount,c1_0.id,c1_0.name,e1_0.note,e1_0.spent_on from expense e1_0 left join category c1_0 on c1_0.id=e1_0.category_id where e1_0.spent_on>=? and e1_0.spent_on<? and (? is null or e1_0.category_id=?) order by e1_0.spent_on desc,e1_0.id desc fetch first ? rows only
DEBUG 82759 --- [expenses] [nio-8080-exec-1] org.hibernate.SQL                        : select count(e1_0.id) from expense e1_0 where e1_0.spent_on>=? and e1_0.spent_on<? and (? is null or e1_0.category_id=?)
```

```text
$ GET /api/expenses?page=1&size=2

200
{"items":[{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000,"category":{"id":1,"name":"Food"}}],"page":1,"size":2,"totalItems":3,"totalPages":2}
```

```text
$ GET /api/expenses?month=2026-12&categoryId=1

200
{"items":[{"id":4,"spentOn":"2026-12-22","note":"Ca phe sua da, no ice","amount":29000,"category":{"id":1,"name":"Food"}},{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000,"category":{"id":1,"name":"Food"}}],"page":0,"size":20,"totalItems":2,"totalPages":1}
```

```text
$ GET /api/expenses?size=1000

400
{"detail":"Some fields are not valid","status":400,"title":"Bad Request","errors":[{"field":"size","message":"must be less than or equal to 100"}]}
```

## dang-ky-va-mat-khau

```text
$ POST /api/auth/register
{"email": "lan@example.com", "password": "correct horse battery"}

201
{"id":1,"email":"lan@example.com"}
```

```text
$ select email, left(password_hash, 20) from app_user
lan@example.com|{bcrypt}$2a$10$0HU52
```

```text
$ POST /api/auth/register
{"email": "Lan@example.com", "password": "correct horse battery"}

409
{"detail":"This email is already registered","status":409,"title":"Conflict"}
```

```text
$ GET /api/expenses/1

200
{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000,"category":{"id":1,"name":"Food"}}
```

## dang-nhap-bang-jwt

```text
$ GET /api/expenses/1

401
```

```text
$ POST /api/auth/login
{"email": "lan@example.com", "password": "correct horse battery"}

200
{"token":"<token>","expiresAt":"2026-12-27T15:15:30Z"}
```

The middle part of the token, decoded:

```json
{"exp":1798384530,"sub":"1","iat":1798380930}
```

With the token of Lan:

```text
$ GET /api/expenses/1

200
{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000,"category":{"id":1,"name":"Food"}}
```

```text
$ POST /api/auth/register
{"email": "minh@example.com", "password": "correct horse battery"}

201
{"id":2,"email":"minh@example.com"}
```

With the token of Minh. Signed in, but this is the expense of Lan. The next lesson fixes this.

```text
$ GET /api/expenses/1

200
{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000,"category":{"id":1,"name":"Food"}}
```

## du-lieu-cua-ai-nguoi-nay-xem

The migration gave the old rows to the first user, Lan. Minh asks for one of them:

```text
$ GET /api/expenses/1

404
{"detail":"Expense 1 not found","status":404,"title":"Not Found"}
```

```text
$ GET /api/expenses

200
{"items":[],"page":0,"size":20,"totalItems":0,"totalPages":0}
```

Lan asks for the same one:

```text
$ GET /api/expenses/1

200
{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000,"category":{"id":1,"name":"Food"}}
```
