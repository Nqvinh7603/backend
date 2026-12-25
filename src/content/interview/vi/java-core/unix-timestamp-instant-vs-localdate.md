---
title: "Unix timestamp có phụ thuộc timezone không? Khi nào dùng Instant, khi nào dùng LocalDate?"
level: junior
access: pro
order: 820
subtopic: date-time
tier: extended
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
  wrong:
    - "Độ chênh múi giờ chỉ hiện ra khi đổi sang giờ đồng hồ; số giây epoch ở hai nơi là một."
    - "`Instant.now()` không đọc biến `TZ` hay zone mặc định; nó luôn tính theo UTC."
    - "Mốc đếm là `1970-01-01T00:00:00Z`, chung cho mọi máy, không phải nửa đêm địa phương."
---

## Trả lời ngắn

**Unix timestamp không phụ thuộc múi giờ**: nó là số giây tính từ `1970-01-01T00:00:00Z`, một **thời điểm tuyệt đối**. Múi giờ chỉ đổi **cách hiển thị**.

```mermaid
flowchart TD
  T["Unix timestamp 1695633652"] -->|"xem ở +07:00"| A["2023-09-25T16:20:52+07:00"]
  T -->|"xem ở UTC"| B["2023-09-25T09:20:52Z"]
  A -->|"toInstant()"| I["cùng một Instant"]
  B --> I
```

**3 ý phải nói:**

1. Sự kiện như `createdAt`, log, hết hạn token dùng `Instant`.
2. Ngày lịch như ngày sinh dùng `LocalDate`.
3. So thời điểm dùng `isEqual` hoặc `Instant`.

## 1. Hai chuỗi này có phải cùng thời điểm?

Giống cùng một khoảnh khắc pháo hoa: người Hà Nội ghi 16:20, người London (giờ mùa hè, UTC+1) ghi 10:20, nhưng chỉ có một lần nổ.

```java
Instant a = OffsetDateTime.parse("2023-09-25T16:20:52+07:00").toInstant();
Instant b = Instant.parse("2023-09-25T09:20:52Z");
a.equals(b);  // true (cùng thời điểm)
```

`OffsetDateTime.equals` so cả offset nên ra `false`; so thời điểm thì dùng `isEqual`.

## 2. Mỗi kiểu dùng khi nào?

| Kiểu | Ý nghĩa | Ví dụ |
|---|---|---|
| `Instant` | thời điểm tuyệt đối | `created_at`, audit |
| `LocalDate` | ngày lịch, không giờ | ngày sinh |
| `ZonedDateTime` | ngày giờ + vùng, biết đổi giờ mùa hè | lịch họp ở Paris |
| `OffsetDateTime` | ngày giờ + offset cố định | thời gian trong API |

## 3. Chọn sai kiểu thì hỏng thế nào?

- Ngày sinh lưu bằng `Instant`: xem ở múi giờ âm thì ngày sinh lùi một ngày.
- Thời điểm thanh toán lưu bằng `LocalDateTime`: không biết đó là giờ ở đâu.

## Câu hỏi nối tiếp

- **API nên trả thời gian dạng gì?** Chuẩn ISO-8601 có offset, như `2023-09-25T09:20:52Z`.
- **Timestamp có tính giây nhuận không?** Không, mỗi ngày đúng 86.400 giây.
- **Bẫy:** "Timestamp ở Việt Nam lớn hơn ở London 7 tiếng." Cùng khoảnh khắc thì timestamp ở mọi nơi như nhau.
