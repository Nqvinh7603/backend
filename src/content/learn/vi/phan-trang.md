---
title: Phân trang và lọc
goal: Trả danh sách theo từng trang, lọc theo tháng và nhóm, mà không đọc cả bảng.
minutes: 30
---

Sau hai năm, sổ có 3.000 khoản chi. `GET /api/expenses` vẫn đọc hết 3.000 dòng, đổi thành JSON rồi gửi đi. Màn hình điện thoại chỉ hiện được mười dòng.

## Nói dễ hiểu

**Phân trang** (pagination) là chỉ lấy một đoạn của danh sách. Người gọi nói hai số: trang thứ mấy và mỗi trang bao nhiêu dòng. Trang đầu là trang **0**, vì đó cũng là số trang phải bỏ qua.

Với 45 khoản, mỗi trang 20:

| Trang | Bỏ qua | Hiện dòng |
| --- | --- | --- |
| 0 | 0 | 1 đến 20 |
| 1 | 20 | 21 đến 40 |
| 2 | 40 | 41 đến 45 |

Số dòng phải bỏ qua gọi là **offset**. Trang cuối thường không đầy.

## Viết thử

Trong `common`, tạo `PageResponse.java`. Nó là khuôn trả lời của mọi danh sách có trang:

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

`Page` là kiểu của Spring Data (`org.springframework.data.domain.Page`): các dòng của trang, kèm tổng số dòng. Ta chép sang record của mình để hình dạng JSON không phụ thuộc vào thư viện.

Trong `ExpenseRepository`, thay hàm tìm theo `minAmount` bằng:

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

- `"""` mở và đóng một chuỗi nhiều dòng.
- `:categoryId is null or …`: không gửi nhóm thì điều kiện luôn đúng, tức là lấy mọi nhóm.
- `Pageable` mang số trang, cỡ trang và cách xếp. Spring Data tự gắn chúng vào câu SQL.

`ExpenseService`:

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

`a ? b : c` nghĩa là: `a` đúng thì lấy `b`, sai thì lấy `c`. Tháng 12 là từ 01/12 tới **trước** 01/01, nên không phải nhớ tháng nào có 31 ngày.

`ExpenseController`:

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

`required = false`: thiếu tham số thì nhận `null`. `@Min` và `@Max`: Spring MVC kiểm tra số trước khi gọi hàm, sai thì trả 400.

Lỗi ở tham số là một loại exception khác với lỗi ở body. Thêm vào `ApiExceptionHandler` để câu trả lời có cùng dạng:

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

Một tham số có thể sai nhiều luật. `flatMap` nối các danh sách lỗi nhỏ thành một.

## Bên trong máy

Một request `?page=1&size=2` gửi đi **hai** câu SQL. Bản rút gọn:

```text
select ... order by e1_0.spent_on desc,e1_0.id desc offset ? rows fetch first ? rows only
select count(e1_0.id) from expense e1_0 where ...
```

Câu đầu lấy các dòng của trang. `offset 2 rows fetch first 2 rows only` là cách viết chuẩn của `LIMIT 2 OFFSET 2`. Câu sau đếm tổng để tính số trang. Nếu trang vừa lấy đã cho biết tổng, như trang 0 chỉ có 3 dòng trên 20, Spring Data bỏ câu đếm.

Database không nhảy thẳng tới dòng 40.001 được. Với `offset 40000`, nó vẫn lần lượt đi qua 40.000 dòng rồi bỏ đi, nên trang càng xa càng chậm.

Vì sao phải xếp thêm theo `id`? Ba khoản cùng ngày thì `ORDER BY spent_on` không nói khoản nào trước, và PostgreSQL được quyền trả thứ tự khác nhau ở hai lần hỏi. Một khoản có thể hiện ở cả hai trang, còn khoản khác không hiện ở đâu cả. `id` không trùng nên thứ tự luôn rõ ràng.

## Chỗ hay sai

**Đọc hết rồi mới cắt trong Java.** `findAll()` rồi `subList` cho kết quả đúng, nhưng cả bảng vẫn đi qua mạng và nằm trong bộ nhớ.

**Không giới hạn `size`.** Thiếu `@Max(100)` thì ai đó gửi `size=1000000` là việc phân trang mất tác dụng.

**Tưởng danh sách đứng yên.** Bạn đang xem trang 0 thì có khoản mới vào đầu danh sách. Mọi dòng lùi một chỗ, nên dòng cuối của trang 0 hiện lại ở đầu trang 1.

## Tự làm

Ghi ít nhất ba khoản chi, rồi thêm vào `requests.http`:

```http file="requests.http"
### Trang đầu, mỗi trang hai khoản
GET http://localhost:8080/api/expenses?page=0&size=2

### Tháng 12, một nhóm
GET http://localhost:8080/api/expenses?month=2026-12&categoryId=1

### Cỡ trang quá lớn
GET http://localhost:8080/api/expenses?size=1000
```

1. Request đầu có tối đa 2 phần tử trong `items`. `totalItems` là số khoản chi của bạn. Đổi thành `page=1` thì ra các khoản tiếp theo, không trùng khoản nào.
2. Request cuối phải trả 400:

```json
{"detail":"Some fields are not valid","status":400,"title":"Bad Request","errors":[{"field":"size","message":"must be less than or equal to 100"}]}
```

Với `curl`, đặt địa chỉ trong dấu nháy kép vì `&` có nghĩa riêng ở dòng lệnh: `curl -i "http://localhost:8080/api/expenses?page=0&size=2"`.

Bài có máy chấm bên dưới cho bạn tự viết phép tính Spring Data vừa làm giúp.

## Tự kiểm tra

::::deep[Có 40 khoản, mỗi trang 20. Hỏi trang 2 thì nhận gì, có nên trả 404 không?]
Nhận 200 với `items` rỗng. Danh sách vẫn tồn tại, chỉ là đoạn đó không có dòng nào, nên không cần 404.
::::

::::deep[Vì sao lọc theo tháng bằng `>= 01/12` và `< 01/01`, không bằng `<= 31/12`?]
Cách này đúng với mọi tháng mà không phải biết tháng có mấy ngày. Nếu sau này cột có thêm giờ, khoản lúc 15 giờ ngày 31/12 cũng không bị sót.
::::

::::deep[Màn hình chỉ có nút "Xem thêm", không hiện tổng số trang. Có thể bớt việc gì cho database?]
Bớt câu `count`. Lấy dư một dòng là biết phía sau còn gì không. Trên bảng lớn, câu đếm có khi tốn hơn câu lấy trang.
::::

## Khi phỏng vấn hỏi

:::interview[Bạn phân trang một danh sách thế nào? Cách đó có nhược điểm gì?]{level=junior}
**Em nhận số trang và cỡ trang, xếp theo một thứ tự không trùng, rồi để database cắt bằng `LIMIT` và `OFFSET`.**

Em giới hạn cỡ trang để không ai kéo cả bảng. Nhược điểm là trang càng xa càng chậm, vì database vẫn phải đi qua những dòng bị bỏ. Khi đó có thể hỏi "các dòng đứng sau dòng cuối vừa xem" thay cho "bỏ qua N dòng".
:::
