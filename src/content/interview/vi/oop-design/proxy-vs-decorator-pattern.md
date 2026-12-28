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

Cả hai bọc một object và cài cùng interface. Proxy kiểm soát việc gọi object thật, thường giấu mình. Decorator thêm hành vi, do người gọi tự xếp. Spring AOP dùng proxy.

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

## 1. Spring inject proxy thay cho bean thật

In `orderService.getClass()` ra log, bạn có thể thấy `OrderService$$SpringCGLIB$$0`. Đó là class Spring sinh lúc chạy và inject thay cho bean thật. Lời gọi vào nó trước: `@Transactional` thì mở transaction, gọi method thật, rồi commit hoặc rollback; `@PreAuthorize` thì chặn luôn nếu thiếu quyền.

Quan hệ `LAZY` của Hibernate cũng vậy: tới khi gọi getter như `getName()`, proxy mới chạy `SELECT`.

## 2. Decorator: tự xếp retry bọc ngoài log

```java
var in = new BufferedReader(new InputStreamReader(new FileInputStream(f), UTF_8));
PaymentGateway gw = new RetryingGateway(new LoggingGateway(new StripeAdapter(sdk)));
```

Ở dòng thứ hai, người viết code chọn lớp nào nằm ngoài. `RetryingGateway` bọc `LoggingGateway` nên mỗi lần thử lại đều có log; đổi chỗ hai lớp thì chỉ còn log một lần cho cả chuỗi.

Dùng kế thừa thì ba tính năng bật tắt tuỳ ý cần 7 class con. Decorator chỉ cần 3 class rồi xếp lúc chạy.

## 3. Khi nào dùng proxy, khi nào viết decorator

Muốn áp một luật chung cho nhiều bean mà code gọi không phải sửa, như transaction hay phân quyền, hãy để Spring tạo proxy. Muốn thêm tính năng cho riêng một object và thấy rõ thứ tự trong code, viết decorator. Cái giá của proxy là khó thấy: đọc code gọi không biết có gì chen vào giữa.

## Câu hỏi nối tiếp

- **Gọi `this.method()` có `@Transactional` trong cùng class thì sao?** Không qua proxy nên không có transaction; tách sang bean khác.
- **So sánh hai entity bằng `getClass()` được không?** Dễ sai, vì một bên có thể là proxy của Hibernate. So bằng id.
- **Bẫy:** Cố tìm khác biệt trong code của hai pattern thì sẽ bí, vì chúng gần y hệt. Hãy nói về ý đồ và ai là người bọc.
