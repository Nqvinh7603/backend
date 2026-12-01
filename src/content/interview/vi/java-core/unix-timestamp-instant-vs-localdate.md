---
title: "Unix timestamp có phụ thuộc timezone không? Khi nào dùng Instant, khi nào dùng LocalDate?"
level: junior
access: free
order: 820
subtopic: date-time
tags: [datetime, timezone]
posts: [datetime-timezone-cho-backend]
related: [zoneid-vs-offset-dst, time-conventions-multi-service-system, java-time-vs-legacy-date]
quiz:
  question: "Hai server ở Tokyo và New York gọi `Instant.now().getEpochSecond()` cùng một lúc. Kết quả thế nào?"
  options:
    - "Lệch nhau đúng bằng độ chênh múi giờ, tính bằng giây"
    - "Như nhau: epoch là điểm tuyệt đối, timezone chỉ đổi cách hiển thị"
    - "Như nhau chỉ khi cả hai máy đặt `TZ=UTC`"
    - "Khác nhau vì mỗi máy tính từ nửa đêm giờ địa phương"
  answer: 1
  why: "Unix timestamp là số giây từ `1970-01-01T00:00:00Z`, như nhau ở mọi nơi. Timezone chỉ ảnh hưởng khi đổi thời điểm đó sang giờ đồng hồ để hiển thị."
---

## Trả lời ngắn

**Unix timestamp không phụ thuộc timezone**: nó là số giây từ `1970-01-01T00:00:00Z`, một **điểm tuyệt đối**; timezone chỉ đổi **cách hiển thị**. Dùng **`Instant`** cho sự kiện, **`LocalDate`** cho ngày lịch không gắn zone.

```mermaid
flowchart TD
  T["Unix timestamp 1695633652"] -->|"xem ở +07:00"| A["2023-09-25T16:20:52+07:00"]
  T -->|"xem ở UTC"| B["2023-09-25T09:20:52Z"]
  A -->|"toInstant()"| I["cùng một Instant"]
  B --> I
```

**3 ý phải nói:**

1. Unix timestamp là **số giây từ `1970-01-01T00:00:00Z`**, **điểm tuyệt đối** như nhau mọi nơi; timezone chỉ đổi **cách hiển thị**.
2. **Sự kiện** (createdAt, log, hết hạn token): **`Instant`**; **ngày lịch** (ngày sinh, check-in): **`LocalDate`**, lưu bằng `timestamptz` thì ngày sinh có thể lùi một ngày.
3. `OffsetDateTime.equals` **so cả offset**; so thời điểm dùng **`isEqual`** hoặc `Instant`; API dùng ISO-8601 có offset (`...Z`).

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

## Câu hỏi nối tiếp

- **Unix timestamp có tính giây nhuận không?** Không, mỗi ngày đúng 86.400 giây.
- **Định dạng trong API?** ISO-8601 có offset, không dùng chuỗi kiểu `25/09/2023 16:20`.
- **Còn `java.util.Date`?** Tránh `Date`/`Calendar`/`SimpleDateFormat` (mutable, không thread-safe); dùng `java.time`. Ngoài ra `LocalDateTime.now()` lấy zone mặc định của máy, nên truyền `Clock` hoặc `ZoneId` rõ ràng.
- **Bẫy:** "Timestamp ở Việt Nam lớn hơn ở London 7 tiếng." Cùng khoảnh khắc thì Unix timestamp ở mọi nơi như nhau.
