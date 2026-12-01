---
title: "Thiết kế data model cho hệ thống đặt phòng: tồn kho theo đêm, giá chốt, tiền và coupon?"
level: mid
access: pro
order: 440
subtopic: domain-cases
tags: [pet-project, data-model, booking]
posts: [pet-project-thuc-hanh]
related: [design-e-wallet-money-transfer, pet-project-end-to-end-wallet, homestay-booking-prevent-double-booking, concurrent-seat-booking-no-double-sell]
quiz:
  question: "Khách đặt phòng giá 1.000.000đ; tuần sau khách sạn tăng giá lên 1.200.000đ. Booking nên hiển thị giá nào, lưu thế nào?"
  options:
    - "1.200.000đ: join sang bảng giá hiện tại để dữ liệu luôn mới"
    - "1.000.000đ, tính lại từ bảng giá hiện tại trừ phần chênh lệch"
    - "1.200.000đ, trigger cập nhật mọi booking mỗi khi giá đổi"
    - "1.000.000đ: booking lưu snapshot giá lúc đặt ngay trên dòng booking"
  answer: 3
  why: "Giá lúc đặt là sự thật lịch sử của booking, phải snapshot lại. Join sang giá hiện tại làm hoá đơn cũ đổi theo mỗi lần khách sạn chỉnh giá."
---

## Trả lời ngắn

Tồn kho lưu theo **loại phòng × từng đêm**, trừ bằng **update có điều kiện**; booking **lưu giá lúc đặt** (snapshot); tiền dùng **`NUMERIC`** hoặc số nguyên; coupon N–M qua **bảng nối**.

```mermaid
flowchart TD
  RT["room_type"] --> INV["room_inventory<br/>loại phòng × đêm"]
  B["booking<br/>giá snapshot"] -->|"trừ từng đêm"| INV
  B --> BC["booking_coupon<br/>số tiền giảm"]
  CP["coupon"] --> BC
```

**3 ý phải nói:**

1. **Inventory theo loại phòng × đêm**, trừ bằng update có điều kiện `booked_rooms < total_rooms` kèm `CHECK`.
2. Booking **snapshot giá** lúc đặt, không join sang giá hiện tại.
3. Tiền: **`NUMERIC`/`BigDecimal`** hoặc số nguyên kèm currency; N–M qua **bảng nối** lưu số tiền giảm thực tế.

## 1. Tồn kho phòng lưu thế nào?

```sql
CREATE TABLE room_inventory (
  room_type_id bigint, stay_date date,
  total_rooms int, booked_rooms int, price numeric(12,2),
  PRIMARY KEY (room_type_id, stay_date),
  CHECK (booked_rooms <= total_rooms));
```

- Một cột `available_rooms` duy nhất không trả lời được "**còn phòng từ A đến B không**".
- Đổi lại cần **job sinh trước** inventory vài tháng tới.
- Đặt phòng tăng `booked_rooms` từng đêm bằng update có điều kiện `booked_rooms < total_rooms`; chống đặt trùng xem ở câu [lịch trống và chống đặt trùng](/interview/data-modeling/homestay-booking-prevent-double-booking/) và câu [không bán một ghế cho hai người](/interview/transactions/concurrent-seat-booking-no-double-sell/).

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

## Câu hỏi nối tiếp

- **Giữ phòng trong lúc thanh toán?** Trạng thái `HELD` có `expires_at`, job nhả phòng khi hết hạn.
- **Bẫy:** "Chuẩn hoá tối đa là luôn đúng." Snapshot giá là phi chuẩn hoá có chủ đích để giữ sự thật lịch sử.

::::deep[Kích thước bảng và dữ liệu tham chiếu vs giao dịch]
10.000 khách sạn × vài loại phòng × 365 đêm ≈ chục triệu dòng mỗi năm, ổn với khoá chính ghép `(room_type_id, stay_date)`. Phân biệt hai loại dữ liệu: **tham chiếu** (bảng giá, có thể đổi bất cứ lúc nào) và **giao dịch** (snapshot bất biến của những gì đã thoả thuận). Join booking sang bảng giá hiện tại sẽ làm hoá đơn cũ đổi số khi giá đổi.
::::
