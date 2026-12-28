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

JDK dynamic proxy implement cùng interface với bean, còn CGLIB sinh ra một lớp con của class bean. Spring Boot mặc định dùng CGLIB, kể cả khi bean có interface (`spring.aop.proxy-target-class=true`).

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

## 1. JDK proxy không inject được theo class cụ thể

Class `OrderServiceImpl` implement `OrderService`, có method `@Transactional` và được Spring bọc bằng JDK proxy. Object nằm trong context lúc này chỉ biết interface `OrderService`. Controller nào khai báo tham số kiểu `OrderServiceImpl` thì app không khởi động được, vì proxy không thuộc class đó.

CGLIB sinh lớp con của `OrderServiceImpl`, nên inject theo interface hay theo class đều chạy. Đó là lý do Boot chọn nó làm mặc định.

## 2. CGLIB không override được method `final`

Lớp con chỉ chạy được advice ở những method nó override. Method `final`, `private` và `static` không override được, nên gắn `@Transactional` lên đó không có tác dụng. Class `final` thì CGLIB không tạo nổi lớp con và Spring báo lỗi lúc khởi động.

Nên giữ mặc định của Boot và tránh `final` trên bean cần AOP. JDK proxy vẫn hợp khi bạn chỉ làm việc qua interface.

## 3. `this.saveAudit()` không mở transaction mới

```java
public void placeOrder() { this.saveAudit(); }   // gọi nội bộ, bỏ qua proxy
@Transactional(propagation = REQUIRES_NEW)
public void saveAudit() { ... }                    // không có transaction mới
```

Controller gọi `placeOrder()` qua proxy, proxy chạy advice rồi chuyển lời gọi sang bean gốc. Từ đó `this` là bean gốc, nên `saveAudit()` chạy thẳng và `REQUIRES_NEW` bị bỏ qua. Hai loại proxy đều như vậy. Cách sửa thường dùng là chuyển `saveAudit()` sang một bean khác rồi inject vào.

## Câu hỏi nối tiếp

- **`@Transactional` trên method `private` có chạy không?** Không, và cũng không có lỗi nào báo ra lúc chạy.
- **Kotlin cần thêm gì?** Plugin `kotlin-spring`, vì class Kotlin mặc định là `final`.
- **Bẫy:** Spring thuần thấy bean có interface thì dùng JDK proxy, nhưng Boot thì không. Trả lời theo Spring thuần khi được hỏi về Boot là sai.
