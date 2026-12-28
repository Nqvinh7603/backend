---
title: "@Transactional"
goal: Turn several database operations in one Java method into a single action, and know when that silently fails.
minutes: 30
---

You want to merge the category "Coffee" into "Food". That is two jobs: move every expense to Food, then delete Coffee. If the app stops right after the first, the expenses have moved and an empty category is left behind. In the [Transactions](https://steelreed.com/en/learn/transaction/) lesson you fixed this with `BEGIN` and `COMMIT`. Now both jobs live in one Java method.

## In plain words

Putting **`@Transactional`** on a method asks Spring to do three things:

- Before the method runs: open a transaction.
- When the method finishes: `COMMIT`.
- When the method throws: `ROLLBACK`.

Without it, every call to a repository's `save` or `delete` is a transaction of its own, confirmed as soon as it is done.

## Try it

In the package `category`, create `MergeResponse.java`:

```java file="src/main/java/com/example/expenses/category/MergeResponse.java"
package com.example.expenses.category;

// ...

public record MergeResponse(CategoryResponse category, int movedExpenses) {
}
```

Add a query that moves expenses to `ExpenseRepository`:

```java file="src/main/java/com/example/expenses/expense/ExpenseRepository.java"
@Modifying
@Query("update Expense e set e.category = :target where e.category = :source")
int moveToCategory(Category source, Category target);
```

- `@Query`: at startup, Spring Data reads this text and uses it as the body of the method. It is **JPQL**, which looks like SQL but uses the names of your Java classes and fields. `:source` takes the value of the parameter with that name.
- `@Modifying`: tells Spring Data that the query changes data. The result is the number of rows changed.

In `CategoryService`, accept an `ExpenseRepository` in the constructor too, then write:

```java file="src/main/java/com/example/expenses/category/CategoryService.java"
private static final Logger log = LoggerFactory.getLogger(CategoryService.class);

private final CategoryRepository categories;
private final ExpenseRepository expenses;

public CategoryService(CategoryRepository categories, ExpenseRepository expenses) {
    this.categories = categories;
    this.expenses = expenses;
}

// ...

/** Moves every expense of one category into another, then deletes the empty one. Both happen, or neither. */
@Transactional
public MergeResponse merge(Long sourceId, Long targetId) {
    if (sourceId.equals(targetId)) {
        throw new InvalidFieldException("otherId", "must be a different category");
    }
    Category source = find(sourceId);
    Category target = find(targetId);
    int moved = expenses.moveToCategory(source, target);
    categories.delete(source);
    log.info("Merged category {} into {}, moved {} expenses", sourceId, targetId, moved);
    return new MergeResponse(CategoryResponse.from(target), moved);
}

private Category find(Long id) {
    return categories.findById(id)
            .orElseThrow(() -> new NotFoundException("Category " + id + " not found"));
}
```

Import `org.springframework.transaction.annotation.Transactional`. `Logger` and `LoggerFactory` come from `org.slf4j`.

Add to `CategoryController`:

```java file="src/main/java/com/example/expenses/category/CategoryController.java"
@PostMapping("/{id}/merge-into/{otherId}")
public MergeResponse merge(@PathVariable Long id, @PathVariable Long otherId) {
    return categoryService.merge(id, otherId);
}
```

The method that edits an expense in `ExpenseService` gets shorter too:

```java file="src/main/java/com/example/expenses/expense/ExpenseService.java"
// No save() here: inside a transaction, JPA notices the changed fields and writes them when it commits.
@Transactional
public ExpenseResponse update(Long id, ExpenseRequest request) {
    rejectFutureDate(request.spentOn());
    Expense expense = find(id);
    Category category = findCategory(request.categoryId());
    expense.update(category, request.spentOn(), request.note(), request.amount());
    return ExpenseResponse.from(expense);
}
```

## Inside the machine

An annotation is only a label. At startup, Spring sees that `CategoryService` has a method with this label, so it creates one more object that stands in front of it: a **proxy**, the same idea as the stand-in object from Hibernate in the last lesson. The controller receives the proxy, not the real object. Written by hand, it would look like this:

```java run
class CategoryService {
    void merge(boolean broken) {
        System.out.println("  move the expenses");
        if (broken) {
            throw new IllegalStateException("power cut");
        }
        System.out.println("  delete the empty category");
    }

    void mergeAll() {
        merge(false);
    }
}

class TransactionProxy extends CategoryService {
    private final CategoryService real = new CategoryService();

    @Override
    void merge(boolean broken) {
        System.out.println("BEGIN");
        try {
            real.merge(broken);
        } catch (RuntimeException e) {
            System.out.println("ROLLBACK");
            throw e;
        }
        System.out.println("COMMIT");
    }

    @Override
    void mergeAll() {
        real.mergeAll();
    }
}

public class Main {
    public static void main(String[] args) {
        CategoryService service = new TransactionProxy();
        service.merge(false);
        try {
            service.merge(true);
        } catch (IllegalStateException e) {
            System.out.println("The controller gets the error: " + e.getMessage());
        }
        service.mergeAll();
    }
}
```

```output
BEGIN
  move the expenses
  delete the empty category
COMMIT
BEGIN
  move the expenses
ROLLBACK
The controller gets the error: power cut
  move the expenses
  delete the empty category
```

The last call has no `BEGIN`. `mergeAll` is running inside the real object and calls its own `merge`, so the call never passes through the proxy.

This is the real log of one merge, shortened. To see it on your machine, add `logging.level.org.springframework.orm.jpa=debug` to `application.properties`:

```text
Creating new transaction with name [com.example.expenses.category.CategoryService.merge]
select c1_0.id,c1_0.name from category c1_0 where c1_0.id=?
select c1_0.id,c1_0.name from category c1_0 where c1_0.id=?
update expense e1_0 set category_id=? where e1_0.category_id=?
Initiating transaction commit
delete from category where id=?
```

The `delete` goes out **after** the line "Initiating transaction commit". Hibernate collects changes and deletions of entities and usually sends them just before `COMMIT`. At that moment it also compares every entity it loaded with the copy it took when loading, and sends an `UPDATE` where they differ. That is why `update` above needs no `save`.

Both repositories can share one transaction because Spring ties the database connection to the thread that is handling the request.

## Common mistakes

**Forgetting `@Transactional` when you write more than once.** Suppose the merge moved expenses one at a time with `save`, without the annotation:

```java
for (Expense expense : expenses.findByCategory(source)) {
    expense.moveTo(target);
    expenses.save(expense);
    moved++;
}
if (moved > 0) {
    throw new IllegalStateException("the power went out"); // between step 1 and step 2
}
categories.delete(source);
```

In a real run the coffee ended up in Food and the category Coffee was still there. Each `save` had already done its own `COMMIT`.

**Calling a `@Transactional` method from another method of the same class.** That is `mergeAll` above. Nothing reports an error. Put the annotation on the method that is called from outside, or move the other method to a different class.

**Assuming every error rolls back.** By default Spring rolls back only for `RuntimeException` and `Error`. For a checked exception such as `IOException` it still does a `COMMIT`. If you need something else, write `@Transactional(rollbackFor = Exception.class)`. If you `catch` an error yourself and ignore it, the proxy sees nothing and commits as well.

## Your turn

1. Add this to the end of `requests.http`. In the previous lesson, 3 was Coffee and 1 was Food. If your ids are different, use yours:

```http file="requests.http"
### Merge category 3 into category 1
POST http://localhost:8080/api/categories/3/merge-into/1

### Categories
GET http://localhost:8080/api/categories
```

2. Put this line between `moveToCategory` and `categories.delete`, comment out the lines after it in the method, and restart the app:

```java
throw new IllegalStateException("the power went out");
```

3. Send the merge request. You get a 500. Look at the expense again: it is **still in its old category**, although the `UPDATE` did run.
4. Put the code back, restart, and send it once more. The right answer looks like this:

```json
{"category":{"id":1,"name":"Food"},"movedExpenses":1}
```

On the command line: `curl -i -X POST http://localhost:8080/api/categories/3/merge-into/1` (PowerShell: `curl.exe`).

## Check yourself

::::deep[What happens if you remove `@Transactional` from the final `merge`?]
The request answers 500 and the log says `No active transaction for update or delete query`. A `@Modifying` query refuses to run without a transaction. This is a lucky mistake, because it shows up at once.
::::

::::deep[Why should you not send an email in the middle of a `@Transactional` method?]
`ROLLBACK` cannot take back an email. While you wait for the mail server, the transaction keeps its locks and a database connection, so other requests have to wait.
::::

::::deep[Why does `@Transactional` not work on a `private` method?]
The proxy is a subclass that overrides the method to slip the `BEGIN` in. A subclass cannot override a `private` method, so the annotation is ignored.
::::

## When an interviewer asks

:::interview[How does @Transactional work, and when does it have no effect?]{level=junior}
**Spring puts a proxy in front of the real object. The proxy opens a transaction, calls the method, then commits, or rolls back on a RuntimeException.**

A call that does not go through the proxy gets no transaction. The usual case is one method calling another in the same class. A checked exception does not roll back by default.
:::
