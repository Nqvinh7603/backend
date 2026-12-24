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

**`@RestControllerAdvice`** gom việc đổi exception thành HTTP response về **một chỗ**: controller chỉ chứa luồng thành công, mọi endpoint trả lỗi **cùng format**. Nhiều handler cùng khớp thì chọn **kiểu exception gần nhất**.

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

## 1. Một advice trông thế nào?

Giống phòng chăm sóc khách hàng chung: mọi khiếu nại từ các phòng ban đều được trả lời theo một mẫu.

```java
@RestControllerAdvice
class GlobalExceptionHandler {
    @ExceptionHandler(OrderNotFoundException.class)
    ProblemDetail notFound(OrderNotFoundException e) { return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.getMessage()); }
    @ExceptionHandler(Exception.class)
    ProblemDetail unexpected(Exception e) { log.error("Unhandled", e); return ProblemDetail.forStatus(HttpStatus.INTERNAL_SERVER_ERROR); }
}
```

## 2. Nhiều handler cùng khớp thì ai thắng?

- Handler **trong chính controller** thắng advice.
- Trong một nơi, kiểu **gần nhất** thắng: `OrderNotFoundException` > `RuntimeException` > `Exception`. Không phụ thuộc thứ tự khai báo.

## 3. Custom exception nên viết thế nào?

Mỗi lỗi nghiệp vụ là exception **unchecked**, mang sẵn **mã lỗi**. Service chỉ việc ném; một handler cho lớp cha `BusinessException` là đủ, thêm lỗi mới không cần thêm handler.

## Câu hỏi nối tiếp

- **Vì sao unchecked?** Checked bắt mọi tầng khai báo `throws`, và `@Transactional` mặc định không rollback với nó.
- **Lỗi validate thì sao?** Bắt `MethodArgumentNotValidException`, trả danh sách field lỗi.
- **Bẫy:** "`@Valid` tự validate cả object lồng." Field lồng phải đánh `@Valid` mới kiểm.
