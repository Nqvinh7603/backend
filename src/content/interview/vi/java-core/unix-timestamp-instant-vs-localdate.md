---
title: "Unix timestamp có phụ thuộc timezone không? Khi nào dùng Instant, khi nào dùng LocalDate?"
level: junior
access: free
order: 1040
tags: [datetime, timezone]
posts: [datetime-timezone-cho-backend]
related: [zoneid-vs-offset-dst, time-conventions-multi-service-system]
---

## Trả lời ngắn

Unix timestamp là số giây (hoặc mili giây) tính từ 1970-01-01T00:00:00Z, nên nó là một điểm tuyệt đối trên trục thời gian và không phụ thuộc timezone; timezone chỉ ảnh hưởng cách hiển thị. Vì vậy `2023-09-25T16:20:52+07:00` và `2023-09-25T09:20:52Z` là cùng một thời điểm. Dùng `Instant` cho "sự kiện đã xảy ra lúc nào" (createdAt, log, hết hạn token); dùng `LocalDate` cho khái niệm lịch không gắn timezone như ngày sinh, ngày lễ, ngày check-in khách sạn.

## Giải thích sâu

| Kiểu | Ý nghĩa | Ví dụ dùng |
|---|---|---|
| `Instant` | điểm tuyệt đối (UTC) | `created_at`, audit, TTL |
| `LocalDate` | ngày lịch, không giờ, không zone | ngày sinh, kỳ lương |
| `LocalDateTime` | ngày giờ "trên đồng hồ treo tường", chưa biết zone | giờ mở cửa 09:00 |
| `ZonedDateTime` | ngày giờ + `ZoneId` (có luật DST) | lịch họp ở Paris |
| `OffsetDateTime` | ngày giờ + offset cố định | timestamp trong API, JDBC |

```java
Instant a = OffsetDateTime.parse("2023-09-25T16:20:52+07:00").toInstant();
Instant b = Instant.parse("2023-09-25T09:20:52Z");
a.equals(b);                       // true: cùng thời điểm
OffsetDateTime.parse("2023-09-25T16:20:52+07:00")
    .equals(OffsetDateTime.parse("2023-09-25T09:20:52Z"));   // false: so cả offset
// dùng isEqual() hoặc so sánh Instant
```

Lỗi kinh điển là lưu ngày sinh bằng `Instant`/`timestamp with time zone`: hiển thị ở timezone âm, ngày sinh lùi đi một ngày. Ngược lại, lưu thời điểm thanh toán bằng `LocalDateTime` làm mất thông tin, không biết là giờ ở đâu.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Unix timestamp tính giây nhuận không?" → không, mỗi ngày đúng 86.400 giây.
- Ghi điểm: dùng ISO-8601 có offset (`...Z`) trong API thay vì chuỗi kiểu `25/09/2023 16:20`.
- Tránh `java.util.Date`/`Calendar`/`SimpleDateFormat` (mutable, không thread-safe); dùng `java.time`.
- **Hiểu lầm thường gặp:** "timestamp ở Việt Nam lớn hơn ở London 7 tiếng". Tại cùng một khoảnh khắc, Unix timestamp ở mọi nơi là như nhau.
