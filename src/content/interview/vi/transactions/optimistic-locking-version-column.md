---
title: "Optimistic locking bằng cột version hoạt động thế nào? Vì sao không dùng timestamp?"
level: mid
access: pro
order: 330
subtopic: concurrency-control
tags: [optimistic-locking, version, jpa]
posts: [optimistic-va-pessimistic-locking, dat-ve-may-bay-booking-ledger-lich-su]
related: [optimistic-vs-pessimistic-locking, jpa-lock-mode-types-pessimistic-write]
quiz:
  question: "A và B cùng đọc dòng có `version = 7`. A ghi trước, thành công. B chạy `UPDATE ... SET version = 8 WHERE id = ? AND version = 7`. Kết quả?"
  options:
    - "B chờ tới khi A commit rồi ghi đè lên A"
    - "0 dòng bị ảnh hưởng, JPA ném `OptimisticLockException`"
    - "B ghi thành công và version thành 9"
    - "Database báo deadlock giữa A và B"
  answer: 1
  why: "A đã tăng version lên 8, nên điều kiện `version = 7` của B không khớp dòng nào; 0 dòng nghĩa là xung đột. Optimistic locking không giữ khoá giữa lúc đọc và lúc ghi, nên không có chuyện ghi đè hay deadlock."
---

## Trả lời ngắn

Mỗi dòng có cột **`version` tăng mỗi lần ghi**; câu UPDATE kèm **điều kiện version cũ**: ai đã ghi trước thì **0 dòng** bị ảnh hưởng và JPA ném `OptimisticLockException`. Không dùng **timestamp** vì độ phân giải hạn chế và đồng hồ có thể lệch, lùi.

```mermaid
flowchart TD
  A["A và B cùng đọc<br/>booking version 7"] --> W1["A: UPDATE ... WHERE version = 7"]
  W1 -->|"1 dòng"| OK["A thành công<br/>version thành 8"]
  A --> W2["B: UPDATE ... WHERE version = 7"]
  W2 -->|"0 dòng"| E["OptimisticLockException<br/>tải lại hoặc retry"]
```

**3 ý phải nói:**

1. **`@Version` + `WHERE version = ?`**, tăng version mỗi lần ghi; **0 dòng là xung đột** (Spring: `ObjectOptimisticLockingFailureException`).
2. Dùng **số nguyên**, không timestamp; sửa qua nhiều request thì gửi **version/ETag + `If-Match`**, lệch trả **409/412**.
3. **Bulk UPDATE** (`@Modifying`) không tăng version, bỏ qua listener: phải tự **`SET version = version + 1`** và thêm điều kiện trạng thái.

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

## Câu hỏi nối tiếp

- **Xử lý `OptimisticLockException`?** Retry tự động nếu thao tác tính lại được (idempotent), hoặc trả 409 cho người dùng.
- **`@Version` trên `Instant` được không?** JPA hỗ trợ nhưng kém tin cậy; chọn `Long`/`Integer`.
- **Tranh chấp cao thì sao?** Retry dồn dập; chuyển sang UPDATE nguyên tử hoặc pessimistic lock.
- **Bẫy:** "Có `@Version` là an toàn với mọi đường ghi." Chỉ đường ghi đi qua entity mới kiểm version.
