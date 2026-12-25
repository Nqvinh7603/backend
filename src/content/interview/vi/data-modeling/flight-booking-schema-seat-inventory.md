---
title: "Thiết kế schema đặt vé máy bay: lưu ghế, overbooking và index tìm chuyến thế nào?"
level: mid
access: pro
order: 430
subtopic: domain-cases
tier: extended
tags: [booking, data-modeling, index]
posts: [thiet-ke-database-dat-ve-may-bay]
related: [homestay-booking-prevent-double-booking, foreign-keys-and-relationship-tables, timestamp-vs-datetime-timestamptz]
quiz:
  question: "Bán vé hạng phổ thông có overbooking (`sell_limit` lớn hơn số ghế). Cách trừ chỗ nào đúng khi nhiều người mua cùng lúc?"
  options:
    - "`SELECT booked` ở Java, còn chỗ thì `UPDATE` cộng thêm"
    - "Insert một dòng cho từng ghế cụ thể ngay lúc bán vé"
    - "Đặt `CHECK (booked <= seat_count)` để vẫn overbook được"
    - "Một `UPDATE` có điều kiện `booked + q <= sell_limit`, kiểm số dòng bị cập nhật"
  answer: 3
  why: "Điều kiện nằm trong chính `UPDATE` nên kiểm và trừ là một bước nguyên tử. Kiểm trước ở Java có race; giữ từng ghế hay `CHECK` theo số ghế thật thì không overbook được."
  wrong:
    - "Giữa `SELECT` và `UPDATE` có khe hở: hai người cùng thấy còn chỗ rồi cùng cộng, vượt cả `sell_limit`."
    - "Mỗi ghế một dòng thì chỉ bán được đúng số ghế thật, không bán vượt được."
    - "`CHECK` theo `seat_count` báo lỗi ngay khi `booked` vượt số ghế thật, tức là cấm luôn overbooking."
---

## Trả lời ngắn

Tồn ghế có hai cách: **counter theo hạng** (bán quá số ghế được, nhưng một dòng nóng) hoặc **từng ghế** (chọn ghế được). Hãng bay thường **kết hợp** hai cách.

```mermaid
flowchart TD
  S["Khách tìm chuyến"] -->|"index: from, to, giờ"| F["flight"]
  F --> B["Bán theo bộ đếm hạng"]
  B -->|"booked + q <= sell_limit"| OK["booking"]
  OK --> C["Check-in:<br/>gán ghế cụ thể"]
```

**3 ý phải nói:**

1. Bán theo counter, gán ghế sau.
2. Kiểm và trừ trong một `UPDATE`.
3. Giờ bay lưu instant.

## 1. Overbooking là gì, viết đúng thế nào?

Giống nhà hàng nhận đặt 105 bàn cho 100 bàn vì biết vài khách sẽ không đến. Giới hạn bán `sell_limit` lớn hơn số ghế thật; đặt `q` ghế chỉ hợp lệ khi **`booked + q ≤ sell_limit`**:

```sql
UPDATE flight_class SET booked = booked + :q
WHERE flight_id = :f AND class = 'Y'
  AND booked + :q <= sell_limit;   -- 0 dòng = hết chỗ
```

Điều kiện nằm ngay trong `UPDATE` nên kiểm và trừ là một bước; kiểm trước ở Java thì hai người cùng lọt.

## 2. Counter hay từng ghế?

| Tiêu chí | Counter theo hạng | Từng ghế |
|---|---|---|
| Chọn ghế | không | có |
| Bán quá số ghế | được | không |
| Chống bán trùng | điều kiện trong `UPDATE` | primary key `(flight_id, seat_no)` |

## 3. Giờ bay và index tìm chuyến?

- Chuyến bay nối **hai múi giờ**: lưu **instant** (`timestamptz`), múi giờ để ở bảng `airport`, đổi sang giờ địa phương khi hiển thị.
- Index tìm chuyến `(departure_airport, arrival_airport, departure_time)`: hai cột so sánh bằng trước, cột khoảng thời gian cuối.

## Câu hỏi nối tiếp

- **Counter quá nóng mùa cao điểm?** Chia hạng thành nhiều phần, hoặc giữ chỗ qua hàng đợi.
- **Hạng thương gia có overbook không?** Thường không: tỉ lệ đặt cho từng chuyến và hạng.
- **Bẫy:** So `booked < sell_limit` rồi mới cộng: đặt theo đoàn sẽ vượt giới hạn.
