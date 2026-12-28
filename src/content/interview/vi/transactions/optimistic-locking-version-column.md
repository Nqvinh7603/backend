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

Mỗi lần ghi, cột `version` tăng một. UPDATE kèm version đã đọc làm điều kiện; có người ghi trước thì 0 dòng đổi và JPA ném `OptimisticLockException`.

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

## 1. `WHERE version = 7` chặn người ghi sau

Hai nhân viên cùng mở booking 42 và cùng nhận `version = 7`. Người đầu bấm "đã thanh toán", Hibernate dựa vào `@Version` để sinh câu UPDATE:

```java
@Entity class Booking { @Id Long id; @Version Long version; }
```

```sql
UPDATE booking SET status = 'PAID', version = 8
WHERE id = 42 AND version = 7;   -- 0 dòng → xung đột
```

Người đầu đổi được 1 dòng. Câu của người thứ hai cũng đòi version 7, mà dòng đã lên 8, nên khớp 0 dòng. Từ lúc đọc tới lúc ghi không ai giữ khoá.

## 2. Timestamp có thể trùng giữa hai lần ghi

`DATETIME` của MySQL mặc định chỉ chính xác tới giây. Hai lần ghi trong cùng một giây có giá trị giống nhau, nên người ghi sau vẫn qua được điều kiện. Đồng hồ các server lệch nhau cũng gây lỗi. Số nguyên tăng một mỗi lần ghi thì không phụ thuộc đồng hồ.

## 3. Form sửa phải gửi version qua client

Trả `version` (hoặc ETag) cùng dữ liệu, client gửi lại khi lưu. Server so với version trong database, lệch thì trả 409, hoặc 412 nếu client dùng header `If-Match`. Quên so thì request lưu load version mới nhất và vẫn ghi đè được.

## 4. Bulk UPDATE không tăng version

Câu UPDATE trong `@Modifying` đi thẳng xuống database, bỏ qua `@Version` và listener. Hãy tự thêm `version = version + 1`, nếu không người đang giữ version cũ vẫn ghi đè được.

## Câu hỏi nối tiếp

- **Bắt được lỗi xung đột thì làm gì?** Retry bằng transaction mới nếu tính lại được, hoặc trả 409. Trong Spring, exception là `ObjectOptimisticLockingFailureException`.
- **Contention cao thì sao?** Retry dồn dập; chuyển sang UPDATE nguyên tử hoặc pessimistic lock.
- **Bẫy:** `@Version` chỉ bảo vệ đường ghi qua entity. Một job chạy SQL tay vẫn đè dữ liệu mà không có exception nào.
