---
title: "JDK dynamic proxy và CGLIB khác nhau thế nào? Spring Boot mặc định dùng loại nào?"
level: mid
access: free
order: 120
tags: [aop, proxy, cglib]
posts: [spring-aop-proxy-advice-va-bean-post-processor, reflection-annotation-va-annotation-processor]
related: [spring-aop-concepts-advice-order, transactional-self-invocation-rollback-rules, spring-bean-lifecycle-beanpostprocessor]
---

## Trả lời ngắn

JDK dynamic proxy tạo một class mới implement cùng interface với bean, nên chỉ chặn được method khai báo trên interface và không ép kiểu về class gốc được. CGLIB tạo subclass của chính class bean, nên chặn được cả class không có interface, nhưng không áp dụng cho class/method `final` hoặc `private`. Spring Boot mặc định `spring.aop.proxy-target-class=true`, tức là dùng CGLIB kể cả khi bean có interface.

## Giải thích sâu

Cả hai đều theo cùng một mô hình: caller giữ tham chiếu tới proxy; proxy chạy chuỗi interceptor (transaction, security, cache...) rồi gọi object thật.

| | JDK dynamic proxy | CGLIB |
|---|---|---|
| Cơ chế | `java.lang.reflect.Proxy` + `InvocationHandler` | Sinh subclass bằng bytecode (Spring tự đóng gói CGLIB) |
| Yêu cầu | Bean phải có interface | Class không `final`, có constructor dùng được |
| Không chặn được | Method ngoài interface | Method `final`, `private`, `static` |
| Inject theo class cụ thể | Lỗi `BeanNotOfRequiredTypeException` | Được |

Vì sao Boot chọn CGLIB mặc định: để tránh lỗi khi ai đó inject theo class cụ thể thay vì interface, một lỗi rất phổ biến. Với Kotlin, class mặc định `final`, nên cần plugin `kotlin-spring` (all-open) để CGLIB hoạt động.

Hệ quả quan trọng: proxy chỉ chặn lời gọi đi **qua** nó. Gọi `this.otherMethod()` bên trong bean là gọi thẳng object thật, nên `@Transactional`, `@Async`, `@Cacheable` trên method đó bị bỏ qua. Đây là nguồn gốc của bẫy self-invocation.

Có thể kiểm tra loại proxy bằng `AopUtils.isCglibProxy(bean)` hoặc nhìn tên class kiểu `OrderService$$SpringCGLIB$$0` khi debug.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: vì sao `@Transactional` trên method `private` không có tác dụng? Proxy không override được method private.
- Ý ghi điểm: CGLIB dùng Objenesis nên constructor của class gốc không bị gọi lần hai cho proxy.
- Với GraalVM native image, proxy được sinh lúc build (AOT), nên cấu hình phải xác định được trước.
- **Hiểu lầm thường gặp:** "có interface thì Spring Boot dùng JDK proxy". Đúng với Spring Framework thuần, sai với Spring Boot mặc định.
