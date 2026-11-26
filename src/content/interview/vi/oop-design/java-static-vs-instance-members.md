---
title: "Static và instance member khác nhau thế nào? Vì sao static mutable state nguy hiểm trong Spring?"
level: junior
access: free
order: 30
tags: [oop, static, spring]
posts: [lap-trinh-huong-doi-tuong]
related: [java-class-object-constructor, singleton-pattern-java-spring]
---

## Trả lời ngắn

Member `static` thuộc về class (một bản duy nhất trên mỗi classloader), member instance thuộc về từng object. Method static không có `this`, nên không gọi trực tiếp method/field instance được, phải có một object. `main` là static vì JVM cần gọi nó trước khi có object nào. Static mutable state là state toàn cục dùng chung giữa mọi thread và request, nên dễ gây race condition, rò dữ liệu giữa user và khó test.

## Giải thích sâu

```java
class Counter {
    static int total;      // chung cho mọi object
    int mine;              // riêng từng object
    static void reset() {
        total = 0;
        // mine = 0;       // lỗi: không có this
        new Counter().mine = 0; // phải qua object
    }
}
```

### Vấn đề của static mutable state trong ứng dụng Spring
- **Concurrency**: Tomcat xử lý request trên nhiều thread; `static Map cache = new HashMap<>()` bị ghi đồng thời gây mất dữ liệu hoặc vòng lặp vô hạn (HashMap Java 7).
- **Rò dữ liệu**: lưu "user hiện tại" vào biến static là user A thấy dữ liệu của user B.
- **Test**: state sống qua các test, test chạy theo thứ tự khác là fail; không mock/thay thế được.
- **Vòng đời**: Spring không quản lý được (không `@PreDestroy`, không cấu hình theo profile), và nhiều classloader (hot reload) tạo nhiều bản.

Thay bằng: bean singleton có state thread-safe (`ConcurrentHashMap`, Caffeine), state theo request (`@RequestScope`, tham số method), hoặc lưu ngoài (Redis, DB). Static chỉ nên dùng cho hằng số (`static final` bất biến) và hàm thuần không state (utility).

## Mẹo trả lời / Câu hỏi nối tiếp

- Method static không override được, chỉ bị "hide": gọi theo kiểu khai báo, không theo kiểu runtime.
- `ThreadLocal` static cũng là state ẩn; với thread pool phải `remove()` nếu không sẽ rò sang request sau.
- Ý ghi điểm: "static là global variable có tên lịch sự" — khó inject, khó test, khó scale ngang (mỗi instance một bản).
- **Hiểu lầm thường gặp:** "`static final List` là bất biến". `final` chỉ cố định tham chiếu, list vẫn thêm/xoá được; dùng `List.of`.
