---
title: JPA, entities and repositories
goal: Let Hibernate write the SQL for you, and know exactly which statements it sends.
minutes: 35
---

`ExpenseRepository` has four methods, each with SQL written by hand. Adding a column means editing three statements. Adding a table for categories means writing nearly the same methods all over again. A library can do this repetitive part.

## In plain words

**ORM** (object-relational mapping) means matching classes with tables: one object for one row, one field for one column. A class matched this way is called an **entity**.

Three names usually appear together:

- **JPA**: the Java specification, made of annotations and interfaces.
- **Hibernate**: the library that implements the specification. It generates the SQL.
- **Spring Data JPA**: a layer on top that writes repositories for you to call.

## Try it

**Step 1.** In `pom.xml`, replace `spring-boot-starter-jdbc` with the library below. It already includes the JDBC part. Click Sync.

```xml file="pom.xml"
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-data-jpa</artifactId>
        </dependency>
```

**Step 2.** Add to `application.properties`:

```properties file="src/main/resources/application.properties"
# Flyway creates and changes the tables. Hibernate only checks that the entities match them.
spring.jpa.hibernate.ddl-auto=validate
spring.jpa.open-in-view=false
logging.level.org.hibernate.SQL=debug
```

- `validate`: at startup, Hibernate compares the entities with the tables and stops if they differ. Never use `create` with real data: it drops the tables and creates them again.
- `open-in-view=false`: work with the database ends in the service and does not stretch until the JSON is written. The lesson on relationships and N+1 shows why.
- The last line prints every SQL statement to the log. Keep it while you are learning.

**Step 3.** Turn `Expense` from a record into a class. Hibernate creates an empty object first and fills in the fields afterwards, and a record's fields cannot be filled in later. When IntelliJ suggests an `import`, pick the name that starts with `jakarta.persistence`.

```java file="src/main/java/com/example/expenses/expense/Expense.java"
package com.example.expenses.expense;

// ...

@Entity
public class Expense {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private LocalDate spentOn;

    private String note;

    // in đồng, which has no smaller unit, so a whole number is exact
    private long amount;

    protected Expense() {
        // JPA needs a constructor without parameters
    }

    public Expense(LocalDate spentOn, String note, long amount) {
        this.spentOn = spentOn;
        this.note = note;
        this.amount = amount;
    }

    public Long getId() {
        return id;
    }

    public LocalDate getSpentOn() {
        return spentOn;
    }

    public String getNote() {
        return note;
    }

    public long getAmount() {
        return amount;
    }
}
```

Hibernate reads all three annotations once, when the app starts:

| Annotation | What Hibernate does because of it |
| --- | --- |
| `@Entity` | Matches the class with the table `expense`, and `spentOn` with the column `spent_on` |
| `@Id` | Treats this field as the primary key |
| `@GeneratedValue(…IDENTITY)` | Leaves `id` out of the insert, lets the database generate it and copies it back into the object |

**Step 4.** Delete everything in the class `ExpenseRepository` and write an interface instead:

```java file="src/main/java/com/example/expenses/expense/ExpenseRepository.java"
package com.example.expenses.expense;

// ...

/** Only an interface: Spring Data writes the class. save, findById and deleteById come from JpaRepository. */
public interface ExpenseRepository extends JpaRepository<Expense, Long> {

    // The method name is the query: where amount >= ? order by spent_on desc, id desc
    List<Expense> findByAmountGreaterThanEqualOrderBySpentOnDescIdDesc(long minAmount);
}
```

`<Expense, Long>` gives the type of the entity and the type of its primary key.

**Step 5.** In `ExpenseService`, change three methods:

```java file="src/main/java/com/example/expenses/expense/ExpenseService.java"
    public List<Expense> list(long minAmount) {
        return expenses.findByAmountGreaterThanEqualOrderBySpentOnDescIdDesc(minAmount);
    }

    public Expense get(Long id) {
        return expenses.findById(id).orElse(null);
    }

    public Expense create(Expense expense) {
        if (expense.getSpentOn().isAfter(LocalDate.now(clock))) {
            throw new IllegalArgumentException("spentOn must not be in the future");
        }
        return expenses.save(expense);
    }
```

Until now, `list` fetched the whole table and filtered it in Java. Now PostgreSQL does the filtering, and only the rows you need cross the network.

## Inside the machine

This is the real SQL from the log, under the call that produced it:

```text
save(expense), id == null
    insert into expense (amount,note,spent_on) values (?,?,?)

findById(1)
    select e1_0.id,e1_0.amount,e1_0.note,e1_0.spent_on from expense e1_0 where e1_0.id=?

findByAmountGreaterThanEqualOrderBySpentOnDescIdDesc(20000)
    select e1_0.id,e1_0.amount,e1_0.note,e1_0.spent_on from expense e1_0
    where e1_0.amount>=? order by e1_0.spent_on desc,e1_0.id desc

deleteById(2)
    select e1_0.id,e1_0.amount,e1_0.note,e1_0.spent_on from expense e1_0 where e1_0.id=?
    delete from expense where id=?

save(expense), id == 1
    select e1_0.id,e1_0.amount,e1_0.note,e1_0.spent_on from expense e1_0 where e1_0.id=?
    update expense set amount=?,note=?,spent_on=? where id=?
```

`e1_0` is a short name Hibernate gives the table. Each `?` is a gap whose value is sent separately, as in the PostgreSQL lesson. `deleteById` reads the row before deleting it.

The two `save` calls do two different things. If the object has no `id` yet, `save` adds a row. If it has one, `save` looks that row up and changes it.

### Where an interface gets its code from

At startup, Spring Data creates an object that implements your interface. Every call lands in one shared method, which uses the **name of the method** to decide what to do. Java ships with a tool for this, called `Proxy`. A miniature version:

```java run
import java.lang.reflect.Proxy;

interface MiniRepository {
    String findByAmount(Object value);
    String findByNote(Object value);
}

public class Main {
    public static void main(String[] args) {
        MiniRepository repository = (MiniRepository) Proxy.newProxyInstance(
                MiniRepository.class.getClassLoader(),
                new Class<?>[] {MiniRepository.class},
                (self, method, values) -> {
                    String column = method.getName().substring("findBy".length()).toLowerCase();
                    return "where " + column + " = ?   value: " + values[0];
                });
        System.out.println(repository.findByAmount(45000));
        System.out.println(repository.findByNote("Pho bo"));
    }
}
```

```output
where amount = ?   value: 45000
where note = ?   value: Pho bo
```

`newProxyInstance` takes three things: a class loader (the part of Java that loads classes), the interfaces to implement, and the shared method, here a lambda. `Class<?>` means "a class of any type". The lambda receives the object, the method that was called and the values passed to it.

Nobody wrote a class for `MiniRepository`, and still you can call it. Spring Data is more careful: it reads the method names once, at startup, and checks them against the fields of the entity.

## Common mistakes

**A misspelled field in a method name.** `findByAmout…` compiles, but the app does not start:

```text
No property 'amout' found for type 'Expense'; Did you mean 'amount'
```

**Changing the entity and forgetting the migration.** You add a field to the class, but the table has no such column. Thanks to `validate`, the app stops at once. This is what you see when the table lacks the column `note`:

```text
Schema validation: missing column [note] in table [expense]
```

A new field always comes with a new migration file.

## Your turn

1. Start the database and the app, then send these in order:

```http file="requests.http"
### First expense
POST http://localhost:8080/api/expenses
Content-Type: application/json

{"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000}

### Second expense
POST http://localhost:8080/api/expenses
Content-Type: application/json

{"spentOn": "2026-12-21", "note": "Parking", "amount": 5000}

### 20,000 đồng or more
GET http://localhost:8080/api/expenses?minAmount=20000
```

2. The last request also works with curl:

```bash
curl "http://localhost:8080/api/expenses?minAmount=20000"
```

3. After each request, find the `org.hibernate.SQL` lines in the log and compare them with the list above.

You got it right when the log has two `insert`s and one `select`, and the last request returns:

```json
[{"spentOn":"2026-12-20","note":"Pho bo","amount":45000,"id":1}]
```

`id` now comes last. The order of fields in JSON has no meaning.

## Check yourself

::::deep[Why does an entity need a constructor without parameters?]
Hibernate creates an empty object first and then fills in each column. Without that constructor, reading data fails with `No default constructor for entity`.
::::

::::deep[Why is filtering by `minAmount` in SQL better than filtering in Java?]
Filtering in Java sends the whole table over the network and into memory. If the table has a million rows and you need ten, nearly all of that is wasted.
::::

::::deep[With Hibernate in place, why do you still need to know SQL?]
Hibernate only does the typing; PostgreSQL still runs SQL. When something is slow or wrong, you have to read the statement in the log to find out why.
::::

## When an interviewer asks

:::interview[What is the difference between JPA, Hibernate and Spring Data JPA?]{level=junior}
**JPA is the specification, Hibernate is a library that implements it, and Spring Data JPA is a convenient layer on top.**

You mark entities with JPA annotations. Hibernate reads them, generates SQL and sends it through JDBC. Spring Data JPA creates repositories from interfaces, so you do not write methods such as `save` and `findById` yourself.
:::
