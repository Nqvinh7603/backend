---
title: "Proxy và Decorator pattern khác nhau thế nào? Spring AOP dùng cái nào?"
level: mid
access: pro
order: 430
subtopic: structural-patterns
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
  wrong:
    - "Người gọi không tự bọc gì cả: Spring âm thầm đặt proxy trước bean, code gọi không biết."
    - "Interface của service giữ nguyên; proxy có cùng kiểu với bean thật, chỉ chen vào trước và sau lời gọi."
    - "Khung begin/commit cố định là kiểu `TransactionTemplate`. `@Transactional` thì chen vào lời gọi từ bên ngoài bằng proxy."
---

## Trả lời ngắn

Cả hai **bọc một object và cài cùng interface**, code gần giống hệt; khác ở **mục đích**. **Proxy kiểm soát truy cập**, thường giấu mình; **Decorator thêm hành vi**, người gọi tự xếp chồng.

```mermaid
flowchart TD
  C["Code gọi"] --> P["Proxy Spring sinh ra<br/>transaction, kiểm quyền"]
  P --> T["Bean thật"]
  R["Người gọi tự xếp"] --> B["BufferedReader"]
  B --> I["InputStreamReader"]
```

**3 ý phải nói:**

1. Cấu trúc giống nhau, ý đồ khác nhau.
2. Spring AOP và Hibernate lazy là proxy.
3. Java I/O là decorator.

## 1. Proxy dùng khi nào?

Giống thư ký giám đốc: bạn tưởng nói chuyện với giám đốc, nhưng thư ký quyết định có cho gặp không.
- **Lazy loading**: Hibernate trả proxy cho quan hệ `LAZY`, gọi getter mới chạy `SELECT`.
- **Kiểm quyền**: `@PreAuthorize` chặn trước khi vào method.
- **Bao quanh lời gọi**: `@Transactional` mở transaction, gọi method thật, rồi commit hoặc rollback.

## 2. Decorator dùng khi nào?

Khi muốn **ghép tính năng tuỳ ý** mà không đẻ một class con cho mỗi tổ hợp:

```java
var in = new BufferedReader(new InputStreamReader(new FileInputStream(f), UTF_8));
PaymentGateway gw = new RetryingGateway(new LoggingGateway(new StripeAdapter(sdk)));
```

3 tính năng thì kế thừa cần 7 class tổ hợp; decorator chỉ cần 3 class rồi xếp lúc chạy.

## 3. Đặt cạnh nhau thì khác ở đâu?

| Tiêu chí | Proxy | Decorator |
|---|---|---|
| Mục đích | kiểm soát truy cập | thêm hành vi |
| Ai bọc | framework, người gọi không biết | người gọi tự ghép |
| Xếp chồng | thường một lớp | nhiều lớp là bình thường |
| Ví dụ | `@Transactional`, Hibernate lazy | Java I/O |

## Câu hỏi nối tiếp

- **Gọi `this.method()` có `@Transactional` trong cùng class thì sao?** Không qua proxy nên không có transaction; tách sang bean khác.
- **Proxy có làm `getClass()` bất ngờ không?** Có: trả `OrderService$$SpringCGLIB$$0`; so entity bằng id, đừng so `getClass()`.
- **Bẫy:** "Proxy và Decorator khác nhau về code." Code gần y hệt; khác ở ý đồ và ai là người bọc.
