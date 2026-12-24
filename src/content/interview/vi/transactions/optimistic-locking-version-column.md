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
  why: "A đã tăng version lên 8, nên điều kiện `version = 7` của B không khớp dòng nào; 0 dòng nghĩa là xung đột. Optimistic locking không giữ lock giữa lúc đọc và lúc ghi, nên không có chuyện ghi đè hay deadlock."
  wrong:
    - "A đã ghi xong nên B không phải chờ. Và `version = 7` không còn khớp, nên B không ghi đè được gì."
    - "`WHERE` của B đòi `version = 7`, mà dòng đã ở version 8, nên không dòng nào được cập nhật."
    - "Deadlock cần hai transaction giữ khoá và chờ chéo nhau. Ở đây B chỉ đơn giản không tìm thấy dòng khớp."
---

## Trả lời ngắn

Mỗi dòng có cột **`version` tăng mỗi lần ghi**. UPDATE kèm **điều kiện version cũ**: ai ghi trước rồi thì **0 dòng** đổi và JPA ném `OptimisticLockException`.

```mermaid
flowchart TD
  A["A và B cùng đọc<br/>booking version 7"] --> W1["A: UPDATE ... WHERE version = 7"]
  W1 -->|"1 dòng"| OK["A thành công<br/>version thành 8"]
  A --> W2["B: UPDATE ... WHERE version = 7"]
  W2 -->|"0 dòng"| E["OptimisticLockException<br/>tải lại hoặc retry"]
```






**3 ý phải nói:**

1. `@Version` + `WHERE version = ?`, 0 dòng là xung đột.
2. Dùng số nguyên, không dùng timestamp.
3. Bulk UPDATE không tự tăng version.

## 1. SQL sinh ra trông thế nào?

Giống sửa tài liệu chung có số bản: bạn sửa bản 7, nhưng người khác đã lưu bản 8 thì bản của bạn bị từ chối.

```java
@Entity class Booking { @Id Long id; @Version Long version; }
```

```sql
UPDATE booking SET status = 'PAID', version = 8
WHERE id = 42 AND version = 7;   -- 0 dòng → xung đột
```

## 2. Form sửa qua nhiều request thì sao?

Trả `version` (hoặc **ETag**) cho client; client gửi lại khi lưu (header `If-Match`); lệch thì trả **409/412** để người dùng tải lại.

## 3. Bulk UPDATE có bẫy gì?

`@Modifying` UPDATE hàng loạt **không tăng version** và bỏ qua listener. Phải tự `SET version = version + 1` và thêm điều kiện trạng thái, không thì người đang giữ version cũ vẫn ghi đè được.

## Câu hỏi nối tiếp

- **Bắt được `OptimisticLockException` thì làm gì?** Retry nếu tính lại được, hoặc trả 409. Trong Spring, lỗi tới tay bạn là `ObjectOptimisticLockingFailureException`.
- **Contention cao thì sao?** Retry dồn dập; chuyển sang UPDATE nguyên tử hoặc pessimistic lock.
- **Bẫy:** "Có `@Version` là an toàn với mọi đường ghi." Chỉ đường ghi đi qua entity mới kiểm version.
