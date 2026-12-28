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

Giữ ghế bằng một câu `UPDATE` có điều kiện rồi xem số dòng bị ảnh hưởng. Thêm unique constraint trên vé và idempotency key cho request lặp.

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

## 1. Giữ ghế bằng `UPDATE` có điều kiện

Khách A và B cùng bấm giữ ghế 5A. Hai request vào hai server, cùng chạy câu này:

```sql
UPDATE seat SET status = 'HELD', hold_id = ?, expires_at = ?
WHERE id = ? AND status = 'AVAILABLE';   -- 0 dòng = đã có người giữ
```

Kiểm ghế trống và giữ ghế nằm trong cùng một câu, nên không request nào chen được vào giữa. Được 1 dòng thì đi tiếp, 0 thì báo khách chọn ghế khác.

## 2. Khoá dòng khiến người đến sau nhận 0 dòng

Request của A tới trước nên `UPDATE` khoá dòng ghế 5A. Request của B phải chờ. Khi A commit, database kiểm lại `WHERE` của B trên bản mới nhất, thấy `HELD` và không cập nhật gì. READ COMMITTED là đủ.

Giữ nhiều ghế một lúc thì khoá theo thứ tự id để tránh deadlock.

## 3. Unique constraint, idempotency key và hạn giữ ghế

`UNIQUE(flight_id, seat_no)` trên bảng vé đã xuất chặn bán trùng kể cả khi code có bug. Nhờ idempotency key, request gửi lại nhận kết quả cũ, không giữ thêm ghế.

Ghế `HELD` đã quá `expires_at` phải được coi là trống ở cả câu tìm ghế lẫn điều kiện của câu `UPDATE` trên. Job dọn chạy trễ cũng không kẹt ghế. Lúc xuất vé, kiểm lại `hold_id` để người giữ cũ đã hết hạn không lấy được ghế.

## Câu hỏi nối tiếp

- **Tự xếp ghế cho khách thì sao?** `FOR UPDATE SKIP LOCKED` để mỗi request lấy một ghế khác nhau.
- **Hàng trăm người giành một chuyến?** Giữ transaction thật ngắn, đưa việc chậm ra ngoài; quá tải thì dùng hàng đợi ảo.
- **Bẫy:** `SELECT` thấy ghế trống rồi mới `save` trong code Java là check-then-act. Hai request cùng đọc thấy trống và ghế bị bán hai lần.
