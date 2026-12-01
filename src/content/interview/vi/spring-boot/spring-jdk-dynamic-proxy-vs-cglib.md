---
title: "JDK dynamic proxy và CGLIB khác nhau thế nào? Spring Boot mặc định dùng loại nào?"
level: mid
access: free
order: 420
subtopic: aop-proxy
tags: [aop, proxy, cglib]
posts: [spring-aop-proxy-advice-va-bean-post-processor, reflection-annotation-va-annotation-processor]
related: [spring-aop-concepts-advice-order, transactional-self-invocation-rollback-rules, spring-bean-lifecycle-beanpostprocessor]
quiz:
  question: "Trong `OrderService`, `placeOrder()` gọi `this.saveAudit()`, một method `@Transactional(propagation = REQUIRES_NEW)` cùng class. Transaction mới có được mở không?"
  options:
    - "Không: gọi qua `this` bỏ qua proxy nên advice không chạy"
    - "Có, vì Boot mặc định dùng CGLIB nên chặn được cả `this`"
    - "Có, nếu `OrderService` implement một interface"
    - "Không, vì `REQUIRES_NEW` chỉ chạy với JDK proxy"
  answer: 0
  why: "Cả JDK proxy lẫn CGLIB đều bọc từ bên ngoài; lời gọi nội bộ qua `this` đi thẳng vào object gốc. CGLIB là subclass nhưng vẫn chuyển lời gọi sang target nên không chặn được self-invocation."
---

## Trả lời ngắn

**JDK dynamic proxy** implement **cùng interface** với bean; **CGLIB** tạo **subclass** của class bean. Spring Boot mặc định **`spring.aop.proxy-target-class=true`**, tức dùng **CGLIB** kể cả khi có interface.

```mermaid
flowchart TD
  C["Caller"] --> P["Proxy<br/>chạy advice"]
  P --> B["Bean gốc"]
  B -->|"this.method()"| X["Bỏ qua proxy"]
  J["JDK proxy"] -.->|"implement interface"| P
  G["CGLIB, mặc định Boot"] -.->|"subclass của bean"| P
```

**3 ý phải nói:**

1. **JDK proxy** theo **interface**: chỉ chặn method trên interface, inject theo class cụ thể thì lỗi `BeanNotOfRequiredTypeException`.
2. **CGLIB** theo **subclass**: chặn được class không có interface, nhưng **không chặn `final`/`private`/`static`**.
3. Gọi **`this.method()`** trong cùng class **bỏ qua proxy**, nên advice (ví dụ `@Transactional`) không chạy.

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

## Câu hỏi nối tiếp

- **`@Transactional` trên method `private`?** Không tác dụng: proxy không override được method private.
- **Kiểm tra loại proxy?** `AopUtils.isCglibProxy(bean)`, hoặc tên class kiểu `OrderService$$SpringCGLIB$$0` khi debug.
- **Constructor có bị gọi hai lần?** Không. CGLIB dùng Objenesis để tạo proxy mà không gọi constructor gốc.
- **Bẫy:** "Có interface thì Spring Boot dùng JDK proxy." Đúng với Spring Framework thuần, sai với Spring Boot mặc định.

::::deep[Proxy trong native image]
Với GraalVM native image, class proxy được sinh lúc build (AOT), không sinh lúc chạy. Vì vậy cấu hình nào quyết định có proxy hay không (điều kiện, profile) phải xác định được từ lúc build.
::::
