---
title: "Spring có những bean scope nào? Bean singleton có thread-safe không?"
level: mid
access: free
order: 50
tags: [bean-scope, singleton, thread-safety]
posts: [ioc-va-dependency-injection]
related: [spring-bean-lifecycle-beanpostprocessor, spring-jdk-dynamic-proxy-vs-cglib]
---

## Trả lời ngắn

Scope mặc định là `singleton` (một instance mỗi container), ngoài ra có `prototype` (mỗi lần lấy tạo mới) và các scope web `request`, `session`, `application`. Singleton không tự thread-safe: Spring chỉ đảm bảo một instance, còn nhiều request chạy song song trên cùng instance đó. Bean an toàn khi stateless; nếu cần state thì dùng biến cục bộ, object bất biến hoặc cấu trúc concurrent.

## Giải thích sâu

Lỗi kinh điển là lưu dữ liệu của request vào field:

```java
@Service
class ReportService {
    private Long currentUserId;          // BUG: mọi thread dùng chung
    void generate(Long userId) {
        this.currentUserId = userId;     // thread khác có thể ghi đè ở đây
        // ...
    }
}
```

Dưới tải, user A có thể nhận báo cáo của user B. Sửa: truyền qua tham số, hoặc nếu là bộ đếm thì dùng `AtomicLong`/`ConcurrentHashMap`. Dependency `final` được inject lúc khởi động thì an toàn vì chỉ đọc.

Bẫy thứ hai: inject bean `prototype` vào singleton. Việc inject chỉ xảy ra một lần khi singleton được tạo, nên singleton giữ mãi một instance prototype, mất ý nghĩa "mỗi lần một cái mới". Cách xử lý:

| Cách | Ghi chú |
|---|---|
| `ObjectProvider<T>.getObject()` | Gọn, khuyến nghị |
| `@Lookup` method | Spring override method bằng CGLIB |
| Scoped proxy (`proxyMode = TARGET_CLASS`) | Mỗi lời gọi method đi qua proxy và lấy instance theo scope |

Scope `request`/`session` khi inject vào singleton cũng cần scoped proxy; Spring Boot đã tự làm điều này cho các bean `@RequestScope`. Lưu ý Spring không gọi destroy callback cho bean prototype.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: `ThreadLocal` trong bean singleton có ổn không? Được, nhưng phải `remove()` vì thread pool tái dùng thread (và cẩn thận với virtual thread).
- Ý ghi điểm: `SimpleDateFormat` làm field singleton là bug thật; dùng `DateTimeFormatter` bất biến.
- Prototype không được Spring quản lý phá huỷ, nên tài nguyên phải tự đóng.
- **Hiểu lầm thường gặp:** "singleton của Spring là Singleton pattern". Pattern GoF là một instance mỗi ClassLoader; Spring singleton là một instance mỗi container và theo tên bean.
