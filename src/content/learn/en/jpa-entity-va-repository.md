---
title: JPA, entities and repositories
goal: Let Hibernate write the SQL for you, and know exactly which statements it sends.
minutes: 35
---

`ExpenseRepository` has four methods with hand-written SQL, so adding one column, `place`, means editing three statements. Those statements could be worked out from the class `Expense`, so the library Hibernate reads the class and generates the SQL.

## Turn the Expense class into an entity with @Entity

**An entity is a class matched with a table. When you add a field to the class, add a migration that creates the column.**

In `pom.xml`, replace `spring-boot-starter-jdbc` with the library below (it already includes the JDBC part) and click Sync:

```xml file="pom.xml"
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-data-jpa</artifactId>
        </dependency>
```

Add to `application.properties`:

```properties file="src/main/resources/application.properties"
# Flyway creates and changes the tables. Hibernate only checks that the entities match them.
spring.jpa.hibernate.ddl-auto=validate
spring.jpa.open-in-view=false
logging.level.org.hibernate.SQL=debug
```

| Line | Effect |
| --- | --- |
| `validate` | Compares classes with tables at startup and stops the app if they differ. Never use `create` with real data: it drops the tables and creates them again |
| `open-in-view=false` | Reading from the database has to finish in the service; the lesson on relationships and N+1 explains why |
| `SQL=debug` | Prints every SQL statement to the log |

Change `Expense` from a record to an ordinary class, because Hibernate creates an empty object first and fills in the fields afterwards, and a record's fields cannot be reassigned. For the `import`s, pick names that start with `jakarta.persistence`:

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

| Annotation | What it does |
| --- | --- |
| `@Entity` | Matches the class with the table `expense`, and `spentOn` with the column `spent_on` |
| `@Id` | Marks the primary key |
| `@GeneratedValue`, `IDENTITY` | The database generates the `id`, and Hibernate copies it back into the object |

Matching objects with tables like this is called ORM (object-relational mapping). If the table lacks the column `note`, `validate` stops the app at startup:

```text
Schema validation: missing column [note] in table [expense]
```

## Create a repository with JpaRepository, without writing SQL

**You only declare an interface. The basic methods come with `JpaRepository`, and Spring Data builds the other queries from the method names.**

Replace the class `ExpenseRepository` with this interface. `<Expense, Long>` gives the type of the entity and of its primary key:

```java file="src/main/java/com/example/expenses/expense/ExpenseRepository.java"
package com.example.expenses.expense;

// ...

/** Only an interface: Spring Data writes the class. save, findById and deleteById come from JpaRepository. */
public interface ExpenseRepository extends JpaRepository<Expense, Long> {

    // The method name is the query: where amount >= ? order by spent_on desc, id desc
    List<Expense> findByAmountGreaterThanEqualOrderBySpentOnDescIdDesc(long minAmount);
}
```

`save`, `findById` and `deleteById` are built in. The long name is read as: filter by `amount >= ?`, then sort by `spentOn` and `id`, both descending. In `ExpenseService`, change three methods:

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

Until now, `list` fetched the whole table and filtered it in Java. Now PostgreSQL does the filtering and sends back only the rows you need.

## See the SQL that Hibernate generates in the log

**`save` adds a row when the object has no `id` yet. When it has one, `save` looks that row up and changes it.**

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

`e1_0` is a short name Hibernate gives the table, and each `?` is a placeholder whose value is sent separately. Remember how `save` behaves, because it causes a bug at the start of the next lesson.

## Spring Data creates the repository object with Proxy

**At startup, Spring Data creates an object that implements your interface and passes every call on it to one shared method.**

The shared method uses the name of the method you called to decide what to do. Java has a built-in tool for this, called `Proxy`:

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

`newProxyInstance` takes a class loader (the part of Java that loads classes), the interfaces to implement, and the shared method. Here that is a lambda, which receives the object, the method called and the values passed to it. `Class<?>` means "a class of any type".

Spring Data also checks the method names against the entity's fields at startup. The typo `findByAmout…` compiles, but the app does not start:

```text
No property 'amout' found for type 'Expense'; Did you mean 'amount'
```

| Often mixed up | What it is |
| --- | --- |
| JPA | A Java specification that defines annotations such as `@Entity` |
| Hibernate | A library that implements the specification and generates the SQL |
| Spring Data JPA | Uses Hibernate underneath and creates the repositories for you |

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
Hibernate only writes the SQL for you; PostgreSQL still runs it. When something is slow or wrong, you have to read the statement in the log to find out why.
::::

## When an interviewer asks

:::interview[What is the difference between JPA, Hibernate and Spring Data JPA?]{level=junior}
**JPA is the specification, Hibernate is a library that implements it, and Spring Data JPA is a library that creates repositories on top of JPA.**

You mark entities with JPA annotations. Hibernate reads them, generates SQL and sends it through JDBC. Spring Data JPA creates repositories from interfaces, so you do not write methods such as `save` and `findById` yourself.
:::
