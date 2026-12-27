---
title: Relationships and N+1
goal: Link expenses to categories, and notice when one request sends too many SQL statements.
minutes: 45
---

Expenses need categories. On the database side you already have foreign keys. On the Java side there is a short way to declare the link, and it works the first time. But listing 4 expenses sends 4 SQL statements to the database, and that number grows with the data.

## In plain words

In the table, an expense holds a number, `category_id`. In Java, it holds a reference to a `Category` object. Hibernate translates between the number and the object.

**N+1** means the app sends one statement for a list, then N more for the things linked to it. It is like shopping for four items and going home after each one. No single trip takes long; the sum does.

## Try it

**Step 1: add the table.** Create `V2__create_category.sql` next to `V1`:

```sql file="src/main/resources/db/migration/V2__create_category.sql"
create table category (
    id   bigint generated always as identity primary key,
    name varchar(50) not null
);

-- Expenses written before this migration keep category_id = null.
alter table expense add column category_id bigint references category (id);

create index expense_category_id_idx on expense (category_id);
```

`create index` helps to find expenses by category. PostgreSQL does not create an index for a foreign key by itself.

**Step 2: create the package `category`** with the three layers you know:

```java file="src/main/java/com/example/expenses/category/Category.java"
package com.example.expenses.category;

// ...

@Entity
public class Category {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String name;

    protected Category() {
    }

    public Category(String name) {
        this.name = name;
    }

    public Long getId() {
        return id;
    }

    public String getName() {
        return name;
    }
}
```

```java file="src/main/java/com/example/expenses/category/CategoryRepository.java"
package com.example.expenses.category;

// ...

public interface CategoryRepository extends JpaRepository<Category, Long> {

    List<Category> findAllByOrderByName();

    boolean existsByName(String name);
}
```

```java file="src/main/java/com/example/expenses/category/CategoryRequest.java"
package com.example.expenses.category;

// ...

public record CategoryRequest(@NotBlank @Size(max = 50) String name) {
}
```

```java file="src/main/java/com/example/expenses/category/CategoryResponse.java"
package com.example.expenses.category;

public record CategoryResponse(Long id, String name) {

    public static CategoryResponse from(Category category) {
        return new CategoryResponse(category.getId(), category.getName());
    }
}
```

`existsByName` asks "is there a row with this name?".

```java file="src/main/java/com/example/expenses/category/CategoryService.java"
package com.example.expenses.category;

// ...

@Service
public class CategoryService {

    private final CategoryRepository categories;

    public CategoryService(CategoryRepository categories) {
        this.categories = categories;
    }

    public List<CategoryResponse> list() {
        return categories.findAllByOrderByName().stream()
                .map(CategoryResponse::from)
                .toList();
    }

    public CategoryResponse create(CategoryRequest request) {
        String name = request.name().strip();
        if (categories.existsByName(name)) {
            throw new ConflictException("You already have a category named " + name);
        }
        return CategoryResponse.from(categories.save(new Category(name)));
    }
}
```

```java file="src/main/java/com/example/expenses/category/CategoryController.java"
package com.example.expenses.category;

// ...

@RestController
@RequestMapping("/api/categories")
public class CategoryController {

    private final CategoryService categoryService;

    public CategoryController(CategoryService categoryService) {
        this.categoryService = categoryService;
    }

    @GetMapping
    public List<CategoryResponse> list() {
        return categoryService.list();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public CategoryResponse create(@Valid @RequestBody CategoryRequest request) {
        return categoryService.create(request);
    }
}
```

In `common`, create `ConflictException`, then add two methods to `ApiExceptionHandler`:

```java file="src/main/java/com/example/expenses/common/ConflictException.java"
package com.example.expenses.common;

public class ConflictException extends RuntimeException {

    public ConflictException(String message) {
        super(message);
    }
}
```

```java file="src/main/java/com/example/expenses/common/ApiExceptionHandler.java"
    @ExceptionHandler
    public ProblemDetail handleConflict(ConflictException e) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, e.getMessage());
    }

    // Two requests at the same moment can both pass a check in the service. The constraint in the database stops one.
    @ExceptionHandler
    public ProblemDetail handleBrokenConstraint(DataIntegrityViolationException e) {
        log.warn("The database refused a change: {}", e.getMostSpecificCause().getMessage());
        return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, "This change conflicts with existing data");
    }
```

`409 Conflict` means the request is well formed but clashes with existing data. The second method covers the case where the database itself refuses, for example over a foreign key. In a log message, `{}` is replaced by the value that follows. Two requests at the same moment can still both get past `existsByName`. The lesson Everyone sees only their own data adds a `unique` constraint to stop that.

**Step 3: link `Expense` to `Category`.** In `Expense`, add the field and its getter, and change the constructor and `update`:

```java file="src/main/java/com/example/expenses/expense/Expense.java"
    // null means "not in any category yet"
    @ManyToOne
    private Category category;

    // ...

    public Expense(Category category, LocalDate spentOn, String note, long amount) {
        this.category = category;
        this.spentOn = spentOn;
        this.note = note;
        this.amount = amount;
    }

    public void update(Category category, LocalDate spentOn, String note, long amount) {
        this.category = category;
        this.spentOn = spentOn;
        this.note = note;
        this.amount = amount;
    }

    public Category getCategory() {
        return category;
    }
```

`@ManyToOne` says that many expenses belong to one category. Hibernate reads it at startup and matches the field `category` with the column `category_id`.

Each of the two DTOs gains a field:

```java file="src/main/java/com/example/expenses/expense/ExpenseRequest.java"
package com.example.expenses.expense;

// ...

/** amount is a Long, not a long: only an object can be null, and null is how @NotNull sees a missing field. */
public record ExpenseRequest(
        @NotNull LocalDate spentOn,
        @NotBlank @Size(max = 200) String note,
        @NotNull @Positive Long amount,
        Long categoryId) {
}
```

```java file="src/main/java/com/example/expenses/expense/ExpenseResponse.java"
package com.example.expenses.expense;

// ...

public record ExpenseResponse(Long id, LocalDate spentOn, String note, long amount, CategoryResponse category) {

    public static ExpenseResponse from(Expense expense) {
        Category category = expense.getCategory();
        return new ExpenseResponse(
                expense.getId(),
                expense.getSpentOn(),
                expense.getNote(),
                expense.getAmount(),
                category == null ? null : CategoryResponse.from(category));
    }
}
```

`a ? b : c` means: if `a` is true take `b`, otherwise take `c`. So an expense without a category gets `null` here.

`ExpenseService` looks up the category before writing:

```java file="src/main/java/com/example/expenses/expense/ExpenseService.java"
    private final ExpenseRepository expenses;
    private final CategoryRepository categories;
    private final Clock clock;

    public ExpenseService(ExpenseRepository expenses, CategoryRepository categories, Clock clock) {
        this.expenses = expenses;
        this.categories = categories;
        this.clock = clock;
    }

    // ...

    public ExpenseResponse create(ExpenseRequest request) {
        rejectFutureDate(request.spentOn());
        Category category = findCategory(request.categoryId());
        Expense expense = new Expense(category, request.spentOn(), request.note(), request.amount());
        return ExpenseResponse.from(expenses.save(expense));
    }

    public ExpenseResponse update(Long id, ExpenseRequest request) {
        rejectFutureDate(request.spentOn());
        Expense expense = find(id);
        expense.update(findCategory(request.categoryId()), request.spentOn(), request.note(), request.amount());
        expenses.save(expense);
        return ExpenseResponse.from(expense);
    }

    // ...

    private Category findCategory(Long categoryId) {
        if (categoryId == null) {
            return null;
        }
        return categories.findById(categoryId)
                .orElseThrow(() -> new InvalidFieldException("categoryId", "is not one of your categories"));
    }
```

**Step 4: create data.** Send these in order. If your `id`s are different, use yours:

```http file="requests.http"
### Three categories: send it three times, changing the name to Transport, then Coffee
POST http://localhost:8080/api/categories
Content-Type: application/json

{"name": "Food"}

### Give the three existing expenses a category
PUT http://localhost:8080/api/expenses/1
Content-Type: application/json

{"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000, "categoryId": 1}

###
PUT http://localhost:8080/api/expenses/2
Content-Type: application/json

{"spentOn": "2026-12-21", "note": "Parking", "amount": 5000, "categoryId": 2}

###
PUT http://localhost:8080/api/expenses/4
Content-Type: application/json

{"spentOn": "2026-12-23", "note": "Iced milk coffee", "amount": 29000, "categoryId": 3}

### A fourth expense
POST http://localhost:8080/api/expenses
Content-Type: application/json

{"spentOn": "2026-12-24", "note": "Bun cha", "amount": 50000, "categoryId": 1}
```

## Inside the machine

Send `GET http://localhost:8080/api/expenses` and read the log. The answer is right, but there are **four** SQL statements:

```text
select e1_0.id,e1_0.amount,e1_0.category_id,e1_0.note,e1_0.spent_on from expense e1_0 where e1_0.amount>=? order by e1_0.spent_on desc,e1_0.id desc
select c1_0.id,c1_0.name from category c1_0 where c1_0.id=?
select c1_0.id,c1_0.name from category c1_0 where c1_0.id=?
select c1_0.id,c1_0.name from category c1_0 where c1_0.id=?
```

The first one asks only the table `expense`, so Hibernate gets back the `category_id` numbers. By default, `@ManyToOne` is **EAGER**: the linked object must be there at once. So Hibernate goes and asks for the categories one at a time.

There are four expenses but only three extra statements, because the pho and the bun cha share a category. During one conversation with the database, called a **session**, Hibernate remembers the objects it has read. So the count is 1 plus the number of **different** categories.

### Step 5: switch to LAZY

**LAZY** means: do not fetch it yet, wait until somebody reads it. Change this in `Expense`:

```java file="src/main/java/com/example/expenses/expense/Expense.java"
    @ManyToOne(fetch = FetchType.LAZY)
    private Category category;
```

Restart and send the request again. This time you get a `500`, and the log says:

```text
org.hibernate.LazyInitializationException: Could not initialize proxy [com.example.expenses.category.Category#1] - no session
```

Hibernate put a stand-in object (a **proxy**) into `category`, one that knows only the `id`. It asks the database when `ExpenseResponse.from` calls `getName()`. But the session was closed when the repository returned the list, so there is no way left to ask.

### Step 6: say what you need

LAZY is right about not fetching too much. Where you do need the category, say so in `ExpenseRepository`:

```java file="src/main/java/com/example/expenses/expense/ExpenseRepository.java"
package com.example.expenses.expense;

// ...

public interface ExpenseRepository extends JpaRepository<Expense, Long> {

    // @EntityGraph loads the category in the same query. Without it, reading the category later fails: no session is open any more.
    @EntityGraph(attributePaths = "category")
    List<Expense> findByAmountGreaterThanEqualOrderBySpentOnDescIdDesc(long minAmount);

    @Override
    @EntityGraph(attributePaths = "category")
    Optional<Expense> findById(Long id);
}
```

Spring Data reads `@EntityGraph` and tells Hibernate to fetch `category` in the same statement. Restart, send the request again, and the log has **one** statement:

```text
select e1_0.id,e1_0.amount,c1_0.id,c1_0.name,e1_0.note,e1_0.spent_on from expense e1_0 left join category c1_0 on c1_0.id=e1_0.category_id where e1_0.amount>=? order by e1_0.spent_on desc,e1_0.id desc
```

The `LEFT JOIN` keeps the expenses that have no category yet.

| Version | SQL statements | Result |
| --- | --- | --- |
| EAGER (default) | 4 | Right, slower with every category |
| LAZY | 1 | Error 500 |
| LAZY and `@EntityGraph` | 1 | Right |

## Common mistakes

**Curing `no session` by going back to EAGER**, or by setting `open-in-view=true`. The error disappears and N+1 quietly returns. With `open-in-view=true` the session stays open until the request ends, so reading the name of each category can send a statement again.

**Missing N+1 because your machine has little data.** Four statements finish in no time on your computer, and nothing reports an error. Count the `org.hibernate.SQL` lines whenever you write an endpoint that returns a list.

## Your turn

1. Do all six steps, and count the SQL statements for the list yourself after steps 4, 5 and 6.
2. Check the final answer:

```bash
curl http://localhost:8080/api/expenses
```

3. Send the category `Food` once more.
4. Add an expense with `"categoryId": 99`.

You got it right when each expense looks like this and the log has a single `select`:

```json
{"id":5,"spentOn":"2026-12-24","note":"Bun cha","amount":50000,"category":{"id":1,"name":"Food"}}
```

Sending `Food` again must return `409`. Category 99 must return `400` and name the field `categoryId`.

## Check yourself

::::deep[A list has 100 expenses in 8 categories, and `@ManyToOne` is left at its default. How many SQL statements?]
Nine: one for the list and eight for the eight categories. Within one session, each category is fetched only once.
::::

::::deep[Why is one JOIN usually faster than many small statements?]
Each statement is a round trip between the app and the database. When the database is on another machine, those round trips add up quickly.
::::

::::deep[Why does `ExpenseRequest` take a `categoryId` and not a whole category object?]
The client only has to say which category it is. Accepting the object raises an awkward question: if the name sent differs from the name stored, should it be changed?
::::

## When an interviewer asks

:::interview[What is the N+1 problem, and how do you find and fix it?]{level=junior}
**One SQL statement for a list triggers N more for related data. You find it by counting the SQL in the log, and fix it by fetching everything with one JOIN.**

With Spring Data JPA, keep the relationship LAZY and add `@EntityGraph` or `join fetch` to the query that needs the data. Switching to EAGER does not cure it, because a query for a list still triggers the extra statements one by one.
:::
