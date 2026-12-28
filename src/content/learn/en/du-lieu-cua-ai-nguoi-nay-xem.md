---
title: Everyone sees only their own data
goal: Stop a logged-in user from reading and changing other people's data by editing a number in the path.
minutes: 40
---

The API demands a login now, and Minh has a perfectly good account. Tonight you play Minh. Put the `@minh` line at the top of `requests.http`, next to `@lan`, and the two requests at the end. Log in as Minh and paste the token:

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

That is Lan's bowl of pho. By changing the last number of the path to 2, 3 and 4, Minh can read the whole ledger. With `PUT` and `DELETE`, Minh can change and delete it too.

## A key card for the building, not for the room

The token answers "who are you", which is authentication. The other question is "may you touch this particular thing", which is authorization, and not one line of our code asks it. In a hotel every card opens the front door, but the card for room 201 must not open room 202.

This hole is common enough to have a name of its own, IDOR (insecure direct object reference). To close it, every expense needs an owner, and every question we send to the database has to say who that owner is.

## Write the owner into every row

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

The old rows go to the first user. If there are expenses but no account yet, this file fails, so register Lan first.

In `Expense` and `Category`, add this field, a method `getOwner()`, and `AppUser owner` as the first parameter of the constructor. `optional = false` means there must always be an owner:

```java
@ManyToOne(fetch = FetchType.LAZY, optional = false)
private AppUser owner;
```

Then put the condition on the owner into `ExpenseRepository`, inside `search` and in place of `findById`:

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

`CategoryRepository` gets the same treatment:

```java file="src/main/java/com/example/expenses/category/CategoryRepository.java"
List<Category> findByOwnerIdOrderByName(Long ownerId);

Optional<Category> findByIdAndOwnerId(Long id, Long ownerId);

boolean existsByOwnerIdAndName(Long ownerId, String name);
```

The services take an `ownerId` in every method. `ExpenseService` also takes an `AppUserRepository users`:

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

`getReferenceById` creates a proxy that carries only the id and runs no `SELECT`, because to write the `owner_id` column the id is all you need.

Look closely at `findCategory`. It needs the `ownerId` too, although we are talking about expenses. Without it, Minh could create an expense of their own with `"categoryId": 1`, and the name of Lan's category would come back in the answer. Every id in a request has to be checked.

`CategoryService` also takes an `AppUserRepository users`:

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

## Who can say who the caller is

One way of writing this looks reasonable and fails at once: `GET /api/expenses?ownerId=1`. Anyone can type a 1. The caller's id may only come from the token, because the token is signed. In the package `auth`:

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

Both controllers take a `jwt` in every method and pass the caller's id down first. `@AuthenticationPrincipal` tells Spring to take the current caller from `SecurityContextHolder` and hand it over here. One method as an example:

```java file="src/main/java/com/example/expenses/expense/ExpenseController.java"
@GetMapping("/{id}")
public ExpenseResponse get(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id) {
    return expenseService.get(CurrentUser.idOf(jwt), id);
}
```

Now two numbers meet from two sources, one written by the caller and one that Minh cannot change:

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

The condition is part of the SQL, so Lan's data never leaves the database.

We answer 404 and not 403. A 403 confirms that "expense 1 exists, but it belongs to somebody else". With a 404, Minh cannot tell it apart from an expense that does not exist.

Some people take another road and turn ids into long random strings that are hard to guess. They are indeed harder to find, but an id still leaks through shared links and log files. That is fine as an extra, and no replacement for the check.

## Your turn

1. Restart the app and send Minh's request again. This time it must be a 404:

```json
{"detail":"Expense 1 not found","status":404,"title":"Not Found"}
```

2. Send the same request with `{{lan}}`: still 200.
3. This is the proof. With Minh's token, send a `PUT` and a `DELETE` to `/api/expenses/1`, then a `POST` with `"categoryId": 1`. You must get 404, 404 and 400.
4. Look at expense 1 again with `{{lan}}`: not a letter has changed.

With `curl`: `curl -i -H "Authorization: Bearer TOKEN_OF_MINH" http://localhost:8080/api/expenses/1`.

## Check yourself

::::deep[You load the expense with `findById` and compare the owner with an `if` in Java. Is that correct?]
Yes, as long as you remember the `if` every single time. Putting `ownerId` into the search method is harder to forget: without it you cannot call the method.
::::

::::deep[The website only shows people their own expenses. Why does the server still have to check?]
Nobody has to use your website. A handwritten request goes straight to the API.
::::

::::deep[Minh sends a `PUT` with `"ownerId": 2` in the JSON to take over an expense. Why does it not work?]
`ExpenseRequest` has no `ownerId` field, so the value is ignored. A DTO accepts only what you allow.
::::

## When an interviewer asks

:::interview[What is the difference between 401 and 403? How do you stop users from reading each other's data?]{level=junior}
**401 means we do not know who you are, 403 means we know and you may not. I put the user's id, taken from the token, into the query itself.**

If no row matches I answer 404, so I do not reveal that the row exists. I test with a second account, trying to read, change and delete.
:::
