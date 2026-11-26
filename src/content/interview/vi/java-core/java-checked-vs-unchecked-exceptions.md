---
title: "Checked và unchecked exception khác nhau thế nào? Tự tạo exception thì kế thừa lớp nào?"
level: junior
access: free
order: 130
tags: [exceptions, error-handling]
posts: [exception-trong-java]
related: [java-final-finally-finalize, try-with-resources-suppressed-exceptions, java-exception-performance-cost]
---

## Trả lời ngắn

Checked exception (kế thừa `Exception` nhưng không phải `RuntimeException`, như `IOException`, `SQLException`) bắt buộc phải `catch` hoặc khai báo `throws`, compiler kiểm tra. Unchecked exception (`RuntimeException` và lớp con, như `NullPointerException`, `IllegalArgumentException`) không bắt buộc. `Error` (`OutOfMemoryError`, `StackOverflowError`) là lỗi môi trường JVM, thường không nên bắt. Exception nghiệp vụ trong backend hiện đại thường kế thừa `RuntimeException`.

## Giải thích sâu

```
Throwable
├── Error                       (OOM, StackOverflow: không catch)
└── Exception                   (checked)
    ├── IOException, SQLException...
    └── RuntimeException        (unchecked)
        ├── NullPointerException, IllegalArgumentException...
        └── OrderNotFoundException (của bạn)
```

- `throw` là lệnh ném một exception cụ thể: `throw new IllegalArgumentException("amount < 0")`.
- `throws` nằm trong chữ ký method, khai báo method có thể ném checked exception nào.

Catch lớp con trước lớp cha: nếu `catch (Exception e)` đứng trước `catch (IOException e)`, khối sau không bao giờ tới được và compiler báo lỗi "already been caught". Nhiều exception cùng cách xử lý thì dùng multi-catch `catch (IOException | SQLException e)`.

### Gói exception đúng cách

```java
try {
    repository.save(order);
} catch (SQLException e) {
    throw new OrderPersistenceException("Cannot save order " + order.id(), e); // giữ cause
}
```

Luôn truyền `cause` để giữ stack trace gốc. Chọn checked khi caller thực sự có cách phục hồi (thử file khác, retry); chọn unchecked cho lỗi lập trình và lỗi nghiệp vụ mà tầng trên (ví dụ `@RestControllerAdvice`) xử lý tập trung. Spring cũng chuyển `SQLException` thành `DataAccessException` unchecked vì lý do này.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Vì sao lambda khó dùng với checked exception?" → interface hàm như `Function` không khai báo `throws`, phải bọc lại.
- Ý Senior: mỗi exception chỉ log một lần ở tầng xử lý cuối, tránh log rồi ném lại gây trùng log.
- Đặt tên theo ý nghĩa nghiệp vụ (`InsufficientBalanceException`), kèm mã lỗi để map ra HTTP status.
- **Hiểu lầm thường gặp:** "Bắt `Exception` chung cho an toàn". Nó nuốt cả bug lập trình và che giấu lỗi thật.
