---
title: "Các kiểu propagation của @Transactional là gì? REQUIRES_NEW khác NESTED thế nào?"
level: mid
access: pro
order: 450
subtopic: spring-transactional
tags: [spring, transactional, propagation]
posts: [orm-va-jpa-phan-2]
related: [transactional-self-invocation-rollback-rules, long-transaction-harm-idle-in-transaction]
quiz:
  question: "Method `@Transactional` gọi `auditService.log()` (bean khác, `REQUIRES_NEW`), sau đó ném exception và rollback. Bản ghi audit thế nào?"
  options:
    - "Bị rollback theo, vì dùng chung một transaction"
    - "Bị rollback về savepoint, phần ngoài vẫn commit"
    - "Vẫn còn, vì `REQUIRES_NEW` đã commit độc lập trên connection khác"
    - "Chỉ còn nếu method ngoài bắt được exception"
  answer: 2
  why: "`REQUIRES_NEW` treo transaction ngoài, mở transaction mới trên connection khác và commit khi method xong, nên ngoài rollback cũng không ảnh hưởng. Savepoint là `NESTED`, và phần trong của `NESTED` sẽ mất nếu ngoài rollback."
  wrong:
    - "Dùng chung transaction là `REQUIRED` mặc định. `REQUIRES_NEW` treo transaction ngoài và chạy transaction riêng."
    - "Savepoint là cách làm của `NESTED`. Mà ở đây phần ngoài cũng rollback chứ không commit."
    - "Audit đã commit ngay khi `log()` trả về. Method ngoài bắt hay không bắt exception cũng không đổi được điều đó."
---

## Trả lời ngắn

Propagation quyết định method làm gì khi đã có transaction: `REQUIRED` tham gia, `REQUIRES_NEW` mở transaction độc lập trên connection khác, `NESTED` đặt savepoint.

```mermaid
flowchart TD
  O["Transaction ngoài<br/>connection 1"] -->|"REQUIRED"| J["Tham gia luôn"]
  O -->|"REQUIRES_NEW"| N["Treo ngoài, mở tx mới<br/>connection 2"]
  O -->|"NESTED"| S["Savepoint<br/>cùng connection"]
  N --> C["Commit độc lập<br/>dù ngoài rollback"]
  S --> R["Chỉ commit thật<br/>khi ngoài commit"]
```

**3 ý phải nói:**

1. REQUIRES_NEW commit riêng, hợp cho audit log.
2. NESTED chỉ là savepoint, ngoài lỗi thì mất hết.
3. REQUIRES_NEW giữ hai connection, dễ cạn pool.

## 1. `REQUIRES_NEW` giữ được audit log, `NESTED` thì không

`placeOrder` lưu đơn, gọi `auditService.log()`, rồi ném exception vì hết hàng. Nếu `log()` là `REQUIRES_NEW`, Spring treo transaction của đơn, mở transaction khác và commit ngay khi `log()` xong. Đơn rollback, dòng audit vẫn còn.

Nếu `log()` là `NESTED`, nó chạy sau một savepoint trên cùng connection. `log()` lỗi thì chỉ quay về savepoint, nhưng cả đơn rollback thì audit mất theo. `JpaTransactionManager` mặc định không cho dùng `NESTED`; kiểu này chủ yếu dành cho JDBC.

## 2. Bốn kiểu propagation còn lại

| Kiểu | Đã có transaction | Chưa có |
|---|---|---|
| `SUPPORTS` | tham gia | chạy không transaction |
| `MANDATORY` | tham gia | ném exception |
| `NOT_SUPPORTED` | treo lại | chạy không transaction |
| `NEVER` | ném exception | chạy không transaction |

## 3. Nuốt exception của method trong gây `UnexpectedRollbackException`

Method trong chạy `REQUIRED` và ném `RuntimeException`, Spring đánh dấu cả transaction chỉ được rollback. Method ngoài bắt exception rồi chạy tiếp, tới lúc commit mới nhận `UnexpectedRollbackException`. Hãy để exception đi ra, hoặc cho phần được phép lỗi chạy `REQUIRES_NEW`.

## 4. `REQUIRES_NEW` cần hai connection cho một request

Pool có 10 connection, 10 request cùng giữ connection ngoài và cùng xin cái thứ hai. Không ai trả nên tất cả chờ tới khi HikariCP báo timeout, mặc định 30 giây. Đừng dùng kiểu này ở API có nhiều request.

## Câu hỏi nối tiếp

- **`MANDATORY` dùng khi nào?** Khi method phải chạy trong transaction có sẵn, như bước trừ tiền của lệnh chuyển khoản.
- **`NOT_SUPPORTED` có hợp cho việc chậm không?** Không; connection và khoá của transaction ngoài vẫn bị giữ.
- **Bẫy:** Coi `NESTED` là transaction con độc lập thì sẽ mất dữ liệu tưởng đã lưu, vì nó chỉ commit cùng transaction ngoài.
