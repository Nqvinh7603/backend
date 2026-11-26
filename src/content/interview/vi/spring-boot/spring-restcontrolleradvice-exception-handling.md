---
title: "Vì sao nên xử lý lỗi bằng @RestControllerAdvice thay vì try-catch trong từng controller?"
level: junior
access: free
order: 170
tags: [error-handling, controller-advice, validation]
posts: [xu-ly-loi-spring-boot]
related: [spring-api-error-response-design, servlet-filter-vs-handlerinterceptor, transactional-self-invocation-rollback-rules]
---

## Trả lời ngắn

`@RestControllerAdvice` gom việc chuyển exception thành HTTP response về một chỗ: controller chỉ chứa luồng thành công, mọi endpoint trả lỗi cùng format, status code nhất quán và dễ test. Try-catch rải rác dẫn tới format lệch nhau, dễ quên log, dễ trả 200 kèm thông báo lỗi. Khi nhiều handler cùng khớp, Spring chọn handler có kiểu exception gần nhất trong cây kế thừa.

## Giải thích sâu

```java
@RestControllerAdvice
class GlobalExceptionHandler {
    @ExceptionHandler(OrderNotFoundException.class)
    ProblemDetail notFound(OrderNotFoundException e) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.getMessage());
    }
    @ExceptionHandler(MethodArgumentNotValidException.class)
    ProblemDetail invalid(MethodArgumentNotValidException e) {
        var pd = ProblemDetail.forStatus(HttpStatus.BAD_REQUEST);
        pd.setProperty("errors", e.getFieldErrors().stream()
            .map(f -> Map.of("field", f.getField(), "message", f.getDefaultMessage())).toList());
        return pd;
    }
    @ExceptionHandler(Exception.class)
    ProblemDetail unexpected(Exception e) {
        log.error("Unhandled", e);
        return ProblemDetail.forStatus(HttpStatus.INTERNAL_SERVER_ERROR);
    }
}
```

Quy tắc chọn handler: `ExceptionHandlerExceptionResolver` tìm trước trong chính controller (`@ExceptionHandler` cục bộ thắng), sau đó tới các advice theo `@Order`; trong mỗi nơi, chọn handler có kiểu khớp gần nhất (`OrderNotFoundException` thắng `RuntimeException`, thắng `Exception`). Nhiều advice thì đặt `@Order` rõ ràng, nếu không thứ tự không được đảm bảo.

Về validation: `@Valid` (Jakarta) kích hoạt validate tham số/nested object; `@Validated` (Spring) hỗ trợ thêm validation group và đặt ở class để bật validate tham số method (`@Min` trên `@RequestParam`, hoặc trong service). Lỗi `@RequestBody` ném `MethodArgumentNotValidException`; lỗi validate tham số method ném `HandlerMethodValidationException` (Spring 6.1+) hoặc `ConstraintViolationException`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: extends `ResponseEntityExceptionHandler` để có sẵn xử lý cho các exception chuẩn của Spring MVC.
- Bật `spring.mvc.problemdetails.enabled=true` để Boot trả RFC 9457 cho lỗi framework.
- Ý ghi điểm: lỗi nghiệp vụ dự đoán được log ở mức WARN không có stack trace; chỉ lỗi bất ngờ mới ERROR.
- **Hiểu lầm thường gặp:** "@Valid tự validate cả object lồng nhau". Field lồng phải được đánh `@Valid` thì mới cascade.
