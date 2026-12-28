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

Hoặc mỗi phòng mỗi đêm một dòng, giữ bằng `UPDATE` có điều kiện; hoặc lưu khoảng ngày kèm constraint chặn giao nhau (PostgreSQL). Database luôn quyết định cuối cùng.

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

## 1. Giữ phòng bằng UPDATE trên bảng `room_day`

Hai khách cùng đặt một phòng, nhận ngày 20/12 và trả ngày 23/12. Bảng `room_day` có ba dòng cho các đêm 20, 21, 22, và cả hai request cùng chạy câu này:

```sql
UPDATE room_day SET status = 'BOOKED', booking_id = :b
WHERE room_id = :r AND day >= :checkin AND day < :checkout
  AND status = 'OPEN';
-- số dòng cập nhật phải = số đêm, nếu không: ROLLBACK
```

Request đến trước khoá và cập nhật đủ ba dòng. Request đến sau chờ khoá, tới lượt thì `status` đã là `BOOKED`, nên cập nhật 0 dòng và rollback. Nếu một đêm đã bị đặt thì số dòng là hai, cũng rollback.

## 2. Exclusion constraint chặn hai khoảng ngày giao nhau

Cách này lưu mỗi booking một dòng. PostgreSQL từ chối booking giao ngày với booking khác của cùng phòng, kể cả khi hai lệnh insert chạy đồng thời:

```sql
ALTER TABLE booking ADD CONSTRAINT no_overlap
  EXCLUDE USING gist (room_id WITH =, daterange(checkin, checkout) WITH &&)
  WHERE (status <> 'CANCELLED');
```

Constraint này cần extension `btree_gist`. MySQL không có, nên phải khoá dòng của phòng bằng `SELECT ... FOR UPDATE` rồi mới kiểm và insert.

## 3. Chọn `room_day` khi giá đổi theo từng đêm

Homestay thường có giá cuối tuần riêng, nên mỗi đêm một dòng tiện hơn vì giá và trạng thái nằm ngay trên đó. Đổi lại phải có job sinh sẵn dòng. Nếu giá không đổi theo ngày và bạn dùng PostgreSQL thì khoảng ngày gọn hơn.

Elasticsearch lọc được theo vị trí, giá nhưng trễ vài giây, nên lúc đặt vẫn phải qua database.

## Câu hỏi nối tiếp

- **Trả phòng và nhận phòng cùng ngày có bị trùng không?** Không, vì khoảng nửa mở `[checkin, checkout)` không tính ngày trả.
- **Giữ phòng lúc chờ thanh toán thế nào?** Trạng thái `HELD` kèm `expires_at`, có job nhả phòng quá hạn.
- **Bẫy:** `SELECT` thấy phòng trống rồi mới `INSERT`. Hai request cùng `SELECT` trước khi ai kịp `INSERT` thì cả hai khách đều đặt được.
