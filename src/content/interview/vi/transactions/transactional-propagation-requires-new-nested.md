---
title: "Các kiểu propagation của @Transactional là gì? REQUIRES_NEW khác NESTED thế nào?"
level: senior
access: pro
order: 430
subtopic: spring-transactional
tags: [spring, transactional, propagation]
posts: [orm-va-jpa-phan-2]
related: [transactional-self-invocation-rollback-rules, long-transaction-harm-idle-in-transaction]
---

## Trả lời ngắn

**Propagation** quyết định method làm gì khi đã có transaction: **`REQUIRED`** (mặc định: tham gia hoặc tạo mới), **`REQUIRES_NEW`** (treo transaction ngoài, mở transaction độc lập **trên connection khác**), **`NESTED`** (**savepoint** trong cùng transaction), cùng `SUPPORTS`, `NOT_SUPPORTED`, `MANDATORY`, `NEVER`. REQUIRES_NEW **commit độc lập** dù ngoài rollback sau đó; NESTED rollback riêng phần trong về savepoint, nhưng chỉ commit thật khi ngoài commit.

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

## Tóm tắt

- REQUIRED: tham gia hoặc tạo mới (mặc định).
- REQUIRES_NEW: transaction độc lập, connection thứ hai.
- NESTED: savepoint trong cùng transaction.
- Nuốt exception trong REQUIRED gây `UnexpectedRollbackException`.

## Câu hỏi nối tiếp

- **`MANDATORY` dùng khi nào?** Cho method bắt buộc được gọi trong transaction có sẵn, ví dụ repository nội bộ.
- **Tính kích thước pool thế nào?** Theo số connection tối đa mỗi request giữ cùng lúc, không chỉ theo số request.
- **`NOT_SUPPORTED` để làm gì?** Treo transaction và chạy không transaction, ví dụ gọi một việc chậm không cần DB.
- **Bẫy:** "NESTED là transaction con độc lập." Nó chỉ là savepoint.
