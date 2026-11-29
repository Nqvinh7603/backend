---
title: "Spring có những bean scope nào? Bean singleton có thread-safe không?"
level: mid
access: free
order: 160
subtopic: ioc-beans
tags: [bean-scope, singleton, thread-safety]
posts: [ioc-va-dependency-injection]
related: [spring-bean-lifecycle-beanpostprocessor, spring-jdk-dynamic-proxy-vs-cglib]
---

## Trả lời ngắn

Mặc định là **singleton**: một instance cho mỗi container. Singleton **không tự thread-safe**: Spring chỉ đảm bảo có một instance, còn nhiều request vẫn chạy song song trên instance đó. Bean an toàn khi **stateless** (không giữ dữ liệu của request trong field).

## 1. Spring có những scope nào?

| Scope | Số instance | Dùng khi |
|---|---|---|
| `singleton` (mặc định) | Một cho mỗi container | Service, repository, controller |
| `prototype` | Mỗi lần lấy tạo mới | Object có state ngắn hạn |
| `request` | Một cho mỗi HTTP request | Dữ liệu gắn với request |
| `session` | Một cho mỗi HTTP session | Giỏ hàng, tuỳ chọn người dùng |
| `application` | Một cho mỗi `ServletContext` | Hiếm dùng |

## 2. Singleton không thread-safe thì lỗi trông thế nào?

Lỗi kinh điển: lưu dữ liệu của request vào **field**.

```java
@Service
class ReportService {
    private Long currentUserId;          // BUG: mọi thread dùng chung
    void generate(Long userId) {
        this.currentUserId = userId;     // thread khác có thể ghi đè ngay đây
        // ... user A nhận báo cáo của user B
    }
}
```

Cách sửa:

- **Truyền qua tham số** hoặc biến cục bộ (mỗi thread một bản).
- **Bộ đếm, cache dùng chung**: `AtomicLong`, `ConcurrentHashMap`.
- **Dependency `final`** inject lúc khởi động thì an toàn, vì chỉ đọc.

## 3. Inject prototype vào singleton có gì sai?

Inject chỉ xảy ra **một lần**, lúc tạo singleton. Singleton vì vậy giữ mãi một instance prototype, mất ý nghĩa "mỗi lần một cái mới".

| Cách lấy instance mới | Ghi chú |
|---|---|
| `ObjectProvider<T>.getObject()` | Gọn, nên dùng |
| Method `@Lookup` | Spring override method bằng CGLIB |
| Scoped proxy (`proxyMode = TARGET_CLASS`) | Mỗi lời gọi method đi qua proxy, lấy instance theo scope |

Bean `request`/`session` inject vào singleton cũng cần scoped proxy; `@RequestScope` và `@SessionScope` đã tự bật sẵn.

## Tóm tắt

- Scope mặc định là singleton: một instance mỗi container.
- Singleton không tự thread-safe; giữ bean stateless.
- State cần chia sẻ: biến cục bộ, object bất biến, hoặc cấu trúc concurrent.
- Prototype trong singleton chỉ được inject một lần; dùng `ObjectProvider`.
- Spring không gọi destroy callback cho prototype.

## Câu hỏi nối tiếp

- **`ThreadLocal` trong bean singleton có ổn không?** Được, nhưng phải `remove()` vì thread pool tái dùng thread; với virtual thread, số thread rất lớn nên càng cẩn thận về bộ nhớ.
- **Ví dụ bug thật?** `SimpleDateFormat` làm field của singleton; thay bằng `DateTimeFormatter` (bất biến).
- **Prototype có cần tự dọn không?** Có. Spring không quản lý phá huỷ prototype, tài nguyên phải tự đóng.
- **Thực tế bạn dùng scope nào?** Gần như mọi bean là singleton. `prototype` cho object có state ngắn hạn như builder, parser. `request` chỉ khi thật cần dữ liệu theo request (tenant, user hiện tại); thường truyền tường minh qua tham số vẫn dễ test hơn.
- **Bẫy:** "Singleton của Spring là Singleton pattern." Pattern GoF là một instance mỗi ClassLoader; Spring là một instance mỗi container, theo tên bean.
