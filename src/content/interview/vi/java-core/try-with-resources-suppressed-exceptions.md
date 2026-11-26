---
title: "try-with-resources giải quyết vấn đề gì? Suppressed exception là gì?"
level: mid
access: free
order: 260
tags: [exceptions, resources]
posts: [exception-trong-java]
related: [java-final-finally-finalize, java-checked-vs-unchecked-exceptions]
---

## Trả lời ngắn

try-with-resources tự gọi `close()` cho mọi tài nguyên implement `AutoCloseable` (connection, stream, file) khi khối kết thúc, dù thành công hay có exception, theo thứ tự ngược với lúc mở. Nó thay cho khối `finally` thủ công vừa dài vừa dễ sai. Nếu cả thân `try` và `close()` đều ném exception, exception của thân được giữ làm chính, exception của `close()` được đính kèm vào nó dưới dạng suppressed, lấy bằng `getSuppressed()`, nên không mất lỗi gốc.

## Giải thích sâu

```java
try (Connection c = dataSource.getConnection();
     PreparedStatement ps = c.prepareStatement(SQL)) {
    ps.setLong(1, id);
    try (ResultSet rs = ps.executeQuery()) { ... }
} // đóng ps rồi mới tới c, kể cả khi executeQuery ném
```

Cách cũ với `finally`:

```java
InputStream in = null;
try { in = open(); read(in); }
finally { if (in != null) in.close(); }  // nếu close() ném, exception từ read() bị mất
```

Ở cách cũ, exception trong `finally` thay thế exception gốc, log chỉ còn thấy "close failed" thay vì nguyên nhân thật. try-with-resources sửa đúng điểm đó bằng `Throwable.addSuppressed`.

Chi tiết đáng nhớ:
- Biến tài nguyên ngầm `final`; từ Java 9 có thể dùng biến effectively final khai báo trước: `try (conn) { ... }`.
- `catch` và `finally` đi kèm chạy sau khi tài nguyên đã đóng.
- Tài nguyên `null` thì bỏ qua, không gọi `close()`.
- Tự viết class quản lý tài nguyên thì implement `AutoCloseable`, `close()` nên idempotent.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý Senior: rò rỉ connection pool (HikariCP báo "Connection is not available, request timed out") thường do quên đóng connection ở code JDBC thủ công; bật `leakDetectionThreshold` để tìm.
- Trong Spring thường không tự mở connection mà để `JdbcTemplate`/JPA quản lý; nhưng stream từ `Files.lines` hay `repository.streamAll()` vẫn phải đóng.
- Hỏi tiếp: "`Closeable` khác `AutoCloseable`?" → `Closeable` là lớp con dành cho I/O, `close()` ném `IOException` và yêu cầu idempotent.
- **Hiểu lầm thường gặp:** "GC sẽ tự đóng file/connection". GC không đảm bảo thời điểm, tài nguyên hệ điều hành cạn trước khi GC chạy.
