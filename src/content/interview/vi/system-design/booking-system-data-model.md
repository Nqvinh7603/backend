---
title: "Thiết kế data model cho hệ thống đặt phòng: tồn kho theo đêm, giá chốt, tiền và coupon?"
level: mid
access: pro
order: 260
tags: [pet-project, data-model, booking]
posts: [pet-project-thuc-hanh]
related: [design-e-wallet-money-transfer, pet-project-end-to-end-wallet]
---

## Trả lời ngắn

Tồn kho lưu theo từng loại phòng × từng đêm (`room_inventory(room_type_id, stay_date, total_rooms, booked_rooms)`) vì số phòng trống khác nhau mỗi đêm; đặt phòng trừ từng đêm bằng update có điều kiện. Booking lưu lại giá tại thời điểm đặt thay vì join sang giá hiện tại, vì booking là giao dịch đã chốt. Tiền dùng `DECIMAL`/`NUMERIC` (hoặc số nguyên đơn vị nhỏ nhất), không dùng `float`/`double`. Quan hệ N–M booking–coupon biểu diễn bằng bảng nối.

## Giải thích sâu

```sql
CREATE TABLE room_inventory (
  room_type_id bigint, stay_date date,
  total_rooms int, booked_rooms int, price numeric(12,2),
  PRIMARY KEY (room_type_id, stay_date),
  CHECK (booked_rooms <= total_rooms)
);
-- giữ phòng cho 3 đêm: phải cập nhật đúng 3 dòng, nếu không thì rollback
UPDATE room_inventory SET booked_rooms = booked_rooms + 1
WHERE room_type_id = ? AND stay_date >= ? AND stay_date < ?
  AND booked_rooms < total_rooms;
```

Một cột `available_rooms` duy nhất không trả lời được "còn phòng từ ngày A đến B không" và booking tháng này sẽ trừ vào tháng khác. Đổi lại phải có job sinh trước inventory cho vài tháng tới; bảng cỡ 10.000 khách sạn × vài loại phòng × 365 đêm ≈ chục triệu dòng, ổn với khoá chính ghép.

**Giá chốt:** `booking(id, ..., total_amount, currency)` và `booking_night(booking_id, stay_date, price)`. Khách trả đúng số tiền lúc đặt; hoá đơn, hoàn tiền và đối soát dựa vào số đó.

**Tiền:** `0.1 + 0.2 != 0.3` với `double`; dùng `BigDecimal` trong Java với `RoundingMode` rõ ràng, `numeric(12,2)` hoặc `bigint` đơn vị nhỏ nhất trong DB, luôn lưu kèm `currency`.

**Coupon N–M:** `booking_coupon(booking_id, coupon_id, discount_amount, PRIMARY KEY (booking_id, coupon_id))`, lưu số tiền giảm thực tế đã áp. Giới hạn lượt dùng coupon bằng update có điều kiện `used < max_uses`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Hai người đặt phòng cuối cùng cùng lúc?" — update có điều kiện + `CHECK` là đủ, không cần khoá phân tán.
- Giữ phòng tạm trong lúc thanh toán: trạng thái `HELD` có `expires_at`, job nhả phòng khi hết hạn.
- Ý ghi điểm: phân biệt dữ liệu tham chiếu (bảng giá) và dữ liệu giao dịch (snapshot bất biến).
- **Hiểu lầm thường gặp:** chuẩn hoá tối đa là luôn đúng. Snapshot giá là phi chuẩn hoá có chủ đích để giữ sự thật lịch sử.
