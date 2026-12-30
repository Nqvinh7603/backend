---
title: Trả lời đúng chuẩn
goal: Mỗi tình huống có đúng status code, và lỗi nào cũng có cùng một hình dạng.
minutes: 35
---

Một người bạn viết app điện thoại gọi vào API này. Hỏi khoản chi số 99, vốn không có, thì nhận `200` với phần thân rỗng, app tưởng thành công rồi lỗi ở bước sau. Ghi nhầm năm 2099 thì nhận `500`, họ tưởng server hỏng nên chờ bạn sửa.

## Chọn HTTP status code cho từng tình huống

**App đọc mã trạng thái (status code) trước rồi mới đọc phần thân (body), nên cả hai phải đúng với kết quả thật.**

| Tình huống | Mã |
| --- | --- |
| Đọc hoặc sửa xong | `200 OK` |
| Thêm xong | `201 Created`, kèm địa chỉ của thứ vừa tạo |
| Xoá xong, không có gì để trả | `204 No Content` |
| Client gửi sai | `400 Bad Request` |
| Không có thứ đó | `404 Not Found` |
| Lỗi của server | `500 Internal Server Error` |

Phần thân của lỗi cũng có chuẩn chung (RFC 9457): một JSON có các trường như `status`, `title`, `detail`. Spring có sẵn class cho nó, tên là `ProblemDetail`.

## Xử lý exception tập trung bằng @RestControllerAdvice

**Service ném exception có tên nói rõ lỗi, và một class duy nhất đổi exception thành response gửi về client.**

Service chỉ chứa luật của app, không xử lý HTTP. Tạo ba file trong package `common`:

```java file="src/main/java/com/example/expenses/common/NotFoundException.java"
package com.example.expenses.common;

public class NotFoundException extends RuntimeException {

    public NotFoundException(String message) {
        super(message);
    }
}
```

```java file="src/main/java/com/example/expenses/common/InvalidFieldException.java"
package com.example.expenses.common;

/** A rule that an annotation such as @NotNull cannot check, for example one that needs today's date. */
public class InvalidFieldException extends RuntimeException {

    private final String field;

    public InvalidFieldException(String field, String message) {
        super(message);
        this.field = field;
    }

    public String getField() {
        return field;
    }
}
```

```java file="src/main/java/com/example/expenses/common/FieldMessage.java"
package com.example.expenses.common;

public record FieldMessage(String field, String message) {
}
```

Rồi viết class đổi exception thành response. Khi IDE hỏi import `Logger` nào, chọn `org.slf4j`:

```java file="src/main/java/com/example/expenses/common/ApiExceptionHandler.java"
package com.example.expenses.common;

// ...

/** Turns exceptions into ProblemDetail responses. The parent class already covers the errors of Spring MVC itself. */
@RestControllerAdvice
public class ApiExceptionHandler extends ResponseEntityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);

    @ExceptionHandler
    public ProblemDetail handleNotFound(NotFoundException e) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.getMessage());
    }

    @ExceptionHandler
    public ProblemDetail handleInvalidField(InvalidFieldException e) {
        return invalidFields(List.of(new FieldMessage(e.getField(), e.getMessage())));
    }

    // Anything we did not plan for: the details go to the log, never to the client.
    @ExceptionHandler
    public ProblemDetail handleUnexpected(Exception e) {
        log.error("Unexpected error", e);
        return ProblemDetail.forStatusAndDetail(HttpStatus.INTERNAL_SERVER_ERROR, "Something went wrong on our side");
    }

    // @Valid on a request body failed.
    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(
            MethodArgumentNotValidException e, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        List<FieldMessage> errors = e.getFieldErrors().stream()
                .map(error -> new FieldMessage(error.getField(), error.getDefaultMessage()))
                .sorted(Comparator.comparing(FieldMessage::field))
                .toList();
        return ResponseEntity.badRequest().body(invalidFields(errors));
    }

    private ProblemDetail invalidFields(List<FieldMessage> errors) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "Some fields are not valid");
        problem.setProperty("errors", errors);
        return problem;
    }
}
```

- `@RestControllerAdvice`: đây là nơi xử lý lỗi cho mọi controller.
- `@ExceptionHandler`: có exception thì Spring gọi hàm có kiểu tham số khớp, và lấy mã từ `ProblemDetail` hàm đó trả về.
- `ResponseEntityExceptionHandler`: class cha đã xử lý sẵn lỗi của Spring, như JSON viết sai. Ta chỉ viết lại (override) một hàm để thêm tên trường bị sai.

Giờ sửa service để ném các exception này. Thêm hàm `update` vào `Expense`:

```java file="src/main/java/com/example/expenses/expense/Expense.java"
    public void update(LocalDate spentOn, String note, long amount) {
        this.spentOn = spentOn;
        this.note = note;
        this.amount = amount;
    }
```

Trong `ExpenseService`, giữ `list` và thay các hàm còn lại. `expense.update(…)` mới chỉ đổi object trong bộ nhớ, `save` mới ghi xuống database:

```java file="src/main/java/com/example/expenses/expense/ExpenseService.java"
    public ExpenseResponse get(Long id) {
        return ExpenseResponse.from(find(id));
    }

    public ExpenseResponse create(ExpenseRequest request) {
        rejectFutureDate(request.spentOn());
        Expense expense = new Expense(request.spentOn(), request.note(), request.amount());
        return ExpenseResponse.from(expenses.save(expense));
    }

    public ExpenseResponse update(Long id, ExpenseRequest request) {
        rejectFutureDate(request.spentOn());
        Expense expense = find(id);
        expense.update(request.spentOn(), request.note(), request.amount());
        expenses.save(expense);
        return ExpenseResponse.from(expense);
    }

    public void delete(Long id) {
        expenses.delete(find(id));
    }

    private void rejectFutureDate(LocalDate spentOn) {
        if (spentOn.isAfter(LocalDate.now(clock))) {
            throw new InvalidFieldException("spentOn", "must not be in the future");
        }
    }

    private Expense find(Long id) {
        return expenses.findById(id).orElseThrow(() -> new NotFoundException("Expense " + id + " not found"));
    }
```

`ExpenseController` trả ba mã khi thành công:

```java file="src/main/java/com/example/expenses/expense/ExpenseController.java"
    @PostMapping
    public ResponseEntity<ExpenseResponse> create(@Valid @RequestBody ExpenseRequest request) {
        ExpenseResponse created = expenseService.create(request);
        return ResponseEntity.created(URI.create("/api/expenses/" + created.id())).body(created);
    }

    @PutMapping("/{id}")
    public ExpenseResponse update(@PathVariable Long id, @Valid @RequestBody ExpenseRequest request) {
        return expenseService.update(id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        expenseService.delete(id);
    }
```

- `ResponseEntity` là một response đầy đủ. `created(…)` đặt mã 201 và header (thông tin kèm theo) `Location`, địa chỉ của khoản chi mới.
- `@ResponseStatus`: hàm chạy xong không lỗi thì Spring dùng mã ghi ở đó.
- `@PutMapping` nhận request `PUT`, tức là thay toàn bộ nội dung của một khoản chi.

## Spring chọn hàm @ExceptionHandler theo class của exception

**Spring tìm hàm nhận đúng class của exception trước, không có thì mới tìm theo class cha.**

Exception không được bắt thì chuyển lên hàm đã gọi, cuối cùng tới DispatcherServlet, class của Spring nhận mọi request:

```mermaid
flowchart TD
    A["Service ném lỗi"] --> B["DispatcherServlet bắt lấy"]
    B --> C{"Hàm nào khớp nhất?"}
    C -->|"NotFoundException"| D["404"]
    C -->|"InvalidFieldException"| E["400 và tên trường"]
    C -->|"chỉ khớp Exception"| F["500, chi tiết vào log"]
```

`NotFoundException` có hàm riêng nên Spring không gọi `handleUnexpected`. Mô phỏng cách tìm đó bằng một `Map`:

```java run
import java.util.Map;

public class Main {
    static class NotFoundException extends RuntimeException {
    }

    static final Map<Class<?>, Integer> HANDLERS = Map.of(
            NotFoundException.class, 404,
            Exception.class, 500);

    static int statusFor(Exception e) {
        Class<?> type = e.getClass();
        while (!HANDLERS.containsKey(type)) {
            System.out.println("  " + type.getSimpleName() + ": chưa có, lên class cha");
            type = type.getSuperclass();
        }
        return HANDLERS.get(type);
    }

    public static void main(String[] args) {
        System.out.println(statusFor(new NotFoundException()));
        System.out.println(statusFor(new NullPointerException()));
    }
}
```

```output
404
  NullPointerException: chưa có, lên class cha
  RuntimeException: chưa có, lên class cha
500
```

## Ghi chi tiết lỗi 500 vào log, không gửi cho client

**Lỗi không lường trước thì client chỉ nhận một câu chung, còn chi tiết phải nằm trong log.**

Với `NotFoundException` ta gửi luôn `e.getMessage()`, vì câu đó do mình viết. Thông báo gốc của lỗi bất ngờ có thể chứa tên bảng, câu SQL hay đường dẫn file, có ích cho người đang dò lỗ hổng.

Bỏ dòng `log.error("Unexpected error", e)` thì client vẫn nhận 500 như cũ, còn bạn không có gì để tìm nguyên nhân.

Bạn sẽ gặp những API trả `200` kèm `{"success": false}`. Đừng làm theo. Công cụ giám sát và thư viện gọi API thấy 200 là tính thành công.

## Tự làm

Chạy lại app và gửi từng request. `id` của bạn khác thì thay cho đúng:

```http file="requests.http"
### 1. Không tồn tại
GET http://localhost:8080/api/expenses/99

### 2. Ngày ở tương lai
POST http://localhost:8080/api/expenses
Content-Type: application/json

{"spentOn": "2099-01-01", "note": "Pho bo", "amount": 45000}

### 3. Trả lại bát phở bị ghi đè ở bài trước
PUT http://localhost:8080/api/expenses/1
Content-Type: application/json

{"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000}

### 4. Thêm mới
POST http://localhost:8080/api/expenses
Content-Type: application/json

{"spentOn": "2026-12-23", "note": "Iced milk coffee", "amount": 29000}

### 5. Xoá, gửi hai lần
DELETE http://localhost:8080/api/expenses/3
```

Với curl, thêm `-i` để thấy cả mã trạng thái:

```bash
curl -i http://localhost:8080/api/expenses/99
```

Bạn đã đúng khi nhận lần lượt:

1. `404` và `{"detail":"Expense 99 not found","status":404,"title":"Not Found"}`.
2. `400`, trong `errors` có `{"field":"spentOn","message":"must not be in the future"}`.
3. `200` và khoản chi đã sửa.
4. `201`, có header `Location: /api/expenses/4`.
5. Lần đầu `204`, lần sau `404`.

## Tự kiểm tra

::::deep[Vì sao service ném `NotFoundException` mà không tự trả về 404?]
Service chỉ chứa luật của app, không xử lý HTTP. Nhờ vậy nơi khác, như một việc chạy định kỳ, vẫn dùng lại được nó.
::::

::::deep[Client gửi `minAmount=abc`. Bạn không viết gì cho trường hợp này, sao vẫn nhận 400 có `detail`?]
Spring ném lỗi khi không đổi được `abc` thành số. Class cha `ResponseEntityExceptionHandler` đã xử lý sẵn lỗi đó và đổi nó thành `ProblemDetail`.
::::

::::deep[Database bị tắt giữa chừng. Client và bạn thấy gì?]
Client nhận 500 với câu "Something went wrong on our side". Bạn mở log, thấy lỗi kết nối kèm nơi nó xảy ra.
::::

## Khi phỏng vấn hỏi

:::interview[Bạn xử lý lỗi trong REST API bằng Spring thế nào?]{level=junior}
**Service ném exception có tên nói rõ lỗi, một class `@RestControllerAdvice` đổi chúng thành status code và `ProblemDetail`.**

Nhờ vậy controller không đầy `try/catch`, và mọi lỗi có cùng một cấu trúc JSON. Lỗi do client thì trả 4xx kèm lý do. Lỗi bất ngờ thì trả 500 với câu chung, còn chi tiết ghi vào log.
:::
