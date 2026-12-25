---
title: "Thiết kế lịch trống và chống đặt trùng cho hệ thống đặt phòng (homestay/khách sạn) thế nào?"
level: mid
access: pro
order: 420
subtopic: domain-cases
tier: extended
tags: [booking, concurrency, data-modeling]
posts: [data-modeling-case-study-da-ngon-ngu-sap-xep-lich]
related: [flight-booking-schema-seat-inventory, sync-database-to-elasticsearch]
quiz:
  question: "Mỗi phòng mỗi đêm là một dòng. Hai khách cùng đặt một phòng cho đêm 20/12. Cách nào chặn đặt trùng chắc chắn?"
  options:
    - "`SELECT` kiểm phòng trống ở Java, trống thì insert booking"
    - "Lọc phòng trống bằng Elasticsearch rồi tạo booking ngay"
    - "Một `UPDATE` có điều kiện `status = 'OPEN'`; cập nhật 0 dòng thì rollback"
    - "Cache trạng thái phòng trong bộ nhớ app và kiểm ở đó"
  answer: 2
  why: "`UPDATE` có điều kiện kiểm và giữ chỗ trong một bước nguyên tử ở DB; người thứ hai cập nhật 0 dòng. Kiểm ở Java hay ES đều có khe hở race, và ES chỉ là bản sao để lọc."
  wrong:
    - "Hai khách cùng `SELECT` thấy phòng trống rồi cùng insert; khe hở giữa kiểm và ghi vẫn còn."
    - "ES là bản sao để tìm, cập nhật trễ so với database, nên phòng vừa có người đặt vẫn có thể hiện là trống."
    - "Mỗi instance có bộ nhớ riêng nên không thấy lượt đặt ở instance khác, và restart là mất trạng thái."
---

## Trả lời ngắn

Hai mô hình: **mỗi phòng mỗi đêm một dòng**, giữ chỗ bằng **`UPDATE` có điều kiện**; hoặc **khoảng ngày** kèm constraint chặn giao nhau (PostgreSQL). Quyết định cuối cùng **luôn ở database**.

```mermaid
flowchart TD
  R["Đặt 3 đêm"] --> U["UPDATE 3 ngày<br/>OPEN → BOOKED"]
  U --> C{"Đúng 3 dòng<br/>bị cập nhật?"}
  C -->|"đúng"| OK["Commit"]
  C -->|"thiếu"| RB["Rollback: hết phòng"]
```

**3 ý phải nói:**

1. Kiểm và giữ chỗ trong một `UPDATE`.
2. Khoảng ngày nửa mở.
3. Elasticsearch chỉ lọc ứng viên.

## 1. Mỗi đêm một dòng chạy ra sao?

Giống bảng đặt sân bóng: mỗi ô là một sân một khung giờ; ai gạch ô trước thì người sau thấy ô đã gạch.

```sql
UPDATE room_day SET status = 'BOOKED', booking_id = :b
WHERE room_id = :r AND day >= :checkin AND day < :checkout
  AND status = 'OPEN';
-- số dòng cập nhật phải = số đêm, nếu không: ROLLBACK
```

Người đến sau **chờ khoá dòng**, rồi thấy `status` đã là `BOOKED`, cập nhật thiếu dòng nên rollback. Không cần `SELECT` trước.

## 2. Mô hình khoảng ngày chạy ra sao?

```sql
ALTER TABLE booking ADD CONSTRAINT no_overlap
  EXCLUDE USING gist (room_id WITH =, daterange(checkin, checkout) WITH &&)
  WHERE (status <> 'CANCELLED');
```

DB tự chặn hai khoảng giao nhau, kể cả khi đặt đồng thời (cần extension `btree_gist`). MySQL không có: lock dòng phòng bằng `SELECT ... FOR UPDATE` rồi kiểm giao nhau.

## 3. Chọn mô hình nào?

- **Mỗi đêm một dòng**: dễ có giá, trạng thái theo ngày và lịch tháng; cần job sinh dòng trước.
- **Khoảng ngày**: một dòng mỗi booking, gọn hơn, nhưng chỉ có ở PostgreSQL.
- Elasticsearch lọc ứng viên (vị trí, giá) nhưng trễ vài giây, không quyết định được phòng trống.

## Câu hỏi nối tiếp

- **Trả phòng và nhận phòng cùng ngày có bị coi là trùng?** Không, nếu dùng khoảng nửa mở `[checkin, checkout)`.
- **Giữ chỗ trong lúc thanh toán?** Trạng thái `HELD` có `expires_at` và job giải phóng.
- **Bẫy:** `SELECT` kiểm trống rồi `INSERT`: hai request cùng thấy trống và cùng đặt được.
