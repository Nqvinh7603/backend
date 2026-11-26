---
title: "Thiết kế schema đặt vé máy bay: lưu ghế, overbooking và index tìm chuyến thế nào?"
level: mid
access: pro
order: 1130
tags: [booking, data-modeling, index]
posts: [thiet-ke-database-dat-ve-may-bay]
related: [homestay-booking-prevent-double-booking, foreign-keys-and-relationship-tables, timestamp-vs-datetime-timestamptz]
---

## Trả lời ngắn

Các bảng lõi: `airport` (khoá IATA), `flight` (id tự tăng, hai FK tới sân bay, giờ lưu `timestamptz`), `booking`, `passenger` và `booking_passenger`. Tồn ghế có hai cách: bộ đếm theo hạng (đơn giản, overbook được, nhưng một dòng nóng) hoặc từng ghế (chọn ghế được, không overbook); hãng bay thường kết hợp: bán theo bộ đếm, chọn ghế lúc check-in. Index tìm chuyến: `(departure_airport, arrival_airport, departure_time)`.

## Giải thích sâu

### Overbooking đúng

Biết trước một tỉ lệ khách không đến, nên giới hạn bán là `floor(capacity × (1 + rate))`. Lượt đặt `q` ghế chỉ hợp lệ khi `booked + q ≤ sell_limit` — phải cộng `q` trước khi so, nếu không đoàn nhiều khách làm vượt giới hạn. Đặt điều kiện ngay trong `UPDATE`:

```sql
UPDATE flight_class
SET booked = booked + :q
WHERE flight_id = :f AND class = 'Y'
  AND booked + :q <= sell_limit;          -- 0 dòng = hết chỗ
-- sell_limit là generated column, thêm CHECK (booked <= sell_limit)
```

Rate theo chuyến và hạng (thương gia thường 0); khi giảm rate xuống dưới số đã bán cần quy trình xử lý riêng.

### Thời gian

Chuyến bay nối hai múi giờ: lưu giờ địa phương không kèm múi thì phép trừ ra sai thời gian bay, và `CHECK (arrival > departure)` có thể sai với chuyến bay về phía tây. Lưu instant (`timestamptz` hoặc UTC trong `DATETIME`), lưu zone IANA trên bảng `airport`, đổi sang giờ địa phương khi hiển thị.

### Index

Hai cột so sánh bằng đứng trước, cột khoảng thời gian đứng cuối; sau cột khoảng, các cột phía sau không còn thu hẹp được. Kiểm chứng bằng `EXPLAIN ANALYZE` trên dữ liệu thật.

## Mẹo trả lời / Câu hỏi nối tiếp

- Từng ghế: PK `(flight_id, seat_no)` tự chống bán trùng ghế; tranh chấp rải ra nhiều dòng.
- Bộ đếm nóng mùa cao điểm: cân nhắc chia hạng thành nhiều bucket hoặc giữ chỗ qua hàng đợi.
- Ý Senior: review công thức nghiệp vụ (`booked < total × rate` sai cả hai cách hiểu) là phần quan trọng như review SQL.
- **Hiểu lầm thường gặp:** so `booked < sell_limit` rồi mới cộng — đặt theo đoàn sẽ vượt giới hạn.
