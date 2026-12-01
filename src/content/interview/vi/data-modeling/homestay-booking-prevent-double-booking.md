---
title: "Thiết kế lịch trống và chống đặt trùng cho hệ thống đặt phòng (homestay/khách sạn) thế nào?"
level: mid
access: pro
order: 420
subtopic: domain-cases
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
---

## Trả lời ngắn

Hai mô hình: **mỗi ngày một dòng** cập nhật bằng **`UPDATE` có điều kiện**, hoặc **khoảng ngày** kèm **exclusion constraint** chặn giao nhau (PostgreSQL). Quyết định cuối cùng **luôn ở database**.

```mermaid
flowchart TD
  R["Đặt 3 đêm"] --> U["UPDATE 3 ngày<br/>OPEN → BOOKED"]
  U --> C{"Đúng 3 dòng<br/>bị cập nhật?"}
  C -->|"đúng"| OK["Commit"]
  C -->|"thiếu"| RB["Rollback: hết phòng"]
```

**3 ý phải nói:**

1. Theo ngày: **một `UPDATE` có điều kiện** `status = 'OPEN'`, kiểm **số dòng bị cập nhật**, sai thì rollback.
2. Theo khoảng: **exclusion constraint** với `daterange` và `&&`, khoảng **nửa mở `[checkin, checkout)`**.
3. Elasticsearch chỉ **lọc ứng viên**; **DB là nguồn quyết định**.

## 1. Mô hình mỗi ngày một dòng chạy ra sao?

```sql
UPDATE room_day SET status = 'BOOKED', booking_id = :b
WHERE room_id = :r AND day >= :checkin AND day < :checkout
  AND status = 'OPEN';
-- affected rows phải = số đêm, nếu không: ROLLBACK
```

Transaction đến sau **chờ khoá dòng**; khi được chạy, nó đánh giá lại điều kiện (`status` đã là `BOOKED`), cập nhật ít dòng hơn, nên rollback. **Không cần `SELECT` trước**.

## 2. Mô hình khoảng ngày chạy ra sao?

```sql
CREATE EXTENSION btree_gist;
ALTER TABLE booking ADD CONSTRAINT no_overlap
  EXCLUDE USING gist (room_id WITH =, daterange(checkin, checkout) WITH &&)
  WHERE (status <> 'CANCELLED');
```

DB **tự chặn hai khoảng giao nhau**, kể cả khi đồng thời. MySQL không có: phải khoá dòng phòng (`SELECT ... FOR UPDATE`) rồi kiểm tra giao nhau.

## 3. Chọn mô hình nào?

| Tiêu chí | Mỗi ngày một dòng | Khoảng + exclusion |
|---|---|---|
| Giá, trạng thái theo ngày | Dễ | Khó |
| Lịch tháng "ngày nào trống" | Dễ | Phải tính |
| Số dòng | Phòng × 365, cần job sinh trước | Một dòng mỗi booking |
| Có ở MySQL | Có | Không |

## 4. Elasticsearch có quyết định được tình trạng trống không?

**Không.** ES lọc **ứng viên** (vị trí, tiện ích, giá), nhưng lịch đổi mỗi lần đặt và ES trễ vài giây. Kiểm tra cuối cùng và khoá phải ở DB.

## Câu hỏi nối tiếp

- **Khách trả phòng và nhận phòng cùng ngày có bị coi là trùng?** Không, nếu dùng khoảng nửa mở `[checkin, checkout)`.
- **Giữ chỗ trong lúc thanh toán?** Trạng thái `HELD` có `expires_at` và job giải phóng.
- **Pessimistic hay optimistic?** `UPDATE` có điều kiện là khoá bi quan ngắn; chú ý điểm nóng khi nhiều người tranh cùng phòng ngày lễ.
- **Bẫy:** `SELECT` kiểm tra trống rồi `INSERT`: hai request cùng thấy trống và cùng đặt được.
