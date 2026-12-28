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

Unix timestamp không phụ thuộc múi giờ. Nó là số giây tính từ `1970-01-01T00:00:00Z`; múi giờ chỉ đổi cách hiển thị.

```mermaid
flowchart TD
  T["Unix timestamp 1695633652"] -->|"xem ở +07:00"| A["2023-09-25T16:20:52+07:00"]
  T -->|"xem ở UTC"| B["2023-09-25T09:20:52Z"]
  A -->|"toInstant()"| I["cùng một Instant"]
  B --> I
```

**3 ý phải nói:**

1. Sự kiện như `createdAt`, log dùng `Instant`.
2. Ngày lịch như ngày sinh dùng `LocalDate`.
3. So thời điểm dùng `isEqual` hoặc `Instant`.

## 1. `1695633652` là 16:20 ở Hà Nội và 09:20 theo UTC

Log của hai service ghi `16:20:52+07:00` và `09:20:52Z`, nhìn qua tưởng cách nhau bảy tiếng. Đổi cả hai về `Instant` thì ra cùng một giây.

```java
Instant a = OffsetDateTime.parse("2023-09-25T16:20:52+07:00").toInstant();
Instant b = Instant.parse("2023-09-25T09:20:52Z");
a.equals(b);  // true (cùng thời điểm)
```

Server ở Tokyo hay New York gọi `Instant.now()` cùng lúc cũng ra cùng giá trị, vì hàm này không đọc múi giờ của máy. Cẩn thận với `OffsetDateTime.equals`: nó so cả offset nên hai giá trị trên ra `false`. Dùng `isEqual`.

## 2. Chọn kiểu `java.time` theo dữ liệu cần lưu

| Kiểu | Ý nghĩa | Ví dụ |
|---|---|---|
| `Instant` | thời điểm tuyệt đối | `created_at`, audit |
| `LocalDate` | ngày lịch, không giờ | ngày sinh |
| `ZonedDateTime` | ngày giờ + vùng, biết đổi giờ mùa hè | lịch họp ở Paris |
| `OffsetDateTime` | ngày giờ + offset cố định | thời gian trong API |

## 3. Ngày sinh lưu bằng `Instant` bị lùi một ngày

Ngày 20/5/1990 lưu thành `1990-05-20T00:00:00Z`, mở ở New York thì hiện 20 giờ ngày 19/5. Ngày sinh không gắn với múi giờ nào nên phải là `LocalDate`.

Chiều ngược lại cũng hỏng: giờ thanh toán lưu bằng `LocalDateTime` thì chỉ còn "16:20", không biết là giờ Hà Nội hay UTC.

## Câu hỏi nối tiếp

- **API nên trả thời gian dạng gì?** ISO-8601 có offset, như `2023-09-25T09:20:52Z`.
- **Timestamp có tính giây nhuận không?** Không, mỗi ngày đúng 86.400 giây.
- **Bẫy:** Cộng thêm 7 × 3600 vào timestamp để ra giờ Việt Nam. Con số mới là một thời điểm khác, và nơi nào hiển thị đúng múi giờ sẽ lệch bảy tiếng.
