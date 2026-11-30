---
title: "Optimistic locking bằng cột version hoạt động thế nào? Vì sao không dùng timestamp?"
level: mid
access: pro
order: 330
subtopic: concurrency-control
tags: [optimistic-locking, version, jpa]
posts: [optimistic-va-pessimistic-locking, dat-ve-may-bay-booking-ledger-lich-su]
related: [optimistic-vs-pessimistic-locking, jpa-lock-mode-types-pessimistic-write]
---

## Trả lời ngắn

Mỗi dòng có cột **`version` tăng mỗi lần ghi**. Câu UPDATE kèm **điều kiện version cũ** và tăng version: ai đó đã ghi trước thì điều kiện không khớp, **0 dòng** bị ảnh hưởng, JPA ném `OptimisticLockException` (Spring: `ObjectOptimisticLockingFailureException`). Không dùng **timestamp** vì độ phân giải hạn chế, đồng hồ giữa các máy lệch và có thể lùi, nên hai lần ghi có thể trùng giá trị.

## 1. Khai báo và SQL sinh ra?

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

## 2. Sửa qua nhiều request thì sao?

Trả `version` (hoặc **ETag**) ra client; client gửi lại khi lưu (`If-Match`); server so khớp, lệch thì trả **409/412** để người dùng tải lại. Không có bước này thì optimistic locking chỉ bảo vệ **trong một transaction**.

## 3. Bulk UPDATE có bẫy gì?

Job chuyển hàng loạt booking sang `EXPIRED` bằng `@Modifying`:

- **Không tăng `version`**: người đang thanh toán với version cũ vẫn ghi thành công, đè mất `EXPIRED`. Phải tự `SET version = version + 1` và thêm điều kiện trạng thái (`WHERE status = 'HELD' AND expires_at < now()`).
- **Bỏ qua listener/`@PreUpdate`**: bảng audit sinh từ entity listener trống trơn; dùng trigger DB hoặc ghi lịch sử trong cùng transaction.
- **Entity managed giữ giá trị cũ** trong context.

## Tóm tắt

- `@Version` + `WHERE version = ?`; 0 dòng là xung đột.
- Dùng số nguyên, không timestamp.
- Qua nhiều request: version/ETag + `If-Match`, trả 409/412.
- Bulk update phải tự tăng version.

## Câu hỏi nối tiếp

- **Xử lý `OptimisticLockException`?** Retry tự động nếu thao tác tính lại được (idempotent), hoặc trả 409 cho người dùng.
- **`@Version` trên `Instant` được không?** JPA hỗ trợ nhưng kém tin cậy; chọn `Long`/`Integer`.
- **Tranh chấp cao thì sao?** Retry dồn dập; chuyển sang UPDATE nguyên tử hoặc pessimistic lock.
- **Bẫy:** "Có `@Version` là an toàn với mọi đường ghi." Chỉ đường ghi đi qua entity mới kiểm version.
