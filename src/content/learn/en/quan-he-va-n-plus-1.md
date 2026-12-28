---
title: Relationships and N+1
goal: Link expenses to categories, and notice when one request sends too many SQL statements.
minutes: 45
---

In stage 3, an expense pointed to its category through the foreign key `category_id`. Now the API has to return the category of each expense too. This part goes quickly and gives the right result the first time. The problem shows only in the log: listing 4 expenses sends 4 SQL statements to the database, and the number grows with the number of categories.

We will write it the simplest way first, then count the SQL statements and fix it.

## Create the category table and API

Create `V2__create_category.sql` next to `V1`. PostgreSQL does not create an index for a foreign key by itself, so we add one to find expenses by category quickly:

```sql file="src/main/resources/db/migration/V2__create_category.sql"
create table category (
    id   bigint generated always as identity primary key,
    name varchar(50) not null
);

-- Expenses written before this migration keep category_id = null.
alter table expense add column category_id bigint references category (id);

create index expense_category_id_idx on expense (category_id);
```

The package `category` has the three layers you know, controller, service and repository, plus an entity and two DTOs:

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

The method `existsByName` asks "is there a row with this name?". For a duplicate name, the service throws a new exception from `common`:

```java file="src/main/java/com/example/expenses/common/ConflictException.java"
package com.example.expenses.common;

public class ConflictException extends RuntimeException {

    public ConflictException(String message) {
        super(message);
    }
}
```

Add two methods to `ApiExceptionHandler`:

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

`409 Conflict` means the request is well formed but clashes with existing data. The second method covers the case where the database itself refuses, for example over a foreign key; in a log message, `{}` is replaced by the value that follows. Two requests at the same moment can still both get past the `existsByName` check and create two categories with the same name. The lesson Everyone sees only their own data stops that with a `unique` constraint.

## Link Expense to Category with @ManyToOne

In the table, an expense holds a number, `category_id`. In Java, it holds a reference to a `Category` object. The annotation `@ManyToOne` (many expenses to one category) tells Hibernate to convert between that number and that object. In `Expense`, add the field and its getter, and change the constructor and `update`:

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

Each of the two DTOs gains a field. `a ? b : c` means: if `a` is true take `b`, otherwise take `c`:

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

Send these in order to have some data. If your `id`s are different, use yours:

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

## Count the SQL in the log to detect N+1

Send `GET http://localhost:8080/api/expenses`. The answer is right, and the log has four statements:

```text
select e1_0.id,e1_0.amount,e1_0.category_id,e1_0.note,e1_0.spent_on from expense e1_0 where e1_0.amount>=? order by e1_0.spent_on desc,e1_0.id desc
select c1_0.id,c1_0.name from category c1_0 where c1_0.id=?
select c1_0.id,c1_0.name from category c1_0 where c1_0.id=?
select c1_0.id,c1_0.name from category c1_0 where c1_0.id=?
```

The first asks only the table `expense`, so Hibernate gets back the `category_id` numbers. By default `@ManyToOne` is EAGER, meaning the category object must be loaded together with the expense, so Hibernate sends one more statement for each category. The pho and the bun cha share a category, and during one unit of work with the database (a session) Hibernate remembers what it has read, so there are only three extra. With 50 categories there would be 50 extra.

When one statement for a list causes N more statements for related data, the problem is called N+1. On your machine there is little data, so the API is still fast and nothing warns you. Whenever you write an endpoint that returns a list, count the `org.hibernate.SQL` lines in the log.

## Switching to LAZY causes LazyInitializationException

The first fix many people think of is LAZY: do not fetch the category yet, and let Hibernate fetch it when the code reads it. Change this in `Expense`:

```java file="src/main/java/com/example/expenses/expense/Expense.java"
    @ManyToOne(fetch = FetchType.LAZY)
    private Category category;
```

Restart and send the request again. This time you get a `500`:

```text
org.hibernate.LazyInitializationException: Could not initialize proxy [com.example.expenses.category.Category#1] - no session
```

Hibernate put a stand-in object (a proxy) into `category`, one that knows only the `id`. The proxy asks the database for the name only when `ExpenseResponse.from` calls `getName()`, but the session was closed when the repository returned the list, so it fails.

## Fix N+1 with @EntityGraph

Search for `no session` online and you will be told to go back to EAGER or to set `open-in-view=true`, which keeps the session open until the request ends. Both make the error go away, but N+1 comes back. Keep LAZY so that you do not fetch data you do not need, and declare on this one query that it also needs `category`:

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

`@EntityGraph` tells Hibernate to fetch `category` in the same statement. The log is down to one, with a `LEFT JOIN` that keeps the expenses without a category:

```text
select e1_0.id,e1_0.amount,c1_0.id,c1_0.name,e1_0.note,e1_0.spent_on from expense e1_0 left join category c1_0 on c1_0.id=e1_0.category_id where e1_0.amount>=? order by e1_0.spent_on desc,e1_0.id desc
```

## Your turn

1. Go through the three versions: the default, LAZY, then `@EntityGraph`. After each one, request the list and count the SQL statements yourself.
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
