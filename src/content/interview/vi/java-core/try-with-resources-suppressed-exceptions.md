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

try-with-resources **tự gọi `close()`** cho tài nguyên khi khối kết thúc, **dù thành công hay có lỗi**. Nếu cả thân khối và `close()` đều lỗi, **lỗi gốc vẫn được giữ**.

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
3. `catch`, `finally` chạy sau khi đã đóng.

## 1. Viết thế nào?

Giống cửa tự đóng: ra khỏi phòng là cửa tự sập, kể cả khi bạn chạy ra vì có cháy.

```java
try (Connection c = dataSource.getConnection();
     PreparedStatement ps = c.prepareStatement(SQL)) {
    ps.setLong(1, id);
    ps.executeQuery();
}   // đóng ps rồi tới c, kể cả khi executeQuery lỗi
```

## 2. Cách cũ với `finally` sai ở đâu?

```java
try { read(in); }
finally { in.close(); }  // close() lỗi thì lỗi của read() bị mất
```

Log chỉ còn "close failed", mất nguyên nhân thật. try-with-resources giữ lỗi gốc là lỗi chính.

## 3. Tự viết tài nguyên thì cần gì?

- Implement `AutoCloseable` và viết `close()`.
- `close()` nên gọi nhiều lần vẫn an toàn.
- Biến tài nguyên `null` thì bỏ qua, không gọi `close()`.

## Câu hỏi nối tiếp

- **Báo "Connection is not available, request timed out"?** Thường do quên đóng connection; bật `leakDetectionThreshold` của HikariCP để tìm.
- **Dùng Spring rồi còn cần không?** `JdbcTemplate` tự đóng connection, nhưng stream từ `Files.lines` vẫn phải đóng.
- **Bẫy:** "GC sẽ tự đóng file, connection." GC chạy lúc nào không biết; tài nguyên cạn trước khi GC tới.
