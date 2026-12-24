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
  wrong:
    - "Khách đã chốt 1.000.000đ. Join sang giá hiện tại làm booking và hoá đơn cũ đổi theo mỗi lần chỉnh giá."
    - "Muốn trừ chênh lệch thì phải lưu lịch sử mọi lần đổi giá, rắc rối và dễ sai hơn nhiều so với lưu thẳng giá lúc đặt."
    - "Booking đã chốt là một thoả thuận; tăng giá sau đó không được áp ngược lại cho khách đã đặt."
---

## Trả lời ngắn

Tồn kho lưu theo **loại phòng × từng đêm**, trừ bằng **update có điều kiện**. Booking **lưu giá lúc đặt** (snapshot). Tiền dùng **`NUMERIC`**; coupon N–M qua **bảng nối**.

```mermaid
flowchart TD
  RT["room_type"] --> INV["room_inventory<br/>loại phòng × đêm"]
  B["booking<br/>giá snapshot"] -->|"trừ từng đêm"| INV
  B --> BC["booking_coupon<br/>số tiền giảm"]
  CP["coupon"] --> BC
```

**3 ý phải nói:**

1. Tồn kho tính theo từng đêm.
2. Booking giữ giá lúc đặt.
3. Tiền không dùng `double`.

## 1. Tồn kho phòng lưu thế nào?

Giống bảng xếp lịch phòng họp: mỗi ô là một phòng trong một ngày, kiểm từng ô chứ không chỉ "còn bao nhiêu phòng".

```sql
CREATE TABLE room_inventory (
  room_type_id bigint, stay_date date, total_rooms int, booked_rooms int,
  PRIMARY KEY (room_type_id, stay_date), CHECK (booked_rooms <= total_rooms));
```

Đặt phòng tăng `booked_rooms` từng đêm bằng `UPDATE ... WHERE booked_rooms < total_rooms`. Chống đặt trùng xem [lịch trống và chống đặt trùng](https://steelreed.com/interview/data-modeling/homestay-booking-prevent-double-booking/).

## 2. Vì sao booking lưu giá riêng?

- Giá lúc đặt là **sự thật lịch sử**: khách trả đúng số đó.
- Join sang bảng giá hiện tại thì hoá đơn cũ đổi mỗi lần khách sạn chỉnh giá.
- Bảng: `booking(…, total_amount, currency)` và `booking_night(booking_id, stay_date, price)`.

## 3. Tiền và coupon lưu thế nào?

- `0.1 + 0.2 == 0.3` sai với `double`. Java dùng **`BigDecimal`**, DB dùng `numeric(12,2)` hoặc `bigint` đơn vị nhỏ nhất, luôn kèm `currency`.
- Coupon: `booking_coupon(booking_id, coupon_id, discount_amount)`, lưu **số tiền giảm thực tế**.
- Giới hạn lượt dùng bằng `UPDATE ... WHERE used < max_uses`.

## Câu hỏi nối tiếp

- **Giữ phòng trong lúc thanh toán?** Trạng thái `HELD` có `expires_at`, job nhả phòng khi hết hạn.
- **Phải sinh inventory trước à?** Có, job sinh sẵn vài tháng tới; đổi lại hỏi "còn phòng từ A đến B" rất nhanh.
- **Bẫy:** "Normalize tối đa luôn đúng." Snapshot giá là denormalize có chủ đích để giữ sự thật lịch sử.
