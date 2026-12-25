---
title: "JDK dynamic proxy và CGLIB khác nhau thế nào? Spring Boot mặc định dùng loại nào?"
level: mid
access: pro_only
order: 440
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
  wrong:
    - "CGLIB tạo lớp con nhưng vẫn chuyển lời gọi sang object gốc. Bên trong object gốc, `this` không phải là proxy."
    - "Có interface thì cũng chỉ đổi loại proxy. Proxy nào cũng bọc từ ngoài, lời gọi qua `this` không đi qua nó."
    - "Propagation không phụ thuộc loại proxy. `REQUIRES_NEW` chạy với cả hai, miễn lời gọi đi qua proxy."
---

## Trả lời ngắn

**JDK dynamic proxy** implement **cùng interface** với bean; **CGLIB** tạo **lớp con** của class bean. Spring Boot mặc định dùng **CGLIB** kể cả khi có interface (`spring.aop.proxy-target-class=true`).

```mermaid
flowchart TD
  C["Caller"] --> P["Proxy<br/>chạy advice"]
  P --> B["Bean gốc"]
  B -->|"this.method()"| X["Bỏ qua proxy"]
  J["JDK proxy"] -.->|"implement interface"| P
  G["CGLIB, mặc định Boot"] -.->|"subclass của bean"| P
```




**3 ý phải nói:**

1. JDK proxy theo interface, CGLIB theo lớp con.
2. CGLIB không chặn `final`, `private`.
3. Gọi `this.method()` bỏ qua proxy.

## 1. Proxy hoạt động thế nào?

Giống thư ký đứng trước phòng giám đốc: mọi cuộc gọi qua thư ký mới được ghi sổ (transaction, security), còn giám đốc tự nói chuyện với chính mình thì thư ký không biết.

Caller giữ tham chiếu tới **proxy**; proxy chạy các interceptor rồi mới gọi object thật.

## 2. Hai loại khác nhau ra sao?

| | JDK dynamic proxy | CGLIB |
|---|---|---|
| Cơ chế | Implement interface | Sinh lớp con |
| Yêu cầu | Có interface | Class không `final` |
| Không chặn được | Method ngoài interface | Method `final`, `private`, `static` |
| Inject theo class cụ thể | Lỗi | Được |

Boot chọn CGLIB để inject theo class cụ thể không bị lỗi.

## 3. Hệ quả hay bị quên?

```java
public void placeOrder() { this.saveAudit(); }   // gọi nội bộ, bỏ qua proxy
@Transactional(propagation = REQUIRES_NEW)
public void saveAudit() { ... }                    // không có transaction mới
```

Cả hai loại proxy đều bọc **từ bên ngoài**, nên lời gọi qua `this` không đi qua advice.

## Câu hỏi nối tiếp

- **`@Transactional` trên method `private`?** Không tác dụng.
- **Kotlin cần gì?** Plugin `kotlin-spring` vì class mặc định `final`.
- **Bẫy:** "Có interface thì Boot dùng JDK proxy." Đúng với Spring thuần, sai với Boot mặc định.
