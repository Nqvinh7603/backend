---
title: "Thiết kế schema đặt vé máy bay: lưu ghế, overbooking và index tìm chuyến thế nào?"
level: mid
access: pro
order: 430
subtopic: domain-cases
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
---

## Trả lời ngắn

Tồn ghế có hai cách: **bộ đếm theo hạng** (overbook được, nhưng một dòng nóng) hoặc **từng ghế** (chọn ghế được, không overbook). Hãng bay thường **kết hợp**: bán theo bộ đếm, chọn ghế lúc check-in.

```mermaid
flowchart TD
  S["Khách tìm chuyến"] -->|"index: from, to, giờ"| F["flight"]
  F --> B["Bán theo bộ đếm hạng"]
  B -->|"booked + q <= sell_limit"| OK["booking"]
  OK --> C["Check-in:<br/>gán ghế cụ thể"]
```

**3 ý phải nói:**

1. **Bộ đếm theo hạng** để bán, **ghế cụ thể** lúc check-in; overbook bằng `sell_limit` lớn hơn số ghế thật.
2. Điều kiện **`booked + q <= sell_limit`** nằm ngay trong `UPDATE`, không kiểm trước ở Java.
3. Giờ bay lưu **instant** (`timestamptz`), zone ở bảng sân bay; index tìm chuyến: **hai cột bằng trước, giờ khởi hành sau**.

## 1. Hai cách giữ tồn ghế khác nhau ra sao?

| Tiêu chí | Bộ đếm theo hạng | Từng ghế |
|---|---|---|
| Chọn ghế | Không | Có |
| Overbooking | Được | Không |
| Tranh chấp | Dồn vào một dòng | Rải ra nhiều dòng |
| Chống bán trùng | Điều kiện trong `UPDATE` | PK `(flight_id, seat_no)` |

## 2. Overbooking viết đúng thế nào?

Biết trước một tỉ lệ khách không đến, nên giới hạn bán là `floor(capacity × (1 + rate))`. Lượt đặt `q` ghế chỉ hợp lệ khi **`booked + q ≤ sell_limit`**:

```sql
UPDATE flight_class
SET booked = booked + :q
WHERE flight_id = :f AND class = 'Y'
  AND booked + :q <= sell_limit;          -- 0 dòng = hết chỗ
-- sell_limit là generated column, thêm CHECK (booked <= sell_limit)
```

Rate theo chuyến và hạng (thương gia thường 0). Giảm rate xuống dưới số đã bán cần quy trình riêng.

## 3. Lưu giờ bay thế nào?

Chuyến bay nối **hai múi giờ**. Lưu giờ địa phương không kèm múi thì phép trừ ra sai thời gian bay, và `CHECK (arrival > departure)` có thể sai với chuyến bay về phía tây.

- Lưu **instant** (`timestamptz`, hoặc UTC trong `DATETIME`).
- Lưu **zone IANA** trên bảng `airport`.
- Đổi sang giờ địa phương **khi hiển thị**.

## 4. Index tìm chuyến là gì?

`(departure_airport, arrival_airport, departure_time)`: **hai cột so sánh bằng trước, cột khoảng thời gian cuối**. Kiểm chứng bằng `EXPLAIN ANALYZE` trên dữ liệu thật.

## Câu hỏi nối tiếp

- **Bộ đếm quá nóng mùa cao điểm?** Chia hạng thành nhiều bucket, hoặc giữ chỗ qua hàng đợi.
- **Review công thức có quan trọng không?** Ngang review SQL: `booked < total × rate` sai theo cả hai cách hiểu.
- **Bẫy:** So `booked < sell_limit` rồi mới cộng: đặt theo đoàn sẽ vượt giới hạn.
