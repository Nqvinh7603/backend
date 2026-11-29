---
title: "JDK dynamic proxy và CGLIB khác nhau thế nào? Spring Boot mặc định dùng loại nào?"
level: mid
access: free
order: 320
subtopic: aop-proxy
tags: [aop, proxy, cglib]
posts: [spring-aop-proxy-advice-va-bean-post-processor, reflection-annotation-va-annotation-processor]
related: [spring-aop-concepts-advice-order, transactional-self-invocation-rollback-rules, spring-bean-lifecycle-beanpostprocessor]
---

## Trả lời ngắn

**JDK dynamic proxy** tạo class mới **implement cùng interface** với bean: chỉ chặn được method trên interface, không ép kiểu về class gốc được. **CGLIB** tạo **subclass** của class bean: chặn được cả class không có interface, nhưng bó tay với class/method `final` hoặc `private`. Spring Boot mặc định **`spring.aop.proxy-target-class=true`**, tức dùng **CGLIB** kể cả khi có interface.

## 1. Proxy hoạt động thế nào?

Caller giữ tham chiếu tới **proxy**. Proxy chạy chuỗi interceptor (transaction, security, cache…) rồi mới gọi object thật.

## 2. Hai loại khác nhau ra sao?

| Tiêu chí | JDK dynamic proxy | CGLIB |
|---|---|---|
| Cơ chế | `java.lang.reflect.Proxy` + `InvocationHandler` | Sinh subclass bằng bytecode (Spring đóng gói sẵn) |
| Yêu cầu | Bean có interface | Class không `final` |
| Không chặn được | Method ngoài interface | Method `final`, `private`, `static` |
| Inject theo class cụ thể | Lỗi `BeanNotOfRequiredTypeException` | Được |

## 3. Vì sao Boot chọn CGLIB?

Để tránh một lỗi rất phổ biến: inject theo **class cụ thể** thay vì interface. Với JDK proxy, bean thật nằm sau một class lạ chỉ implement interface, nên inject `OrderServiceImpl` sẽ lỗi.

Kotlin: class mặc định `final`, cần plugin **`kotlin-spring`** (all-open) cho CGLIB.

## 4. Hệ quả hay bị quên?

Proxy chỉ chặn lời gọi **đi qua nó**. `this.otherMethod()` gọi thẳng object thật:

```java
public void placeOrder() { this.saveAudit(); }      // gọi nội bộ, bỏ qua proxy
@Transactional public void saveAudit() { ... }      // không có transaction
```

Đây là gốc của bẫy **self-invocation** với `@Transactional`, `@Async`, `@Cacheable`.

## Tóm tắt

- JDK proxy: theo interface; CGLIB: theo subclass.
- Spring Boot mặc định CGLIB.
- CGLIB không chặn được `final`/`private`/`static`.
- Gọi `this.method()` bỏ qua proxy.

## Câu hỏi nối tiếp

- **`@Transactional` trên method `private`?** Không tác dụng: proxy không override được method private.
- **Kiểm tra loại proxy?** `AopUtils.isCglibProxy(bean)`, hoặc tên class kiểu `OrderService$$SpringCGLIB$$0` khi debug.
- **Constructor có bị gọi hai lần?** Không. CGLIB dùng Objenesis để tạo proxy mà không gọi constructor gốc.
- **Bẫy:** "Có interface thì Spring Boot dùng JDK proxy." Đúng với Spring Framework thuần, sai với Spring Boot mặc định.

::::deep[Proxy trong native image]
Với GraalVM native image, class proxy được sinh lúc build (AOT), không sinh lúc chạy. Vì vậy cấu hình nào quyết định có proxy hay không (điều kiện, profile) phải xác định được từ lúc build.
::::
