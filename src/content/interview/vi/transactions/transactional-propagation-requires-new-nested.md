---
title: "Các kiểu propagation của @Transactional là gì? REQUIRES_NEW khác NESTED thế nào?"
level: mid
access: pro
order: 430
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
---

## Trả lời ngắn

**Propagation** quyết định method làm gì khi đã có transaction: **`REQUIRED`** (mặc định) tham gia hoặc tạo mới, **`REQUIRES_NEW`** mở transaction độc lập **trên connection khác**, **`NESTED`** đặt **savepoint** trong cùng transaction. Còn có `SUPPORTS`, `NOT_SUPPORTED`, `MANDATORY`, `NEVER`.

```mermaid
flowchart TD
  O["Transaction ngoài<br/>connection 1"] -->|"REQUIRED"| J["Tham gia luôn"]
  O -->|"REQUIRES_NEW"| N["Treo ngoài, mở tx mới<br/>connection 2"]
  O -->|"NESTED"| S["Savepoint<br/>cùng connection"]
  N --> C["Commit độc lập<br/>dù ngoài rollback"]
  S --> R["Chỉ commit thật<br/>khi ngoài commit"]
```

**3 ý phải nói:**

1. **`REQUIRES_NEW`** commit độc lập, hợp cho **audit log**; **`NESTED`** rollback riêng về savepoint nhưng mất cả phần trong nếu ngoài rollback.
2. Method trong `REQUIRED` ném RuntimeException làm **cả transaction rollback-only**; ngoài nuốt exception thì lúc commit gặp **`UnexpectedRollbackException`**.
3. REQUIRES_NEW dưới tải cao: mỗi request giữ **hai connection**, pool cạn là **tất cả treo** (pool deadlock); tránh trên đường nóng.

## 1. REQUIRES_NEW khác NESTED thế nào?

| Tiêu chí | REQUIRES_NEW | NESTED |
|---|---|---|
| Connection | Mới (thứ hai) | Dùng chung |
| Trong lỗi | Chỉ phần trong rollback | Rollback về savepoint |
| Ngoài lỗi sau đó | Phần trong vẫn giữ | Mất cả phần trong |
| Hỗ trợ | Mọi transaction manager | JDBC/`DataSourceTransactionManager`; JPA hạn chế |

Dùng REQUIRES_NEW cho **audit log** hay trạng thái lỗi phải còn lại dù nghiệp vụ chính rollback.

## 2. `UnexpectedRollbackException` từ đâu ra?

1. Method trong (`REQUIRED`) ném RuntimeException: Spring đánh dấu **cả transaction rollback-only**.
2. Method ngoài bắt exception và tiếp tục.
3. Lúc commit, Spring thấy cờ rollback-only: rollback và ném `UnexpectedRollbackException`.

**Sửa**: không nuốt exception, hoặc dùng `REQUIRES_NEW`/`NESTED` cho phần được phép lỗi riêng.

## 3. REQUIRES_NEW nguy hiểm gì dưới tải cao?

Mỗi request giữ **hai connection** cùng lúc. Pool 10 connection, 10 request đồng thời đều giữ connection ngoài và chờ connection thứ hai: **pool cạn, tất cả treo** tới `connectionTimeout` (pool deadlock).

Thêm nữa, transaction trong có thể chờ khoá dòng mà transaction ngoài (đang treo) giữ: deadlock **DB không phát hiện được** vì nằm ở hai connection.

Giảm thiểu: tránh REQUIRES_NEW trên đường nóng, chạy sau commit, hoặc dùng pool riêng.

## Câu hỏi nối tiếp

- **`MANDATORY` dùng khi nào?** Cho method bắt buộc được gọi trong transaction có sẵn, ví dụ repository nội bộ.
- **Tính kích thước pool thế nào?** Theo số connection tối đa mỗi request giữ cùng lúc, không chỉ theo số request.
- **`NOT_SUPPORTED` để làm gì?** Treo transaction và chạy không transaction, ví dụ gọi một việc chậm không cần DB.
- **Bẫy:** "NESTED là transaction con độc lập." Nó chỉ là savepoint.
