---
title: "Thiết kế giữ chỗ/đặt vé sao cho không bao giờ bán một ghế cho hai người khi đồng thời?"
level: senior
access: max
order: 360
subtopic: concurrency-control
tags: [booking, concurrency, system-design]
posts: [dat-ve-may-bay-giu-ghe-dong-thoi, orm-va-jpa-phan-2]
related: [check-then-act-race-get-or-create, select-for-update-skip-locked, database-deadlock-prevention, double-entry-ledger-design]
quiz:
  question: "READ COMMITTED: hai người cùng gửi `UPDATE seats SET status = 'HELD' WHERE id = ? AND status = 'AVAILABLE'`. Kết quả?"
  options:
    - "Một bên được 1 dòng; bên kia chờ khoá, đánh giá lại `WHERE`, được 0 dòng"
    - "Cả hai được 1 dòng, vì READ COMMITTED không chặn được, cần SERIALIZABLE"
    - "Bên thứ hai luôn bị lỗi deadlock và phải retry"
    - "Cả hai được 0 dòng vì khoá lẫn nhau"
  answer: 0
  why: "UPDATE khoá dòng rồi đánh giá lại `WHERE` trên bản mới nhất đã commit, nên bên sau thấy `HELD` và được 0 dòng. Vì vậy chỉ cần kiểm số dòng bị ảnh hưởng, không cần SERIALIZABLE."
  wrong:
    - "Bên sau phải chờ khoá dòng, rồi kiểm lại `WHERE` trên dòng vừa commit, thấy `HELD` nên được 0. READ COMMITTED là đủ."
    - "Chỉ có một dòng, một khoá, nên bên sau chỉ chờ. Deadlock cần hai bên giữ khoá và chờ chéo nhau."
    - "Bên tới trước lấy được khoá và cập nhật bình thường, được 1 dòng. Chỉ bên sau mới được 0."
---

## Trả lời ngắn

Giữ chỗ bằng **một câu UPDATE có điều kiện** rồi **xem số dòng bị ảnh hưởng**: 0 dòng là đã có người giữ. Thêm **unique constraint** và **idempotency key**.

```mermaid
flowchart TD
  A["Khách A và B<br/>cùng giữ ghế 5A"] --> U["UPDATE ... WHERE<br/>status = 'AVAILABLE'"]
  U -->|"A tới trước"| H["A: 1 dòng, HELD"]
  U -->|"B chờ khoá, re-check WHERE"| Z["B: 0 dòng, hết ghế"]
  H --> C["UNIQUE trên vé đã xuất<br/>chốt chặn cuối"]
```






**3 ý phải nói:**

1. Một UPDATE có điều kiện, 0 dòng là thua.
2. Unique constraint làm lớp chặn cuối.
3. Giữ chỗ có hạn, request lặp không giữ thêm.

## 1. Câu giữ chỗ trông thế nào?

Giống quầy vé chỉ có một cái tem cho mỗi ghế: ai dán tem trước thì ghế là của người đó, người sau thấy tem rồi.

```sql
UPDATE seat SET status = 'HELD', hold_id = ?, expires_at = ?
WHERE id = ? AND status = 'AVAILABLE';   -- 0 dòng = đã có người giữ
```

## 2. Vì sao không bán trùng dù không khoá trước?

UPDATE **khoá dòng**. Người đến sau phải **chờ**, rồi database **kiểm lại `WHERE`** trên dữ liệu mới nhất: ghế đã `HELD` nên cập nhật 0 dòng. Đúng ngay ở mức READ COMMITTED.

## 3. Các lớp bảo vệ là gì?

- **UPDATE có điều kiện** (giữ nhiều ghế thì khoá theo thứ tự id).
- **Constraint**: `UNIQUE(flight_id, seat_no)` trên vé đã xuất.
- **Idempotency key**: retry không giữ thêm ghế.
- **Hết hạn**: truy vấn ghế trống coi `expires_at < now()` là trống, job dọn chạy trễ cũng không sai.

## Câu hỏi nối tiếp

- **Tự xếp ghế cho khách?** `FOR UPDATE SKIP LOCKED` để mỗi request lấy một ghế khác nhau.
- **Hàng trăm người giành một chuyến?** Transaction thật ngắn, việc chậm làm ngoài; quá tải thì hàng đợi ảo.
- **Bẫy:** "Kiểm còn ghế trong code rồi lưu là đủ." Đó chính là check-then-act, sẽ bán trùng.
