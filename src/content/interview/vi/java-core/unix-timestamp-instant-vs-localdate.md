---
title: "Unix timestamp có phụ thuộc timezone không? Khi nào dùng Instant, khi nào dùng LocalDate?"
level: junior
access: free
order: 820
subtopic: date-time
tags: [datetime, timezone]
posts: [datetime-timezone-cho-backend]
related: [zoneid-vs-offset-dst, time-conventions-multi-service-system, java-time-vs-legacy-date]
---

## Trả lời ngắn

**Unix timestamp không phụ thuộc timezone**: nó là số giây (hoặc mili giây) tính từ `1970-01-01T00:00:00Z`, một **điểm tuyệt đối** trên trục thời gian. Timezone chỉ ảnh hưởng **cách hiển thị**. Dùng **`Instant`** cho "sự kiện xảy ra lúc nào" (createdAt, log, hết hạn token); dùng **`LocalDate`** cho ngày lịch không gắn zone (ngày sinh, ngày lễ, ngày check-in).

## 1. Hai chuỗi này có phải cùng thời điểm?

`2023-09-25T16:20:52+07:00` và `2023-09-25T09:20:52Z`: **có**, cùng một khoảnh khắc, cùng Unix timestamp.

```java
Instant a = OffsetDateTime.parse("2023-09-25T16:20:52+07:00").toInstant();
Instant b = Instant.parse("2023-09-25T09:20:52Z");
a.equals(b);   // true (cùng thời điểm)

OffsetDateTime.parse("2023-09-25T16:20:52+07:00")
    .equals(OffsetDateTime.parse("2023-09-25T09:20:52Z"));   // false (so cả offset)
// dùng isEqual() hoặc so sánh Instant
```

## 2. Mỗi kiểu `java.time` dùng khi nào?

| Kiểu | Ý nghĩa | Ví dụ dùng |
|---|---|---|
| `Instant` | điểm tuyệt đối (UTC) | `created_at`, audit, TTL |
| `LocalDate` | ngày lịch, không giờ, không zone | ngày sinh, kỳ lương |
| `LocalDateTime` | giờ "trên đồng hồ treo tường", chưa biết zone | giờ mở cửa 09:00 |
| `ZonedDateTime` | ngày giờ + `ZoneId` (có luật DST) | lịch họp ở Paris |
| `OffsetDateTime` | ngày giờ + offset cố định | timestamp trong API, JDBC |

## 3. Chọn sai kiểu thì hỏng thế nào?

- **Ngày sinh lưu bằng `Instant`/`timestamptz`**: hiển thị ở timezone âm, ngày sinh lùi một ngày.
- **Thời điểm thanh toán lưu bằng `LocalDateTime`**: mất thông tin, không biết là giờ ở đâu.

## Tóm tắt

- Unix timestamp tuyệt đối, như nhau ở mọi nơi.
- Sự kiện: `Instant`. Ngày lịch: `LocalDate`.
- `OffsetDateTime.equals` so cả offset; so thời điểm thì dùng `isEqual`/`Instant`.
- API dùng ISO-8601 có offset (`...Z`).

## Câu hỏi nối tiếp

- **Unix timestamp có tính giây nhuận không?** Không, mỗi ngày đúng 86.400 giây.
- **Định dạng trong API?** ISO-8601 có offset, không dùng chuỗi kiểu `25/09/2023 16:20`.
- **Còn `java.util.Date`?** Tránh `Date`/`Calendar`/`SimpleDateFormat` (mutable, không thread-safe); dùng `java.time`. Ngoài ra `LocalDateTime.now()` lấy zone mặc định của máy, nên truyền `Clock` hoặc `ZoneId` rõ ràng.
- **Bẫy:** "Timestamp ở Việt Nam lớn hơn ở London 7 tiếng." Cùng khoảnh khắc thì Unix timestamp ở mọi nơi như nhau.
