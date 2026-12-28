---
title: "@Transactional"
goal: Turn several database operations in one Java method into a single action, and know when that silently fails.
minutes: 30
---

You have two categories, Coffee and Food, and want to merge Coffee into Food. That takes two steps: move every expense to Food, then delete Coffee. The most obvious way to write it is a loop. The code below throws between the two steps on purpose, to simulate the server losing power halfway:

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

In a real run the expenses had moved to Food, but the empty category Coffee had not been deleted. The reason is that every call to a repository's `save` or `delete` is a transaction of its own, committed as soon as it is done. In the [Transactions](https://steelreed.com/en/learn/transaction/) lesson you grouped several SQL statements with `BEGIN` and `COMMIT`. In Java, Spring sends those two commands for you when a method has the `@Transactional` annotation.

## Using @Transactional to put both steps in one transaction

Create `MergeResponse.java` in the package `category`:

```java file="src/main/java/com/example/expenses/category/MergeResponse.java"
package com.example.expenses.category;

// ...

public record MergeResponse(CategoryResponse category, int movedExpenses) {
}
```

Rather than move expenses one at a time, write one statement that moves them all, in `ExpenseRepository`:

```java file="src/main/java/com/example/expenses/expense/ExpenseRepository.java"
@Modifying
@Query("update Expense e set e.category = :target where e.category = :source")
int moveToCategory(Category source, Category target);
```

The text in `@Query` is JPQL, which looks like SQL but uses the names of your Java classes and fields; `:source` takes the value of the parameter with that name. `@Modifying` says that the statement changes data, and the result is the number of rows changed.

`CategoryService` takes an `ExpenseRepository` in its constructor too. For the imports, pick `org.springframework.transaction.annotation.Transactional`, and take `Logger` and `LoggerFactory` from `org.slf4j`:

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

`@Transactional` tells Spring to open a transaction before the method runs, `COMMIT` when it finishes and `ROLLBACK` when it throws. Both repositories can share one transaction, because Spring ties the database connection to the thread that is handling the request.

Add the path to `CategoryController`:

```java file="src/main/java/com/example/expenses/category/CategoryController.java"
@PostMapping("/{id}/merge-into/{otherId}")
public MergeResponse merge(@PathVariable Long id, @PathVariable Long otherId) {
    return categoryService.merge(id, otherId);
}
```

## @Transactional works through a proxy, so internal calls skip it

An annotation is only a marker and cannot open a transaction by itself. At startup, Spring sees that `CategoryService` has a method marked `@Transactional`, so it creates one more object that wraps the real one, called a proxy, and gives the proxy to the controller. Written by hand, a proxy would look like this:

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

The last two lines come from `mergeAll`, and there is no `BEGIN`. The proxy forwards the call to the real object, and there `mergeAll` calls `merge` on that same object, so this call to `merge` does not go through the proxy.

This is the most common case where `@Transactional` has no effect, and Spring reports no error. To fix it, put `@Transactional` on the method that other classes call (here `mergeAll`), or move `merge` to a different class.

## @Transactional rolls back on RuntimeException and Error

In the code above the proxy catches only `RuntimeException`. The real Spring is close to that: by default it rolls back for `RuntimeException` and `Error`. For a checked exception (the kind Java forces you to `catch` or declare with `throws`) such as `IOException`, it still does a `COMMIT`. To roll back on those too, write `@Transactional(rollbackFor = Exception.class)`.

And if you `catch` an error inside the method and ignore it, the proxy sees nothing wrong and commits as well.

## Hibernate updates changed entities through dirty checking

Here is the log of one real merge, shortened. To see it on your machine, add `logging.level.org.springframework.orm.jpa=debug` to `application.properties`:

```text
Creating new transaction with name [com.example.expenses.category.CategoryService.merge]
select c1_0.id,c1_0.name from category c1_0 where c1_0.id=?
select c1_0.id,c1_0.name from category c1_0 where c1_0.id=?
update expense e1_0 set category_id=? where e1_0.category_id=?
Initiating transaction commit
delete from category where id=?
```

The `delete` goes out after the line "Initiating transaction commit", although the code called it earlier. Hibernate, the library underneath your repositories, collects changes and deletions of entities and usually sends them to the database just before `COMMIT`. At that moment it also compares every entity loaded in the transaction with the copy it kept when loading. If a field of an entity has changed, Hibernate sends an `UPDATE` for that entity. This mechanism is called dirty checking.

So the method that edits an expense in `ExpenseService` can drop its `save`:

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

The code is shorter, but somebody reading it for the first time may think you forgot to call `save`, so the project keeps a comment at the top to explain.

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
The request answers 500 and the log says `No active transaction for update or delete query`. A `@Modifying` query refuses to run without a transaction. This mistake is easy to notice because it shows up on the very first call.
::::

::::deep[Why should you not send an email in the middle of a `@Transactional` method?]
`ROLLBACK` cannot take back an email. While you wait for the mail server, the transaction keeps its locks and a database connection, so other requests have to wait.
::::

::::deep[Why does `@Transactional` not work on a `private` method?]
The proxy is a subclass that overrides the method to open a transaction before calling the real one. A subclass cannot override a `private` method, so the annotation is ignored.
::::

## When an interviewer asks

:::interview[How does @Transactional work, and when does it have no effect?]{level=junior}
**Spring puts a proxy in front of the real object. The proxy opens a transaction, calls the method, then commits, or rolls back on a RuntimeException.**

A call that does not go through the proxy gets no transaction. The usual case is one method calling another in the same class. A checked exception does not roll back by default.
:::
