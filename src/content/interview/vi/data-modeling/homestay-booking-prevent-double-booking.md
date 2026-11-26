---
title: "Thiết kế lịch trống và chống đặt trùng cho hệ thống đặt phòng (homestay/khách sạn) thế nào?"
level: mid
access: pro
order: 1120
tags: [booking, concurrency, data-modeling]
posts: [data-modeling-case-study-da-ngon-ngu-sap-xep-lich]
related: [flight-booking-schema-seat-inventory, sync-database-to-elasticsearch]
---

## Trả lời ngắn

Hai mô hình: mỗi ngày một dòng `(room_id, date, status, price)`, hoặc lưu khoảng ngày của booking kèm exclusion constraint chặn giao nhau (PostgreSQL). Với mô hình theo ngày, đặt 3 đêm là một `UPDATE` có điều kiện `status = 'OPEN'` trên ba dòng trong một transaction, kiểm tra đúng 3 dòng bị cập nhật, sai thì rollback. Quyết định cuối cùng luôn ở database, không ở cache hay Elasticsearch.

## Giải thích sâu

### Mỗi ngày một dòng

```sql
UPDATE room_day SET status = 'BOOKED', booking_id = :b
WHERE room_id = :r AND day >= :checkin AND day < :checkout
  AND status = 'OPEN';
-- affected rows phải = số đêm, nếu không: ROLLBACK
```

Transaction đến sau chờ khoá dòng, khi được chạy thì đánh giá lại điều kiện (`status` đã là `BOOKED`) và cập nhật ít dòng hơn → rollback. Không cần `SELECT` trước. Hợp khi giá, trạng thái đổi theo ngày và cần hiển thị lịch tháng; nhược: nhiều dòng (phòng × 365), cần job sinh trước cửa sổ ngày.

### Khoảng ngày + exclusion constraint

```sql
CREATE EXTENSION btree_gist;
ALTER TABLE booking ADD CONSTRAINT no_overlap
  EXCLUDE USING gist (room_id WITH =, daterange(checkin, checkout) WITH &&)
  WHERE (status <> 'CANCELLED');
```

Không sinh dòng trước, DB tự chặn hai khoảng giao nhau kể cả khi đồng thời. Nhược: tính "ngày nào còn trống" và giá theo ngày khó hơn; MySQL không có, phải khoá dòng phòng (`SELECT ... FOR UPDATE`) rồi kiểm tra giao nhau.

### Tìm kiếm

Elasticsearch lọc ứng viên (vị trí, tiện ích, giá), nhưng không làm nguồn quyết định tình trạng trống: lịch đổi mỗi lần đặt, ES trễ vài giây. Kiểm tra cuối cùng và khoá ở DB.

## Mẹo trả lời / Câu hỏi nối tiếp

- Dùng khoảng nửa mở `[checkin, checkout)` để khách trả phòng và khách nhận phòng cùng ngày không bị coi là trùng.
- Giữ chỗ tạm khi đang thanh toán: trạng thái `HELD` có `expires_at` và job giải phóng.
- Ý Senior: so sánh pessimistic (UPDATE có điều kiện) với optimistic, và chỉ ra điểm nóng khi nhiều người tranh cùng phòng ngày lễ.
- **Hiểu lầm thường gặp:** `SELECT` kiểm tra trống rồi `INSERT` booking — hai request cùng thấy trống và cùng đặt được.
