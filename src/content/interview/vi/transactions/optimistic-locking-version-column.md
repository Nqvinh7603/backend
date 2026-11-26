---
title: "Optimistic locking bằng cột version hoạt động thế nào? Vì sao không dùng timestamp?"
level: mid
access: pro
order: 90
tags: [optimistic-locking, version, jpa]
posts: [optimistic-va-pessimistic-locking, dat-ve-may-bay-booking-ledger-lich-su]
related: [optimistic-vs-pessimistic-locking, jpa-lock-mode-types-pessimistic-write]
---

## Trả lời ngắn

Mỗi dòng có cột `version` tăng mỗi lần ghi. Khi cập nhật, câu UPDATE kèm điều kiện version cũ và tăng version: nếu ai đó đã ghi trước, điều kiện không khớp, 0 dòng bị ảnh hưởng, và JPA ném `OptimisticLockException` (Spring: `ObjectOptimisticLockingFailureException`). Không dùng timestamp vì độ phân giải hạn chế, đồng hồ giữa các máy lệch nhau và có thể lùi, nên hai lần ghi có thể cùng giá trị.

## Giải thích sâu

```java
@Entity class Booking {
    @Id Long id;
    @Version Long version;
    @Enumerated(EnumType.STRING) Status status;
}
```

```sql
UPDATE booking SET status = 'PAID', version = 8
WHERE id = 42 AND version = 7;   -- 0 dòng → xung đột
```

Cho luồng sửa qua nhiều request: trả `version` (hoặc ETag) ra client, client gửi lại khi lưu (`If-Match`), server so khớp; lệch thì trả 409/412 để người dùng tải lại. Không có bước này thì optimistic locking chỉ bảo vệ trong phạm vi một transaction.

Cạm bẫy khi một job chạy bulk UPDATE hàng loạt booking sang EXPIRED:

- `@Modifying` JPQL/SQL thuần không tăng `version`, nên một người dùng đang thanh toán với version cũ vẫn ghi thành công, ghi đè trạng thái EXPIRED. Phải tự `SET version = version + 1` và thêm điều kiện trạng thái (`WHERE status = 'HELD' AND expires_at < now()`).
- Bulk update bỏ qua listener/`@PreUpdate`, nên bảng lịch sử/audit sinh từ entity listener không có dòng nào; dùng trigger DB hoặc ghi lịch sử trong cùng câu/transaction.
- Entity đang managed trong context vẫn giữ giá trị cũ.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: xử lý `OptimisticLockException` thế nào? Retry tự động nếu thao tác có thể tính lại (idempotent), hoặc trả 409 cho người dùng.
- Ý Senior: version kiểu số nguyên; `@Version` trên `Instant` vẫn được JPA hỗ trợ nhưng kém tin cậy.
- **Hiểu lầm thường gặp:** có `@Version` là an toàn với mọi đường ghi. Chỉ đường ghi đi qua entity mới kiểm tra version.
