---
title: "Offset khác ZoneId thế nào? Vì sao plusDays(1) khác cộng 24 giờ?"
level: mid
access: pro
order: 830
subtopic: date-time
tags: [datetime, timezone, dst]
posts: [datetime-timezone-cho-backend]
related: [unix-timestamp-instant-vs-localdate, time-conventions-multi-service-system, future-appointments-timezone-recurring]
---

## Trả lời ngắn

**Offset** (`+07:00`) chỉ là độ lệch so với UTC **tại một thời điểm**; **`ZoneId`** (`Europe/Paris`) là **một vùng có bộ luật** quá khứ và tương lai, gồm cả giờ mùa hè (DST). Lịch tương lai phải lưu **ZoneId**, không phải offset. **`plusDays(1)` giữ nguyên giờ trên đồng hồ**, còn **`plus(Duration.ofHours(24))` cộng đúng 24 giờ vật lý**; qua ngày chuyển DST hai kết quả lệch một giờ.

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

## Tóm tắt

- Offset là con số; ZoneId là bộ luật.
- Lịch tương lai: `LocalDateTime` + `ZoneId`; sự kiện quá khứ: `Instant`.
- `Period` theo lịch, `Duration` theo giờ vật lý.
- Ngày chuyển DST có 23 hoặc 25 giờ.

## Câu hỏi nối tiếp

- **Việt Nam không có DST thì dùng offset cố định được không?** Việt Nam từng đổi offset trong lịch sử; đừng giả định offset cố định cho mọi zone.
- **Dùng `EST`, `CST` được không?** Không, tên viết tắt mơ hồ, nhiều nghĩa; dùng `America/New_York`.
- **Bẫy:** "Một ngày luôn có 24 giờ." Ngày chuyển DST có 23 hoặc 25 giờ.
