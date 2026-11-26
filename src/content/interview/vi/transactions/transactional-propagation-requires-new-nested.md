---
title: "Các kiểu propagation của @Transactional là gì? REQUIRES_NEW khác NESTED thế nào?"
level: senior
access: pro
order: 150
tags: [spring, transactional, propagation]
posts: [orm-va-jpa-phan-2]
related: [transactional-self-invocation-rollback-rules, long-transaction-harm-idle-in-transaction]
---

## Trả lời ngắn

Propagation quyết định method làm gì khi đã có transaction: `REQUIRED` (mặc định, tham gia hoặc tạo mới), `REQUIRES_NEW` (tạm treo transaction ngoài, mở transaction độc lập trên connection khác), `NESTED` (savepoint trong cùng transaction), `SUPPORTS`, `NOT_SUPPORTED`, `MANDATORY`, `NEVER`. REQUIRES_NEW commit độc lập, kể cả khi transaction ngoài rollback sau đó; NESTED rollback được riêng phần trong về savepoint, nhưng chỉ thực sự commit khi transaction ngoài commit.

## Giải thích sâu

| | REQUIRES_NEW | NESTED |
|---|---|---|
| Connection | Mới (thứ hai) | Dùng chung |
| Trong lỗi | Chỉ trong rollback | Rollback về savepoint |
| Ngoài lỗi sau đó | Phần trong vẫn giữ | Mất cả phần trong |
| Hỗ trợ | Mọi transaction manager | JDBC/`DataSourceTransactionManager`; JPA thì hạn chế |

Ứng dụng REQUIRES_NEW: ghi audit log hay trạng thái lỗi phải còn lại dù nghiệp vụ chính rollback.

`UnexpectedRollbackException`: method trong (`REQUIRED`) ném RuntimeException, Spring đánh dấu cả transaction là rollback-only. Method ngoài bắt exception và tiếp tục như bình thường, rồi đến lúc commit Spring phát hiện cờ rollback-only, rollback và ném `UnexpectedRollbackException`. Sửa: không nuốt exception, hoặc dùng `REQUIRES_NEW`/`NESTED` cho phần được phép lỗi riêng.

Rủi ro REQUIRES_NEW dưới tải cao: mỗi request giữ hai connection cùng lúc. Pool 10 connection, 10 request đồng thời đều đã giữ connection ngoài và chờ connection thứ hai → pool cạn, tất cả treo tới `connectionTimeout` (pool deadlock). Ngoài ra transaction trong có thể chờ khoá dòng mà transaction ngoài (đang treo) giữ, tạo deadlock mà DB không phát hiện được vì nằm ở hai connection. Giảm thiểu: tránh REQUIRES_NEW trên đường nóng, chạy sau commit, hoặc dùng pool riêng.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: `MANDATORY` dùng khi nào? Cho repository/method bắt buộc phải được gọi trong transaction có sẵn.
- Ý Senior: tính pool theo số connection tối đa mỗi request, không chỉ số request.
- **Hiểu lầm thường gặp:** NESTED là một transaction con độc lập. Nó chỉ là savepoint.
