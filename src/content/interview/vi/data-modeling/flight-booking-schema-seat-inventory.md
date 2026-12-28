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

Bán vé bằng bộ đếm theo hạng (counter) thì overbook được. Lưu từng ghế thì khách chọn được chỗ. Hãng bay thường bán theo counter, tới check-in mới gán ghế.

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

## 1. Overbooking bằng UPDATE có điều kiện `sell_limit`

Hạng phổ thông có 100 ghế nhưng `sell_limit` đặt là 105, vì thường có vài khách không tới. Đã bán 104 chỗ thì một đoàn ba người đặt thêm sẽ thành 107, phải bị từ chối:

```sql
UPDATE flight_class SET booked = booked + :q
WHERE flight_id = :f AND class = 'Y'
  AND booked + :q <= sell_limit;   -- 0 dòng = hết chỗ
```

Điều kiện nằm ngay trong `UPDATE` nên DB kiểm và cộng trong một bước. Java `SELECT` trước rồi mới `UPDATE` thì hai người mua cùng lúc đều thấy còn chỗ.

## 2. Counter theo hạng để bán, bảng ghế để check-in

Lúc bán nên dùng counter: mỗi hạng của một chuyến chỉ có một dòng, và số vé bán ra được phép vượt số ghế. Đổi lại, mọi lượt mua cùng hạng tranh khoá trên dòng đó.

Lúc check-in, mỗi ghế đã gán là một dòng với primary key `(flight_id, seat_no)`. Hai người cùng chọn 12A thì người sau bị lỗi trùng khoá. Bán vé bằng chính bảng này thì không overbook được.

## 3. Lưu giờ bay bằng `timestamptz` và index tìm chuyến

Nơi đi và nơi đến có thể khác múi giờ. Lưu giờ bay là instant, để múi giờ ở bảng `airport`, khi hiển thị mới đổi sang giờ địa phương.

Khách tìm theo nơi đi, nơi đến và ngày, nên index là `(departure_airport, arrival_airport, departure_time)`. Hai cột so sánh bằng đứng trước, cột lọc theo khoảng đứng cuối.

## Câu hỏi nối tiếp

- **Counter quá nóng mùa cao điểm?** Chia hạng thành nhiều dòng counter, hoặc giữ chỗ qua hàng đợi.
- **Hạng thương gia có overbook không?** Thường không. `sell_limit` đặt riêng cho từng chuyến và hạng.
- **Bẫy:** Viết điều kiện `booked < sell_limit` rồi cộng `q`. Đang 104 trên 105, đoàn ba người vẫn lọt và thành 107.
