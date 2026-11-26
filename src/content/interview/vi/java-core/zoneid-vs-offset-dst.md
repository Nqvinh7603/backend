---
title: "Offset khác ZoneId thế nào? Vì sao plusDays(1) khác cộng 24 giờ?"
level: mid
access: pro
order: 1120
tags: [datetime, timezone, dst]
posts: [datetime-timezone-cho-backend]
related: [unix-timestamp-instant-vs-localdate, time-conventions-multi-service-system]
---

## Trả lời ngắn

Offset (`+07:00`) chỉ là độ lệch so với UTC tại một thời điểm; `ZoneId` (`Europe/Paris`) là một vùng có bộ luật lịch sử và tương lai, gồm cả lúc chuyển giờ mùa hè (DST). Cùng `Europe/Paris` có lúc là `+01:00`, có lúc là `+02:00`, nên muốn tính lịch tương lai (họp lặp lại, nhắc việc) phải lưu ZoneId chứ không phải offset. `plusDays(1)` trên `ZonedDateTime` giữ nguyên giờ trên đồng hồ, còn `plus(Duration.ofHours(24))` cộng đúng 24 giờ vật lý; hai kết quả lệch nhau một giờ khi đi qua ngày chuyển DST.

## Giải thích sâu

```java
ZoneId paris = ZoneId.of("Europe/Paris");
ZonedDateTime t = ZonedDateTime.of(2024, 3, 30, 9, 0, 0, 0, paris); // trước ngày đổi giờ
t.plusDays(1);                    // 2024-03-31T09:00+02:00  (Period: giữ 09:00)
t.plus(Duration.ofHours(24));     // 2024-03-31T10:00+02:00  (ngày chỉ có 23 giờ)
```

- `Period` (ngày, tháng, năm) theo lịch; `Duration` (giây, nano) theo thời gian vật lý. Nhắc lịch hằng ngày dùng `Period`; timeout, TTL dùng `Duration`.
- Giờ không tồn tại (gap, 02:30 ngày nhảy giờ) được đẩy về sau; giờ lặp lại (overlap) mặc định chọn offset sớm hơn, có `withLaterOffsetAtOverlap()`.

### Luật timezone thay đổi thì sao
Chính phủ có thể đổi luật (bỏ DST, đổi offset) với thông báo ngắn. Luật nằm trong dữ liệu tzdb đóng gói theo JDK, nên JVM cũ sẽ tính sai cho tới khi cập nhật JDK hoặc chạy `TZUpdater`; OS và database (PostgreSQL có tzdata riêng) cũng phải cập nhật. Sự kiện đã xảy ra lưu bằng `Instant` thì không bị ảnh hưởng; lịch tương lai lưu bằng giờ địa phương + `ZoneId` sẽ tự đúng sau khi cập nhật, còn lưu bằng UTC đã tính sẵn thì sai giờ địa phương.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ghi điểm: lịch tương lai nên lưu `LocalDateTime` + `ZoneId`, sự kiện quá khứ lưu `Instant`.
- Việt Nam không có DST nhưng đã từng đổi offset trong lịch sử; đừng giả định offset cố định cho mọi zone.
- Không dùng tên viết tắt như `EST`, `CST`: mơ hồ, nhiều nghĩa.
- **Hiểu lầm thường gặp:** "một ngày luôn có 24 giờ". Ngày chuyển DST có 23 hoặc 25 giờ.
