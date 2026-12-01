---
title: "Offset khác ZoneId thế nào? Vì sao plusDays(1) khác cộng 24 giờ?"
level: mid
access: pro
order: 830
subtopic: date-time
tags: [datetime, timezone, dst]
posts: [datetime-timezone-cho-backend]
related: [unix-timestamp-instant-vs-localdate, time-conventions-multi-service-system, future-appointments-timezone-recurring]
quiz:
  question: "`ZonedDateTime` 10:00 ở `Europe/Paris`, ngay trước đêm chuyển sang giờ mùa hè (ngày dài 23 giờ). `plusDays(1)` và `plus(Duration.ofHours(24))` cho ra mấy giờ?"
  options:
    - "Cả hai đều ra 10:00 hôm sau"
    - "`plusDays(1)` ra 10:00, cộng 24 giờ ra 11:00"
    - "`plusDays(1)` ra 11:00, cộng 24 giờ ra 10:00"
    - "Cả hai đều ra 11:00 hôm sau"
  answer: 1
  why: "`plusDays` theo lịch nên giữ giờ đồng hồ 10:00. `Duration` là 24 giờ vật lý, mà ngày đó đồng hồ nhảy lên một giờ, nên ra 11:00."
---

## Trả lời ngắn

**Offset** (`+07:00`) chỉ là độ lệch so với UTC **tại một thời điểm**; **`ZoneId`** (`Europe/Paris`) là **một vùng có bộ luật**, gồm cả DST. **`plusDays(1)` giữ giờ trên đồng hồ**, còn **cộng `Duration.ofHours(24)` là 24 giờ vật lý**; qua ngày chuyển DST hai kết quả lệch một giờ.

```mermaid
flowchart TD
  T["2024-03-30 09:00<br/>Europe/Paris"] -->|"plusDays(1)"| D["03-31 09:00+02:00<br/>giữ giờ đồng hồ"]
  T -->|"plus 24 giờ Duration"| H["03-31 10:00+02:00<br/>ngày đó chỉ 23 giờ"]
```

**3 ý phải nói:**

1. **Offset** là **con số tại một thời điểm**; **`ZoneId`** là **bộ luật** có DST: lịch tương lai lưu **`LocalDateTime` + `ZoneId`**, sự kiện đã xảy ra lưu `Instant`.
2. **`Period`/`plusDays`** theo lịch, giữ giờ đồng hồ; **`Duration`** theo giờ vật lý (timeout, TTL): ngày chuyển DST có **23 hoặc 25 giờ**.
3. Giờ **gap** bị đẩy về sau, **overlap** mặc định chọn offset sớm hơn; luật tz đổi được nên **tzdata** của JDK, OS, DB phải cập nhật.

## 1. Offset khác ZoneId thế nào?

| Tiêu chí | Offset `+01:00` | ZoneId `Europe/Paris` |
|---|---|---|
| Là gì | một con số cố định | vùng có luật lịch sử + tương lai |
| Biết DST | Không | Có |
| Cùng một giá trị quanh năm | Có | Không (`+01:00` mùa đông, `+02:00` mùa hè) |
| Dùng cho | timestamp đã xảy ra | lịch tương lai, họp lặp lại, nhắc việc |

## 2. Vì sao `plusDays(1)` khác cộng 24 giờ?

```java
ZoneId paris = ZoneId.of("Europe/Paris");
ZonedDateTime t = ZonedDateTime.of(2024, 3, 30, 9, 0, 0, 0, paris);   // trước ngày đổi giờ
t.plusDays(1);                  // 2024-03-31T09:00+02:00 (giữ 09:00)
t.plus(Duration.ofHours(24));   // 2024-03-31T10:00+02:00 (ngày đó chỉ có 23 giờ)
```

- **`Period`** (ngày, tháng, năm): theo lịch. Nhắc lịch hằng ngày dùng `Period`.
- **`Duration`** (giây, nano): theo thời gian vật lý. Timeout, TTL dùng `Duration`.

## 3. Giờ không tồn tại hoặc lặp lại thì sao?

- **Gap** (giờ bị nhảy qua, ví dụ 02:30 ngày đổi sang giờ hè): bị đẩy về sau.
- **Overlap** (giờ lặp hai lần khi đổi về giờ đông): mặc định chọn offset sớm hơn; có `withLaterOffsetAtOverlap()`.

## 4. Luật timezone thay đổi thì sao?

Chính phủ có thể đổi luật (bỏ DST, đổi offset) với thông báo ngắn. Luật nằm trong **dữ liệu tzdb đóng gói theo JDK**:
- JVM cũ tính sai cho tới khi cập nhật JDK hoặc chạy `TZUpdater`; OS và database (PostgreSQL có tzdata riêng) cũng phải cập nhật.
- **Sự kiện đã xảy ra** lưu bằng `Instant`: không ảnh hưởng.
- **Lịch tương lai** lưu `LocalDateTime` + `ZoneId`: tự đúng sau khi cập nhật; lưu bằng UTC đã tính sẵn thì sai giờ địa phương.

## Câu hỏi nối tiếp

- **Việt Nam không có DST thì dùng offset cố định được không?** Việt Nam từng đổi offset trong lịch sử; đừng giả định offset cố định cho mọi zone.
- **Dùng `EST`, `CST` được không?** Không, tên viết tắt mơ hồ, nhiều nghĩa; dùng `America/New_York`.
- **Bẫy:** "Một ngày luôn có 24 giờ." Ngày chuyển DST có 23 hoặc 25 giờ.
