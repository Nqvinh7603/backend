---
title: Paging and filtering
goal: Return a list one page at a time, filtered by month and category, without reading the whole table.
minutes: 30
---

After two years of steady use the tracker holds 3,000 expenses. `GET /api/expenses` still reads all 3,000 rows, turns them into JSON and sends them, while a phone screen shows ten. The person opening the app only wants the latest few, or how much went on coffee this month.

## Paging and filtering with Spring Data's Pageable

Paging means splitting a long list into parts and returning one part per request. The caller of the API sends two numbers: which page, and how many rows per page. The first page is page 0, because that is also how many pages to skip. With 45 expenses and 20 per page, page 0 shows rows 1 to 20, page 1 skips 20 rows and shows 21 to 40, and page 2 skips 40 and has only 5 left. The number of rows to skip is called the offset.

The app also needs to know how many pages there are, to draw its buttons. Create `PageResponse.java` in `common`, the shared return type for every paged list:

```java file="src/main/java/com/example/expenses/common/PageResponse.java"
package com.example.expenses.common;

// ...

public record PageResponse<T>(List<T> items, int page, int size, long totalItems, int totalPages) {

    public static <T> PageResponse<T> from(Page<T> page) {
        return new PageResponse<>(
                page.getContent(), page.getNumber(), page.getSize(), page.getTotalElements(), page.getTotalPages());
    }
}
```

`Page` is a Spring Data type (`org.springframework.data.domain.Page`): the rows of the page plus the total number of rows. We copy it into our own record so that the fields in our JSON do not depend on a library.

Filtering by month and category goes into the same query. In `ExpenseRepository`, replace the method that searched by `minAmount` with:

```java file="src/main/java/com/example/expenses/expense/ExpenseRepository.java"
@EntityGraph(attributePaths = "category")
@Query("""
        select e from Expense e
        where e.spentOn >= :from
          and e.spentOn < :to
          and (:categoryId is null or e.category.id = :categoryId)
        """)
Page<Expense> search(LocalDate from, LocalDate to, Long categoryId, Pageable pageable);
```

When the caller sends no category, `:categoryId is null` is true, so every category is included. `Pageable` carries the page number, the page size and the sort order, and Spring Data adds them to the SQL for you.

`ExpenseService` turns a month into a range of days. December runs from 1 December to before 1 January, so you never have to remember which months have 31 days:

```java file="src/main/java/com/example/expenses/expense/ExpenseService.java"
// The id breaks ties: without it, two expenses of the same day may swap places between two pages.
private static final Sort NEWEST_FIRST = Sort.by(Sort.Direction.DESC, "spentOn", "id");

// No month in the request means "every day". A real range keeps the query simple: it never sees a null date.
private static final LocalDate FIRST_DAY = LocalDate.of(1, 1, 1);
private static final LocalDate LAST_DAY = LocalDate.of(9999, 12, 31);

// ...

public PageResponse<ExpenseResponse> list(YearMonth month, Long categoryId, int page, int size) {
    LocalDate from = month == null ? FIRST_DAY : month.atDay(1);
    LocalDate to = month == null ? LAST_DAY : month.plusMonths(1).atDay(1);
    PageRequest pageRequest = PageRequest.of(page, size, NEWEST_FIRST);
    return PageResponse.from(
            expenses.search(from, to, categoryId, pageRequest).map(ExpenseResponse::from));
}
```

`ExpenseController` takes four parameters, and each may be left out. With `required = false`, a missing one is `null`:

```java file="src/main/java/com/example/expenses/expense/ExpenseController.java"
@GetMapping
public PageResponse<ExpenseResponse> list(
        @RequestParam(required = false) YearMonth month,
        @RequestParam(required = false) Long categoryId,
        @RequestParam(defaultValue = "0") @Min(0) int page,
        @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return expenseService.list(month, categoryId, page, size);
}
```

Without `@Max(100)`, somebody can send `size=1000000` and get the whole table in one request, which makes paging useless. Spring MVC checks the number before it calls the method and answers 400 if it is out of range. A bad parameter raises a different exception from a bad body, though, so `ApiExceptionHandler` needs one more method for both answers to look the same. One parameter can break several rules, and `flatMap` joins those small lists of errors into one:

```java file="src/main/java/com/example/expenses/common/ApiExceptionHandler.java"
// A rule on a request parameter failed, for example @Max(100) int size.
@Override
protected ResponseEntity<Object> handleHandlerMethodValidationException(
        HandlerMethodValidationException e, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
    List<FieldMessage> errors = e.getParameterValidationResults().stream()
            .flatMap(result -> result.getResolvableErrors().stream()
                    .map(error -> new FieldMessage(
                            result.getMethodParameter().getParameterName(), error.getDefaultMessage())))
            .toList();
    return ResponseEntity.badRequest().body(invalidFields(errors));
}
```

## The LIMIT, OFFSET and COUNT queries behind one page

A request with `?page=1&size=2` sends two SQL statements. Shortened:

```text
select ... order by e1_0.spent_on desc,e1_0.id desc offset ? rows fetch first ? rows only
select count(e1_0.id) from expense e1_0 where ...
```

The first fetches the rows of the page, in the standard spelling of `LIMIT 2 OFFSET 2`. The second counts everything to work out the number of pages. When the page itself is enough to know the total, such as page 0 of size 20 holding only 3 rows, Spring Data does not run the count.

Compared with calling `findAll()` and cutting the list with `subList` in Java, this does not send the whole table over the network. `OFFSET` has a drawback, though: the database cannot jump straight to row 40,001. With `offset 40000` it still reads through 40,000 rows and throws them away, so the higher the page number, the slower the query. An expense tracker with a few thousand rows does not need to worry about this yet.

## Sorting by id as well so pages do not repeat rows

In the service, the sort order contains `id` as well as `spentOn`. Take `id` away and three expenses of the same day have no clear first one, and PostgreSQL is free to answer in a different order each time you ask. One expense could show up on two pages while another shows up on none. An `id` is never repeated, so the order is always well defined.

There is one kind of repeat that sorting by `id` does not prevent. While you look at page 0, a new expense is added at the top of the list. Every row moves down by one, so the last row of page 0 shows up again at the top of page 1.

## Your turn

Record at least three expenses, then add to `requests.http`:

```http file="requests.http"
### First page, two per page
GET http://localhost:8080/api/expenses?page=0&size=2

### December, one category
GET http://localhost:8080/api/expenses?month=2026-12&categoryId=1

### Too large
GET http://localhost:8080/api/expenses?size=1000
```

1. The first request returns at most 2 elements in `items`. `totalItems` is how many expenses you have. Change it to `page=1` and you get the next ones, with no repeats.
2. The last request must answer 400:

```json
{"detail":"Some fields are not valid","status":400,"title":"Bad Request","errors":[{"field":"size","message":"must be less than or equal to 100"}]}
```

With `curl`, put the address in double quotes, because `&` has a meaning of its own on the command line: `curl -i "http://localhost:8080/api/expenses?page=0&size=2"`.

In the automatically graded exercise below, you write the paging arithmetic that Spring Data just did for you.

## Check yourself

::::deep[There are 40 expenses, 20 per page. What does page 2 return, and should it be a 404?]
A 200 with empty `items`, because only pages 0 and 1 exist. The list itself is there, that page just has no rows, so there is no need for a 404.
::::

::::deep[Why filter a month with `>= 1 December` and `< 1 January` rather than `<= 31 December`?]
It works for every month without knowing how many days it has. If the column later includes a time, an expense at 3 pm on 31 December is not lost either.
::::

::::deep[The screen only has a "Show more" button and no page count. What work can you spare the database?]
The `count`. You only need to know whether any rows follow, for example by fetching one row extra: 21 rows for a page of 20. On a large table the count can cost more than the page itself.
::::

## When an interviewer asks

:::interview[How do you page through a list, and what is the drawback?]{level=junior}
**I take a page number and a page size, sort by an order without ties, and let the database return just that page with `LIMIT` and `OFFSET`.**

I cap the page size so nobody can pull the whole table. The drawback is that high page numbers get slower, because the database still reads through the skipped rows. At that point you can use keyset pagination: ask for the rows after the last one seen, rather than skipping N rows.
:::
