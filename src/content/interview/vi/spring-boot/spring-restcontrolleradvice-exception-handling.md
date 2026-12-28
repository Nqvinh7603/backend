---
title: "Vì sao nên xử lý lỗi bằng @RestControllerAdvice thay vì try-catch trong từng controller?"
level: junior
access: pro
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
  wrong:
    - "Thứ tự khai báo trong file không được xét. Spring so độ gần giữa exception bị ném và kiểu mà handler nhận."
    - "Handler tổng quát chỉ là lưới đỡ khi không có handler nào cụ thể hơn khớp."
    - "Mỗi exception chỉ được đúng một handler xử lý và tạo ra một response."
---

## Trả lời ngắn

`@RestControllerAdvice` gom việc đổi exception thành HTTP response về một class. Controller chỉ còn luồng thành công, mọi endpoint trả lỗi cùng format. Nhiều handler cùng khớp thì kiểu exception gần nhất được chọn.

```mermaid
flowchart TD
  C["Controller<br/>chỉ luồng thành công"] -->|"ném exception"| A["@RestControllerAdvice"]
  A -->|"OrderNotFoundException"| N["404 ProblemDetail"]
  A -->|"MethodArgumentNotValidException"| V["400 kèm errors"]
  A -->|"Exception chung"| E["500, log ERROR"]
```

**3 ý phải nói:**

1. Một advice, một format lỗi.
2. Kiểu exception gần nhất thắng.
3. Handler chung trả 500, không lộ chi tiết.

## 1. Gom `try-catch` của các controller vào một advice

Ba endpoint cùng gọi `orderService.get(id)`, mỗi nơi tự bắt `OrderNotFoundException`. Nơi trả `{"error": ...}`, nơi trả `{"message": ...}`, nơi quên bắt thì client nhận 500. Đưa phần đó vào advice thì controller không cần `try-catch` nữa:

```java
@RestControllerAdvice
class GlobalExceptionHandler {
    @ExceptionHandler(OrderNotFoundException.class)
    ProblemDetail notFound(OrderNotFoundException e) { return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.getMessage()); }
    @ExceptionHandler(Exception.class)
    ProblemDetail unexpected(Exception e) { log.error("Unhandled", e); return ProblemDetail.forStatus(HttpStatus.INTERNAL_SERVER_ERROR); }
}
```

Handler cuối ghi log đầy đủ nhưng chỉ trả status 500, để client không thấy stack trace hay câu SQL.

## 2. Handler có kiểu exception gần nhất được chọn

Ném `OrderNotFoundException` thì cả hai handler trên đều khớp. Spring chọn handler `OrderNotFoundException` vì kiểu đó gần hơn `Exception`, dù bạn khai báo nó ở đầu hay cuối class. Mỗi exception chỉ có một handler chạy. Riêng `@ExceptionHandler` viết ngay trong controller thì được xét trước advice.

Handler `Exception` cũng bắt cả lỗi của Spring, ví dụ gọi sai HTTP method đáng ra là 405 lại thành 500. Cho advice kế thừa `ResponseEntityExceptionHandler` để giữ đúng các mã này.

## 3. Exception nghiệp vụ kế thừa `BusinessException`

Cho mỗi lỗi nghiệp vụ một class unchecked, kế thừa `BusinessException` và mang sẵn mã lỗi cùng status. Advice chỉ cần một handler cho lớp cha. Sau này thêm lỗi hết hàng thì viết thêm một class exception, không phải sửa advice.

## Câu hỏi nối tiếp

- **Vì sao nên dùng unchecked?** Checked exception bắt các tầng khai báo `throws`, và `@Transactional` mặc định không rollback với nó.
- **Lỗi validate trả thế nào?** Xử lý `MethodArgumentNotValidException`, trả 400 kèm danh sách field sai.
- **Bẫy:** `@Valid` trên request không tự kiểm object lồng bên trong. Quên đánh `@Valid` ở field lồng thì dữ liệu sai vẫn lọt vào service.
