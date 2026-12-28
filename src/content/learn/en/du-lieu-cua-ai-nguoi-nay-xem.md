---
title: Everyone sees only their own data
goal: Stop a logged-in user from reading and changing other people's data by editing a number in the path.
minutes: 40
---

The API demands a login now, and Minh has a valid account. In this lesson you play Minh and try to read Lan's data. Put the `@minh` line at the top of `requests.http`, next to `@lan`, and the two requests at the end of the file. Log in as Minh and paste the token:

```http file="requests.http"
@minh = paste-token

### Minh logs in
POST http://localhost:8080/api/auth/login
Content-Type: application/json

{"email": "minh@example.com", "password": "correct horse battery"}

### Minh reads Lan's expense 1
GET http://localhost:8080/api/expenses/1
Authorization: Bearer {{minh}}
```

The second request returns:

```json
{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000,"category":{"id":1,"name":"Food"}}
```

That is Lan's expense. By changing the last number of the path to 2, 3 and 4, Minh can read every expense Lan has. With `PUT` and `DELETE`, Minh can change and delete them too.

## Authentication, authorization and the IDOR vulnerability

The token tells the server who the caller is. This is authentication. The server also has to check whether that person may read or change this particular expense. This is authorization, and not one line of our code does it yet.

This vulnerability is common enough to have a name of its own, IDOR (insecure direct object reference): a user changes an id in a request and gets data that is not theirs. To fix it, every expense has to record its owner, and every query we send to the database has to filter by that owner.

## Add an owner_id column and filter every query by owner

Create `V4__add_owner.sql`:

```sql file="src/main/resources/db/migration/V4__add_owner.sql"
alter table category add column owner_id bigint references app_user (id);
alter table expense add column owner_id bigint references app_user (id);

-- Rows written before there were users go to the first user.
update category set owner_id = (select min(id) from app_user);
update expense set owner_id = (select min(id) from app_user);

alter table category alter column owner_id set not null;
alter table expense alter column owner_id set not null;

-- One person cannot have two categories with the same name. Two different people can.
alter table category add constraint category_owner_name_key unique (owner_id, name);

-- The list always asks for one owner, newest day first.
create index expense_owner_spent_on_idx on expense (owner_id, spent_on desc, id desc);
```

The old rows are assigned to the first user. If there are expenses but no account yet, this file fails, so register an account for Lan first.

In `Expense` and `Category`, add the field below, a method `getOwner()`, and `AppUser owner` as the first parameter of the constructor. `optional = false` means there must always be an owner:

```java
@ManyToOne(fetch = FetchType.LAZY, optional = false)
private AppUser owner;
```

Then add the condition on the owner to `ExpenseRepository`: one condition inside `search`, and a method `findByIdAndOwnerId` to use in place of `findById`:

```java file="src/main/java/com/example/expenses/expense/ExpenseRepository.java"
@EntityGraph(attributePaths = "category")
@Query("""
        select e from Expense e
        where e.owner.id = :ownerId
          and e.spentOn >= :from
          and e.spentOn < :to
          and (:categoryId is null or e.category.id = :categoryId)
        """)
Page<Expense> search(Long ownerId, LocalDate from, LocalDate to, Long categoryId, Pageable pageable);

@EntityGraph(attributePaths = "category")
Optional<Expense> findByIdAndOwnerId(Long id, Long ownerId);
```

`CategoryRepository` filters by owner too:

```java file="src/main/java/com/example/expenses/category/CategoryRepository.java"
List<Category> findByOwnerIdOrderByName(Long ownerId);

Optional<Category> findByIdAndOwnerId(Long id, Long ownerId);

boolean existsByOwnerIdAndName(Long ownerId, String name);
```

In the services, every method takes an `ownerId`. The constructor of `ExpenseService` also takes an `AppUserRepository users`:

```java file="src/main/java/com/example/expenses/expense/ExpenseService.java"
public PageResponse<ExpenseResponse> list(Long ownerId, YearMonth month, Long categoryId, int page, int size) {
    // ...
    return PageResponse.from(
            expenses.search(ownerId, from, to, categoryId, pageRequest).map(ExpenseResponse::from));
}

public ExpenseResponse get(Long ownerId, Long id) {
    return ExpenseResponse.from(find(ownerId, id));
}

public ExpenseResponse create(Long ownerId, ExpenseRequest request) {
    rejectFutureDate(request.spentOn());
    Category category = findCategory(ownerId, request.categoryId());
    Expense expense = new Expense(
            users.getReferenceById(ownerId), category, request.spentOn(), request.note(), request.amount());
    return ExpenseResponse.from(expenses.save(expense));
}

// No save() here: inside a transaction, JPA notices the changed fields and writes them when it commits.
@Transactional
public ExpenseResponse update(Long ownerId, Long id, ExpenseRequest request) {
    rejectFutureDate(request.spentOn());
    Expense expense = find(ownerId, id);
    Category category = findCategory(ownerId, request.categoryId());
    expense.update(category, request.spentOn(), request.note(), request.amount());
    return ExpenseResponse.from(expense);
}

public void delete(Long ownerId, Long id) {
    expenses.delete(find(ownerId, id));
}

// Always ask with the owner. Another person's expense looks exactly like one that does not exist.
private Expense find(Long ownerId, Long id) {
    return expenses.findByIdAndOwnerId(id, ownerId)
            .orElseThrow(() -> new NotFoundException("Expense " + id + " not found"));
}

private Category findCategory(Long ownerId, Long categoryId) {
    if (categoryId == null) {
        return null;
    }
    return categories.findByIdAndOwnerId(categoryId, ownerId)
            .orElseThrow(() -> new InvalidFieldException("categoryId", "is not one of your categories"));
}
```

`getReferenceById` returns a proxy, a stand-in object that carries only the id, and runs no `SELECT`. That is enough, because writing the `owner_id` column needs only the id.

`findCategory` needs the `ownerId` too, although we are working with expenses. Without it, Minh could create an expense of their own with `"categoryId": 1`, and the name of Lan's category would come back in the answer. Every id in a request needs its owner checked.

The constructor of `CategoryService` also takes an `AppUserRepository users`:

```java file="src/main/java/com/example/expenses/category/CategoryService.java"
public List<CategoryResponse> list(Long ownerId) {
    return categories.findByOwnerIdOrderByName(ownerId).stream()
            .map(CategoryResponse::from)
            .toList();
}

public CategoryResponse create(Long ownerId, CategoryRequest request) {
    String name = request.name().strip();
    if (categories.existsByOwnerIdAndName(ownerId, name)) {
        throw new ConflictException("You already have a category named " + name);
    }
    Category category = categories.save(new Category(users.getReferenceById(ownerId), name));
    return CategoryResponse.from(category);
}

@Transactional
public MergeResponse merge(Long ownerId, Long sourceId, Long targetId) {
    // ...
    Category source = find(ownerId, sourceId);
    Category target = find(ownerId, targetId);
    // ...
}

private Category find(Long ownerId, Long id) {
    return categories.findByIdAndOwnerId(id, ownerId)
            .orElseThrow(() -> new NotFoundException("Category " + id + " not found"));
}
```

## Take the user id from the JWT and answer 404 to non-owners

Do not accept the caller's id as a parameter, as in `GET /api/expenses?ownerId=1`, because anyone can type a 1. Take it only from the token, which is signed, so the user cannot alter it. Create this class in the package `auth`:

```java file="src/main/java/com/example/expenses/auth/CurrentUser.java"
package com.example.expenses.auth;

// ...

public final class CurrentUser {

    private CurrentUser() {
    }

    /** The user id that TokenService put into the token. Spring Security has already checked the signature. */
    public static Long idOf(Jwt jwt) {
        return Long.valueOf(jwt.getSubject());
    }
}
```

In both controllers, every method takes a `jwt` parameter and passes the caller's id to the service as the first argument. `@AuthenticationPrincipal` tells Spring to take the current caller from `SecurityContextHolder` and pass it in as this parameter. One method as an example:

```java file="src/main/java/com/example/expenses/expense/ExpenseController.java"
@GetMapping("/{id}")
public ExpenseResponse get(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id) {
    return expenseService.get(CurrentUser.idOf(jwt), id);
}
```

The query now uses two numbers from two sources. The expense id comes from the path, which the caller writes. The owner id comes from the token, which Minh cannot change:

```mermaid
flowchart LR
    A["Minh's token"] -->|"sub = 2"| C["Service"]
    B["The path: expense 1"] -->|"id = 1"| C
    C -->|"id = 1 and owner_id = 2"| D["PostgreSQL"]
    D -->|"0 rows"| E["404"]
```

The real SQL, with fewer columns:

```text
select ... from expense e1_0 left join category c1_0 on c1_0.id=e1_0.category_id where e1_0.id=? and e1_0.owner_id=?
```

The condition on the owner is part of the SQL, so the database never sends Lan's data to the app.

We answer 404 and not 403. A 403 confirms that expense 1 exists and belongs to somebody else. With a 404, Minh cannot tell whether the expense is someone else's or does not exist.

Some people turn ids into long random strings that are hard to guess. That makes ids harder to find by trying, but they can still leak through shared links and log files. You can do it as an extra, but you still have to check the owner.

## Your turn

1. Restart the app and send Minh's request again. This time it must be a 404:

```json
{"detail":"Expense 1 not found","status":404,"title":"Not Found"}
```

2. Send the same request with `{{lan}}`: still 200.
3. Check changing, deleting and creating as well. With Minh's token, send a `PUT` and a `DELETE` to `/api/expenses/1`, then a `POST` with `"categoryId": 1`. You must get 404, 404 and 400.
4. Look at expense 1 again with `{{lan}}`: it must be exactly as before.

With `curl`: `curl -i -H "Authorization: Bearer TOKEN_OF_MINH" http://localhost:8080/api/expenses/1`.

## Check yourself

::::deep[You load the expense with `findById` and compare the owner with an `if` in Java. Is that correct?]
Yes, as long as you remember the `if` every single time. Putting `ownerId` into the search method is harder to forget, because without that argument the code does not compile.
::::

::::deep[The website only shows people their own expenses. Why does the server still have to check?]
Nobody has to go through your website. People can write a request themselves and send it straight to the API.
::::

::::deep[Minh sends a `PUT` with `"ownerId": 2` in the JSON to take over an expense. Why does it not work?]
`ExpenseRequest` has no `ownerId` field, so the value is ignored. A DTO accepts only what you allow.
::::

## When an interviewer asks

:::interview[What is the difference between 401 and 403? How do you stop users from reading each other's data?]{level=junior}
**401 means the server does not know who the caller is, 403 means it knows but that person has no permission. I put the user's id, taken from the token, into the query itself.**

If no row matches I answer 404, so I do not reveal that the row exists. I test with a second account, trying to read, change and delete.
:::
