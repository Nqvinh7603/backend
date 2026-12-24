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

**Propagation** quyết định method làm gì khi đã có transaction: **`REQUIRED`** tham gia, **`REQUIRES_NEW`** mở transaction **độc lập trên connection khác**, **`NESTED`** đặt **savepoint** (điểm quay lui).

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

## 1. REQUIRES_NEW khác NESTED thế nào?

Giống viết nháp: REQUIRES_NEW là viết sang **tờ giấy khác** (giữ được dù tờ chính bị xé), NESTED là **đánh dấu trang** trên cùng tờ.

| | REQUIRES_NEW | NESTED |
|---|---|---|
| Connection | Mới | Dùng chung |
| Ngoài lỗi sau đó | Phần trong vẫn còn | Mất cả phần trong |
| Hỗ trợ | Mọi nơi | Chủ yếu JDBC |

## 2. `UnexpectedRollbackException` từ đâu ra?

1. Method trong (`REQUIRED`) ném RuntimeException: **cả transaction** bị đánh dấu chỉ được rollback.
2. Method ngoài bắt exception rồi chạy tiếp.
3. Lúc commit, Spring rollback và ném `UnexpectedRollbackException`.

Sửa: đừng nuốt exception, hoặc dùng `REQUIRES_NEW`/`NESTED` cho phần được phép lỗi riêng.

## 3. REQUIRES_NEW nguy hiểm gì?

Mỗi request giữ **hai connection** cùng lúc. Pool 10, có 10 request cùng giữ connection ngoài và chờ connection thứ hai: **tất cả treo**. Tránh dùng trên đường nóng.

## Câu hỏi nối tiếp

- **`MANDATORY` dùng khi nào?** Khi method bắt buộc phải được gọi trong transaction có sẵn.
- **`NOT_SUPPORTED` để làm gì?** Treo transaction ngoài để method chạy không transaction; connection và khoá bên ngoài vẫn bị giữ, nên không hợp cho việc chậm.
- **Bẫy:** "NESTED là transaction con độc lập." Nó chỉ là một savepoint.
