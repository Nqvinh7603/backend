---
title: "Proxy và Decorator pattern khác nhau thế nào? Spring AOP dùng cái nào?"
level: mid
access: free
order: 440
subtopic: structural-behavioral-patterns
tags: [design-pattern, structural, proxy, aop]
posts: [spring-aop-proxy-advice-va-bean-post-processor, design-pattern-qua-refactor]
related: [adapter-pattern-vs-facade-decorator, spring-jdk-dynamic-proxy-vs-cglib, spring-aop-concepts-advice-order, transactional-self-invocation-rollback-rules]
quiz:
  question: "`@Transactional` của Spring được hiện thực bằng pattern nào?"
  options:
    - "Decorator, vì người gọi tự xếp chồng các lớp bọc"
    - "Adapter, vì nó đổi interface của service"
    - "Template Method, vì có khung begin/commit cố định"
    - "Proxy sinh lúc chạy, kiểm soát lời gọi tới bean thật"
  answer: 3
  why: "Spring AOP sinh proxy (JDK proxy hoặc CGLIB) lúc chạy, giấu mình và kiểm soát lời gọi. Decorator thì người gọi chủ động ghép, như Java I/O."
---

## Trả lời ngắn

Cả hai đều **bọc một object và cài cùng interface**, code gần như giống hệt; khác ở **mục đích**. **Proxy kiểm soát truy cập** và thường giấu mình, **Decorator thêm hành vi** và được người gọi chủ động xếp chồng.

```mermaid
flowchart TD
  C["Code gọi"] --> P["Proxy Spring sinh ra<br/>transaction, kiểm quyền"]
  P --> T["Bean thật"]
  R["Người gọi tự xếp"] --> B["BufferedReader"]
  B --> I["InputStreamReader"]
```

**3 ý phải nói:**

1. Cấu trúc giống nhau: **bọc object, cùng interface**; chọn tên theo **ý đồ** để người đọc hiểu đúng.
2. **Proxy kiểm soát truy cập** (tải lười, kiểm quyền, transaction, gọi từ xa); **Decorator thêm hành vi**, người gọi tự ghép.
3. **Spring AOP, Hibernate lazy là proxy** (JDK proxy hoặc CGLIB, sinh lúc chạy); **Java I/O là decorator**.

## 1. Proxy dùng khi nào?

- **Tải lười**: Hibernate trả proxy cho quan hệ `LAZY`, gọi getter mới chạy `SELECT`.
- **Kiểm soát truy cập**: `@PreAuthorize` kiểm quyền trước khi vào method.
- **Bao quanh lời gọi**: `@Transactional` mở transaction → gọi method thật → commit/rollback.
- **Gọi từ xa**: client của Feign / gRPC stub trông như object local.

```java
class TxUserService implements UserService {          // proxy viết tay, cho dễ hình dung
    public void create(String name) {
        tx.begin();
        try { real.create(name); tx.commit(); }
        catch (RuntimeException e) { tx.rollback(); throw e; }
    }
}
```

## 2. Decorator dùng khi nào?

Khi muốn **ghép tính năng tuỳ ý** mà không đẻ ra một class con cho mỗi tổ hợp:

```java
var in = new BufferedReader(new InputStreamReader(new FileInputStream(f), UTF_8));
PaymentGateway gw = new RetryingGateway(new LoggingGateway(new StripeAdapter(sdk)));
```

Với kế thừa, 3 tính năng cần tới 7 class tổ hợp; với decorator chỉ cần 3 class rồi xếp lúc chạy.

## 3. Đặt cạnh nhau thì khác ở đâu?

| Tiêu chí | Proxy | Decorator |
|---|---|---|
| Mục đích | kiểm soát truy cập object thật | thêm hành vi |
| Ai bọc | framework / factory, người gọi thường không biết | người gọi tự ghép |
| Xếp chồng | thường một lớp (Spring gom nhiều advice vào một proxy) | nhiều lớp là chuyện bình thường |
| Vòng đời object thật | proxy có thể tự tạo/tải lười | nhận object có sẵn qua constructor |
| Ví dụ | `@Transactional`, Hibernate lazy, Feign | Java I/O, `Collections.unmodifiableList` |

## 4. Vì sao Spring AOP là proxy?

- Container **tự tạo** proxy lúc khởi động (qua `BeanPostProcessor`) và **tiêm proxy thay cho bean thật**; code của bạn không `new` gì.
- Mục đích là **chặn lời gọi** để chạy advice (transaction, security, cache).
- Bên trong, các advice chạy như một chuỗi interceptor, khá giống decorator xếp chồng, nhưng tất cả nằm sau **một** proxy.

## Câu hỏi nối tiếp

- **Gọi `this.method()` có `@Transactional` trong cùng class thì sao?** Lời gọi không qua proxy nên advice không chạy; tách sang bean khác hoặc gọi qua chính proxy.
- **Proxy có làm `equals`/`getClass()` bất ngờ không?** Có: với CGLIB, `getClass()` trả `Order$HibernateProxy$...` hay `OrderService$$SpringCGLIB$$0`; so sánh entity bằng `instanceof` và id, đừng so `getClass()`.
- **Decorator viết tay có còn đáng không?** Có khi cần ghép tính năng rõ ràng, test được từng lớp (retry, metrics quanh một client HTTP); việc cắt ngang toàn ứng dụng thì để AOP.
- **Bẫy:** "Proxy và Decorator khác nhau về code." Code gần như y hệt; khác nhau ở ý đồ và ai là người bọc.
