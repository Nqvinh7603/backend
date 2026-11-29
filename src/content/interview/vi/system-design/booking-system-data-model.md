---
title: "Thiết kế data model cho hệ thống đặt phòng: tồn kho theo đêm, giá chốt, tiền và coupon?"
level: mid
access: pro
order: 610
subtopic: money-booking
tags: [pet-project, data-model, booking]
posts: [pet-project-thuc-hanh]
related: [design-e-wallet-money-transfer, pet-project-end-to-end-wallet]
---

## Trả lời ngắn

Tồn kho lưu theo **loại phòng × từng đêm** vì số phòng trống khác nhau mỗi đêm; đặt phòng trừ từng đêm bằng **update có điều kiện**. Booking **lưu lại giá lúc đặt** (snapshot), không join sang giá hiện tại. Tiền dùng **`NUMERIC`** hoặc số nguyên đơn vị nhỏ nhất, không dùng `double`. Booking–coupon N–M dùng **bảng nối**.

## 1. Tồn kho phòng lưu thế nào?

```sql
CREATE TABLE room_inventory (
  room_type_id bigint, stay_date date,
  total_rooms int, booked_rooms int, price numeric(12,2),
  PRIMARY KEY (room_type_id, stay_date),
  CHECK (booked_rooms <= total_rooms));
-- giữ phòng 3 đêm: phải cập nhật đúng 3 dòng, không thì rollback
UPDATE room_inventory SET booked_rooms = booked_rooms + 1
WHERE room_type_id = ? AND stay_date >= ? AND stay_date < ?
  AND booked_rooms < total_rooms;
```

- Một cột `available_rooms` duy nhất không trả lời được "**còn phòng từ A đến B không**".
- Đổi lại cần **job sinh trước** inventory vài tháng tới.

## 2. Vì sao booking lưu giá riêng?

- Booking là **giao dịch đã chốt**: khách trả đúng số tiền lúc đặt.
- Hoá đơn, hoàn tiền, đối soát dựa vào số đó, không vào bảng giá hôm nay.
- Bảng: `booking(id, …, total_amount, currency)` và `booking_night(booking_id, stay_date, price)`.

## 3. Tiền lưu kiểu gì?

```java
0.1 + 0.2 == 0.3;  // false với double
```

- Java: **`BigDecimal`** với `RoundingMode` rõ ràng.
- DB: `numeric(12,2)` hoặc `bigint` đơn vị nhỏ nhất.
- Luôn lưu kèm **`currency`**.

## 4. Coupon N–M biểu diễn ra sao?

- `booking_coupon(booking_id, coupon_id, discount_amount, PRIMARY KEY (booking_id, coupon_id))`.
- Lưu **số tiền giảm thực tế** đã áp.
- Giới hạn lượt dùng bằng update có điều kiện `used < max_uses`.

## Tóm tắt

- Inventory theo loại phòng × đêm, trừ bằng update có điều kiện + `CHECK`.
- Booking snapshot giá lúc đặt.
- Tiền: `NUMERIC`/`BigDecimal` hoặc số nguyên, kèm currency.
- N–M qua bảng nối, lưu số tiền giảm thực tế.

## Câu hỏi nối tiếp

- **Hai người đặt phòng cuối cùng cùng lúc?** Update có điều kiện + `CHECK` là đủ, không cần khoá phân tán.
- **Giữ phòng trong lúc thanh toán?** Trạng thái `HELD` có `expires_at`, job nhả phòng khi hết hạn.
- **Bẫy:** "Chuẩn hoá tối đa là luôn đúng." Snapshot giá là phi chuẩn hoá có chủ đích để giữ sự thật lịch sử.

::::deep[Kích thước bảng và dữ liệu tham chiếu vs giao dịch]
10.000 khách sạn × vài loại phòng × 365 đêm ≈ chục triệu dòng mỗi năm, ổn với khoá chính ghép `(room_type_id, stay_date)`. Phân biệt hai loại dữ liệu: **tham chiếu** (bảng giá, có thể đổi bất cứ lúc nào) và **giao dịch** (snapshot bất biến của những gì đã thoả thuận). Join booking sang bảng giá hiện tại sẽ làm hoá đơn cũ đổi số khi giá đổi.
::::
