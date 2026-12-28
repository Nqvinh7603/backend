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

Tồn kho lưu theo loại phòng và từng đêm, giữ chỗ bằng update có điều kiện. Booking lưu giá lúc đặt. Tiền dùng `NUMERIC`, coupon đi qua bảng nối.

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

## 1. Bảng tồn kho phòng theo từng đêm

Khách nhận phòng 30/12, trả phòng 2/1 thì ở ba đêm: 30, 31 và 1. Mỗi đêm là một dòng trong bảng tồn kho, vì đêm 31 có thể hết phòng trong khi hai đêm kia còn.

```sql
CREATE TABLE room_inventory (
  room_type_id bigint, stay_date date, total_rooms int, booked_rooms int,
  PRIMARY KEY (room_type_id, stay_date), CHECK (booked_rooms <= total_rooms));
```

Trong một transaction, chạy `UPDATE` cộng `booked_rooms` cho ba đêm với điều kiện `booked_rooms < total_rooms`. Database báo sửa đủ 3 dòng thì đặt được, thiếu dòng nào thì rollback cả ba. Phần tranh chấp nằm ở câu [lịch trống và chống đặt trùng](https://steelreed.com/interview/data-modeling/homestay-booking-prevent-double-booking/).

## 2. Lưu giá lúc đặt phòng

Khách chốt 1.000.000đ, tuần sau giá lên 1.200.000đ. Nếu hoá đơn join sang bảng giá hiện tại thì số tiền của booking cũ tự đổi theo.

Vì vậy booking chép giá về giữ riêng: `booking(…, total_amount, currency)` và `booking_night(booking_id, stay_date, price)`. Tách theo đêm vì giá cuối tuần hay lễ thường khác ngày thường.

## 3. Kiểu dữ liệu cho tiền và bảng coupon

Với `double`, `0.1 + 0.2 == 0.3` ra `false`. Java dùng `BigDecimal`, database dùng `numeric(12,2)` hoặc `bigint` theo đơn vị nhỏ nhất, luôn kèm `currency`.

Bảng `booking_coupon(booking_id, coupon_id, discount_amount)` lưu số tiền đã giảm thật, để sửa coupon về sau không đụng tới đơn cũ. Giới hạn lượt dùng bằng `UPDATE ... WHERE used < max_uses`.

## Câu hỏi nối tiếp

- **Giữ phòng trong lúc thanh toán?** Dùng trạng thái `HELD` có `expires_at`, job nhả phòng khi hết hạn.
- **Phải sinh inventory trước à?** Có, job sinh sẵn vài tháng tới. Bù lại, hỏi còn phòng từ A đến B rất nhanh.
- **Bẫy:** Thấy giá nằm ở cả bảng giá lẫn booking rồi gộp lại cho đúng normalization là làm sai hoá đơn cũ. Hai con số đó là hai sự thật khác nhau.
