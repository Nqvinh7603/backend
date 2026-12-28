---
title: "try-with-resources giải quyết vấn đề gì? Suppressed exception là gì?"
level: mid
access: pro
order: 520
subtopic: exceptions
tier: extended
tags: [exceptions, resources]
posts: [exception-trong-java]
related: [java-final-finally-finalize, java-checked-vs-unchecked-exceptions]
quiz:
  question: "Trong try-with-resources, thân khối ném `A`, sau đó `close()` ném `B`. Caller nhận được gì?"
  options:
    - "`B`, vì `close()` chạy sau cùng nên ghi đè"
    - "`B`, còn `A` thành suppressed"
    - "Không gì cả, cả hai bị nuốt sau khi đóng"
    - "`A`, còn `B` được gắn vào `A` làm suppressed"
  answer: 3
  why: "Exception của thân là chính, lỗi `close()` nằm trong `getSuppressed()`. Cách `finally` thủ công mới là cách để `B` đè mất lỗi gốc `A`."
  wrong:
    - "Đó là chuyện của `finally` thủ công. try-with-resources giữ lỗi của thân khối làm lỗi chính."
    - "Ngược lại: lỗi của thân khối là chính, lỗi từ `close()` mới bị gắn vào làm suppressed."
    - "Không lỗi nào bị nuốt: caller vẫn nhận `A`, và đọc được `B` qua `getSuppressed()`."
---

## Trả lời ngắn

try-with-resources tự gọi `close()` khi khối kết thúc, dù có lỗi hay không. Nếu `close()` cũng lỗi thì lỗi gốc vẫn được giữ.

```mermaid
flowchart TD
  O["Mở c rồi ps"] --> B["Thân try chạy"]
  B -->|"xong hoặc ném"| C["close ps rồi c<br/>thứ tự ngược"]
  C -->|"close cũng ném"| S["addSuppressed vào<br/>exception của thân"]
  C --> F["catch, finally chạy sau"]
```

**3 ý phải nói:**

1. Đóng theo thứ tự ngược lúc mở.
2. Lỗi của `close()` nằm trong `getSuppressed()`.
3. `catch`, `finally` chạy sau khi đóng.

## 1. Quên `close()` khi query lỗi làm cạn connection pool

HikariCP mặc định có 10 connection. Query ném exception trước dòng `close()` thì connection đó không về lại pool. Đủ mười lần như vậy, người gọi tiếp theo chờ 30 giây rồi nhận `Connection is not available, request timed out`.

```java
try (Connection c = dataSource.getConnection();
     PreparedStatement ps = c.prepareStatement(SQL)) {
    ps.setLong(1, id);
    ps.executeQuery();
}   // đóng ps rồi tới c, kể cả khi executeQuery lỗi
```

Viết như trên thì connection luôn được trả. `ps` mở sau nên đóng trước, vì nó còn cần `c`.

## 2. `close()` trong `finally` làm mất lỗi của `read()`

```java
try { read(in); }
finally { in.close(); }  // close() lỗi thì lỗi của read() bị mất
```

Exception ném từ `finally` thay thế exception đã ném trong `try`. Log chỉ còn lỗi đóng file, trong khi nguyên nhân nằm ở `read()`.

Với try-with-resources, caller nhận lỗi của `read()`. Lỗi `close()` được gắn vào đó bằng `addSuppressed`, và stack trace in nó ở dòng `Suppressed:`.

## 3. Class tự viết cần implement `AutoCloseable`

Có `close()` là dùng được trong `try (...)`. Nên viết sao cho gọi `close()` lần thứ hai không gây lỗi. Tài nguyên là `null` thì Java bỏ qua, không gọi `close()`.

## Câu hỏi nối tiếp

- **Tìm chỗ quên đóng connection thế nào?** Bật `leakDetectionThreshold` của HikariCP, log sẽ in stack trace của nơi đã mượn quá lâu.
- **Dùng Spring rồi còn cần không?** `JdbcTemplate` tự trả connection, còn stream từ `Files.lines` vẫn phải tự đóng.
- **Bẫy:** Trông vào GC để đóng file và connection. GC chạy theo bộ nhớ, nên heap còn trống thì pool đã cạn trước.
