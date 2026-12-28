---
title: Phân trang và lọc
goal: Trả danh sách theo từng trang, lọc theo tháng và nhóm, mà không đọc cả bảng.
minutes: 30
---

Sau hai năm ghi đều, sổ có 3.000 khoản chi. `GET /api/expenses` vẫn đọc cả 3.000 dòng, đổi thành JSON rồi gửi đi, trong khi màn hình điện thoại chỉ hiện được mười dòng. Người mở app chỉ muốn xem mấy khoản gần nhất, hoặc cà phê tháng này hết bao nhiêu.

## Phân trang và lọc bằng Pageable của Spring Data

Phân trang là chia danh sách dài thành nhiều phần, mỗi request chỉ trả một phần. Người gọi API gửi hai số: trang thứ mấy, mỗi trang bao nhiêu dòng. Trang đầu là trang 0, vì đó cũng là số trang phải bỏ qua. Có 45 khoản, mỗi trang 20 thì trang 0 hiện dòng 1 đến 20, trang 1 bỏ qua 20 dòng rồi hiện 21 đến 40, trang 2 bỏ qua 40 dòng và chỉ còn 5. Số dòng bỏ qua gọi là offset.

App còn cần biết có bao nhiêu trang để vẽ nút bấm. Tạo `PageResponse.java` trong `common`, làm kiểu trả về chung cho mọi danh sách có phân trang:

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

`Page` là kiểu của Spring Data (`org.springframework.data.domain.Page`), gồm các dòng của trang và tổng số dòng. Ta chép sang record của mình để các trường trong JSON không phụ thuộc vào thư viện.

Lọc theo tháng và nhóm thì làm luôn trong cùng câu truy vấn. Trong `ExpenseRepository`, thay hàm tìm theo `minAmount` bằng:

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

Người gọi không gửi nhóm thì `:categoryId is null` đúng, tức là lấy mọi nhóm. `Pageable` mang số trang, cỡ trang và cách xếp, Spring Data tự gắn chúng vào câu SQL.

`ExpenseService` đổi tháng thành khoảng ngày. Tháng 12 là từ 01/12 tới trước 01/01, nên không phải nhớ tháng nào có 31 ngày:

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

`ExpenseController` nhận bốn tham số, người gọi có thể bỏ bất kỳ tham số nào. Với `required = false`, tham số bị thiếu có giá trị `null`:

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

Thiếu `@Max(100)` thì ai đó gửi `size=1000000` sẽ lấy được cả bảng trong một request, và phân trang mất tác dụng. Spring MVC kiểm tra số trước khi gọi hàm, sai thì trả 400. Nhưng lỗi ở tham số là một loại exception khác với lỗi ở body, nên phải thêm một hàm vào `ApiExceptionHandler` để câu trả lời có cùng dạng. Một tham số có thể sai nhiều luật, `flatMap` nối các danh sách lỗi nhỏ thành một:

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

## Xem câu SQL LIMIT, OFFSET và COUNT của một trang

Request `?page=1&size=2` gửi đi hai câu SQL, đây là bản rút gọn:

```text
select ... order by e1_0.spent_on desc,e1_0.id desc offset ? rows fetch first ? rows only
select count(e1_0.id) from expense e1_0 where ...
```

Câu đầu lấy các dòng của trang, viết theo kiểu chuẩn của `LIMIT 2 OFFSET 2`. Câu sau đếm tổng để tính số trang. Nếu nhìn trang vừa lấy đã biết được tổng, ví dụ trang 0 cỡ 20 mà chỉ có 3 dòng, thì Spring Data không chạy câu đếm.

So với gọi `findAll()` rồi cắt bằng `subList` trong Java, cách này không phải gửi cả bảng qua mạng. Nhưng `OFFSET` có nhược điểm: database không nhảy thẳng tới dòng 40.001 được. Với `offset 40000` nó vẫn đọc qua 40.000 dòng rồi bỏ đi, nên số trang càng lớn thì càng chậm. Sổ chi tiêu chưa cần lo chuyện này.

## Sắp xếp thêm theo id để các trang không trùng dòng

Trong service, thứ tự xếp có cả `id` chứ không chỉ `spentOn`. Bỏ `id` đi thì ba khoản cùng ngày không rõ khoản nào trước, và PostgreSQL được quyền trả thứ tự khác nhau ở hai lần hỏi. Một khoản có thể hiện ở cả hai trang, khoản khác không hiện ở đâu cả. `id` không trùng nên thứ tự luôn xác định.

Có một kiểu trùng mà xếp theo `id` không tránh được. Bạn đang xem trang 0 thì có khoản mới được thêm vào đầu danh sách. Mọi dòng lùi xuống một vị trí, nên dòng cuối của trang 0 hiện lại ở đầu trang 1.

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

Ở bài tập chấm tự động bên dưới, bạn tự viết phép tính Spring Data vừa làm.

## Tự kiểm tra

::::deep[Có 40 khoản, mỗi trang 20. Hỏi trang 2 thì nhận gì, có nên trả 404 không?]
Nhận 200 với `items` rỗng. Danh sách vẫn tồn tại, chỉ là trang đó không có dòng nào, nên không cần 404.
::::

::::deep[Vì sao lọc theo tháng bằng `>= 01/12` và `< 01/01`, không bằng `<= 31/12`?]
Cách này đúng với mọi tháng mà không phải biết tháng có mấy ngày. Nếu sau này cột có thêm giờ, khoản lúc 15 giờ ngày 31/12 cũng không bị sót.
::::

::::deep[Màn hình chỉ có nút "Xem thêm", không hiện tổng số trang. Có thể bớt việc gì cho database?]
Bớt câu `count`. Lấy dư một dòng, như 21 dòng cho trang 20 dòng, là biết phía sau còn dữ liệu không. Trên bảng lớn, câu đếm có khi tốn hơn câu lấy trang.
::::

## Khi phỏng vấn hỏi

:::interview[Bạn phân trang một danh sách thế nào? Cách đó có nhược điểm gì?]{level=junior}
**Em nhận số trang và cỡ trang, sắp xếp theo một thứ tự không trùng, rồi để database lấy đúng trang đó bằng `LIMIT` và `OFFSET`.**

Em giới hạn cỡ trang để không ai kéo cả bảng. Nhược điểm là số trang càng lớn càng chậm, vì database vẫn phải đọc qua những dòng bị bỏ. Khi đó có thể dùng keyset pagination: lấy các dòng đứng sau dòng cuối vừa xem, thay cho bỏ qua N dòng.
:::
