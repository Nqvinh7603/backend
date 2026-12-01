---
title: "try-with-resources giải quyết vấn đề gì? Suppressed exception là gì?"
level: mid
access: free
order: 520
subtopic: exceptions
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
---

## Trả lời ngắn

try-with-resources **tự gọi `close()`** cho mọi tài nguyên `AutoCloseable` khi khối kết thúc, **dù thành công hay có exception**, theo **thứ tự ngược** lúc mở. Nếu cả thân và `close()` đều ném, lỗi `close()` thành **suppressed**, **không mất lỗi gốc**.

```mermaid
flowchart TD
  O["Mở c rồi ps"] --> B["Thân try chạy"]
  B -->|"xong hoặc ném"| C["close ps rồi c<br/>thứ tự ngược"]
  C -->|"close cũng ném"| S["addSuppressed vào<br/>exception của thân"]
  C --> F["catch, finally chạy sau"]
```

**3 ý phải nói:**

1. Tự gọi **`close()`** cho mọi `AutoCloseable` **dù thành công hay ném**, theo **thứ tự ngược** lúc mở.
2. Thân và `close()` cùng ném: **exception của thân là chính**, lỗi `close()` thành **suppressed** (`getSuppressed()`); `finally` thủ công thì **mất lỗi gốc**.
3. **`catch`/`finally` chạy sau khi đã đóng**; tài nguyên `null` bị bỏ qua; tự viết thì implement `AutoCloseable`, `close()` nên idempotent.

## 1. Viết thế nào?

```java
try (Connection c = dataSource.getConnection();
     PreparedStatement ps = c.prepareStatement(SQL)) {
    ps.setLong(1, id);
    try (ResultSet rs = ps.executeQuery()) { ... }
}   // đóng ps rồi mới tới c, kể cả khi executeQuery ném
```

## 2. Cách cũ với `finally` sai ở đâu?

```java
InputStream in = null;
try { in = open(); read(in); }
finally { if (in != null) in.close(); }   // close() ném thì exception của read() bị mất
```

Exception trong `finally` **thay thế** exception gốc: log chỉ còn "close failed", mất nguyên nhân thật. try-with-resources sửa đúng chỗ này bằng `Throwable.addSuppressed`.

## 3. Chi tiết nào đáng nhớ?

- **Biến tài nguyên ngầm `final`**; từ Java 9 dùng được biến effectively final khai báo trước: `try (conn) { ... }`.
- **`catch` và `finally`** đi kèm chạy **sau** khi tài nguyên đã đóng.
- **Tài nguyên `null`** thì bỏ qua, không gọi `close()`.
- **Tự viết class tài nguyên**: implement `AutoCloseable`, `close()` nên idempotent (gọi nhiều lần vẫn an toàn).

## 4. `Closeable` khác `AutoCloseable`?

| Tiêu chí | `AutoCloseable` | `Closeable` |
|---|---|---|
| Quan hệ | interface gốc | interface con, dành cho I/O |
| `close()` ném | `Exception` | `IOException` |
| Idempotent | khuyến khích | bắt buộc |

## Câu hỏi nối tiếp

- **HikariCP báo "Connection is not available, request timed out"?** Thường do quên đóng connection trong JDBC thủ công; bật `leakDetectionThreshold` để tìm.
- **Dùng Spring thì còn cần không?** `JdbcTemplate`/JPA tự quản connection, nhưng stream từ `Files.lines` hay `repository.streamAll()` vẫn phải đóng.
- **Bẫy:** "GC sẽ tự đóng file/connection." GC không đảm bảo thời điểm; tài nguyên hệ điều hành cạn trước khi GC chạy.
