---
title: "Vì sao nên xử lý lỗi bằng @RestControllerAdvice thay vì try-catch trong từng controller?"
level: junior
access: free
order: 340
subtopic: web-mvc
tags: [error-handling, controller-advice, validation]
posts: [xu-ly-loi-spring-boot]
related: [spring-api-error-response-design, servlet-filter-vs-handlerinterceptor, transactional-self-invocation-rollback-rules]
quiz:
  question: "Advice có handler cho `RuntimeException` và cho `OrderNotFoundException extends RuntimeException`. Khi ném `OrderNotFoundException`, handler nào chạy?"
  options:
    - "Handler được khai báo trước trong file"
    - "Handler `RuntimeException`, vì nó tổng quát hơn"
    - "Handler `OrderNotFoundException`, vì kiểu gần nhất thắng"
    - "Cả hai handler chạy lần lượt"
  answer: 2
  why: "Spring chọn handler có kiểu exception gần nhất trong cây kế thừa, không theo thứ tự khai báo. Mỗi exception chỉ được một handler xử lý."
---

## Trả lời ngắn

**`@RestControllerAdvice`** gom việc đổi exception thành HTTP response về **một chỗ**: controller chỉ chứa luồng thành công, mọi endpoint trả lỗi **cùng format**. Nhiều handler cùng khớp thì Spring chọn **kiểu exception gần nhất**.

```mermaid
flowchart TD
  C["Controller<br/>chỉ luồng thành công"] -->|"ném exception"| A["@RestControllerAdvice"]
  A -->|"OrderNotFoundException"| N["404 ProblemDetail"]
  A -->|"MethodArgumentNotValidException"| V["400 kèm errors"]
  A -->|"Exception chung"| E["500, log ERROR"]
```

**3 ý phải nói:**

1. Một advice, **một format lỗi** cho mọi endpoint; try-catch rải rác dẫn tới format lệch, quên log, thậm chí **200 kèm lỗi**.
2. Nhiều handler cùng khớp: **handler cục bộ thắng**, rồi **kiểu exception gần nhất** trong cây kế thừa.
3. Service ném **custom exception unchecked** mang mã lỗi; handler `Exception` chung **log ERROR, trả 500 không lộ chi tiết**.

## 1. Một advice trông thế nào?

```java
@RestControllerAdvice
class GlobalExceptionHandler {
    @ExceptionHandler(OrderNotFoundException.class)
    ProblemDetail notFound(OrderNotFoundException e) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.getMessage());   // 404
    }
    @ExceptionHandler(Exception.class)
    ProblemDetail unexpected(Exception e) {
        log.error("Unhandled", e);
        return ProblemDetail.forStatus(HttpStatus.INTERNAL_SERVER_ERROR);                // 500, không lộ chi tiết
    }
}
```

Lỗi validate (`MethodArgumentNotValidException`) thì thêm property `errors` liệt kê `field` và `message`.

## 2. Nhiều handler cùng khớp thì ai thắng?

- `@ExceptionHandler` **trong chính controller** thắng advice.
- Sau đó tới các advice theo **`@Order`**; nhiều advice mà không đặt order thì thứ tự không được đảm bảo.
- Trong mỗi nơi, kiểu **gần nhất** thắng: `OrderNotFoundException` > `RuntimeException` > `Exception`.

## 3. `@Valid` khác `@Validated` thế nào?

| Tiêu chí | `@Valid` (Jakarta) | `@Validated` (Spring) |
|---|---|---|
| Dùng cho | Tham số, object lồng | Validation group; đặt ở class để validate tham số method |
| Lỗi `@RequestBody` | `MethodArgumentNotValidException` | |
| Lỗi tham số method | `HandlerMethodValidationException` (Spring 6.1+) hoặc `ConstraintViolationException` | |

## 4. Custom exception nên viết thế nào?

Mỗi lỗi nghiệp vụ là một exception **unchecked**, mang sẵn **mã lỗi**. Service chỉ việc ném; advice quyết định status và body.

```java
public class OrderNotFoundException extends BusinessException {
    public OrderNotFoundException(long id) {
        super(ErrorCode.ORDER_NOT_FOUND, "Order not found: " + id);   // ErrorCode có sẵn status 404
    }
}
orderRepo.findById(id).orElseThrow(() -> new OrderNotFoundException(id));
```

Một handler cho `BusinessException` là đủ cho mọi lỗi nghiệp vụ: thêm lỗi mới không cần thêm handler.

## Câu hỏi nối tiếp

- **Có sẵn xử lý cho exception chuẩn của Spring MVC?** Kế thừa `ResponseEntityExceptionHandler`.
- **Lỗi framework trả RFC 9457?** Bật `spring.mvc.problemdetails.enabled=true`.
- **Log mức nào?** Lỗi nghiệp vụ dự đoán được: WARN, không stack trace; chỉ lỗi bất ngờ mới ERROR.
- **Vì sao custom exception là unchecked?** Checked exception buộc mọi tầng khai báo `throws`, và theo mặc định `@Transactional` không rollback với nó.
- **Bẫy:** "`@Valid` tự validate cả object lồng nhau." Field lồng phải được đánh `@Valid` thì mới cascade.
