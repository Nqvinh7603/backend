---
title: "Thiết kế lịch trống và chống đặt trùng cho hệ thống đặt phòng (homestay/khách sạn) thế nào?"
level: mid
access: pro
order: 420
subtopic: domain-cases
tags: [booking, concurrency, data-modeling]
posts: [data-modeling-case-study-da-ngon-ngu-sap-xep-lich]
related: [flight-booking-schema-seat-inventory, sync-database-to-elasticsearch]
---

## Trả lời ngắn

Có hai mô hình: **mỗi ngày một dòng** `(room_id, date, status, price)`, hoặc **lưu khoảng ngày** của booking kèm **exclusion constraint** chặn giao nhau (PostgreSQL). Với mô hình theo ngày, đặt 3 đêm là **một `UPDATE` có điều kiện** `status = 'OPEN'` trên ba dòng, kiểm tra **đúng 3 dòng** bị cập nhật, sai thì rollback. Quyết định cuối cùng **luôn ở database**.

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

## Tóm tắt

- Theo ngày: một `UPDATE` có điều kiện, đếm số dòng bị cập nhật.
- Theo khoảng: exclusion constraint với `daterange` và `&&`.
- Khoảng nửa mở `[checkin, checkout)`.
- ES chỉ lọc ứng viên; DB là nguồn quyết định.

## Câu hỏi nối tiếp

- **Khách trả phòng và nhận phòng cùng ngày có bị coi là trùng?** Không, nếu dùng khoảng nửa mở `[checkin, checkout)`.
- **Giữ chỗ trong lúc thanh toán?** Trạng thái `HELD` có `expires_at` và job giải phóng.
- **Pessimistic hay optimistic?** `UPDATE` có điều kiện là khoá bi quan ngắn; chú ý điểm nóng khi nhiều người tranh cùng phòng ngày lễ.
- **Bẫy:** `SELECT` kiểm tra trống rồi `INSERT`: hai request cùng thấy trống và cùng đặt được.
