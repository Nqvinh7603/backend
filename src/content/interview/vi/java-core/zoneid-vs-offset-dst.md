---
title: "Offset khác ZoneId thế nào? Vì sao plusDays(1) khác cộng 24 giờ?"
level: mid
access: pro_only
order: 830
subtopic: date-time
tier: extended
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
  wrong:
    - "Đêm đó đồng hồ nhảy thêm một giờ, nên 24 giờ thật sau 10:00 là 11:00 chứ không còn là 10:00."
    - "Ngược lại: `plusDays` cộng theo lịch nên giữ 10:00, còn `Duration` cộng giờ thật nên mới ra 11:00."
    - "`plusDays(1)` cộng một ngày lịch và giữ nguyên giờ đồng hồ, nên vẫn là 10:00."
---

## Trả lời ngắn

**Offset** (`+07:00`) chỉ là độ lệch so với UTC **tại một lúc**. **`ZoneId`** (`Europe/Paris`) là **một vùng có luật**, gồm cả đổi giờ mùa hè (DST).

```mermaid
flowchart TD
  T["2024-03-30 09:00<br/>Europe/Paris"] -->|"plusDays(1)"| D["03-31 09:00+02:00<br/>giữ giờ đồng hồ"]
  T -->|"plus 24 giờ Duration"| H["03-31 10:00+02:00<br/>ngày đó chỉ 23 giờ"]
```

**3 ý phải nói:**

1. `plusDays(1)` giữ nguyên giờ trên đồng hồ.
2. Cộng `Duration` 24 giờ là 24 giờ thật.
3. Ngày đổi giờ mùa hè chỉ có 23 hoặc 25 giờ.

## 1. Offset khác ZoneId thế nào?

Offset giống ghi "đi trước UTC 1 tiếng"; ZoneId giống ghi "theo giờ Paris", tự biết lúc nào Paris đổi giờ.

| | Offset `+01:00` | ZoneId `Europe/Paris` |
|---|---|---|
| Biết đổi giờ mùa hè | Không | Có |
| Dùng cho | thời điểm đã xảy ra | lịch họp, nhắc việc tương lai |

## 2. Vì sao `plusDays(1)` khác cộng 24 giờ?

```java
ZonedDateTime t = ZonedDateTime.of(2024, 3, 30, 9, 0, 0, 0, ZoneId.of("Europe/Paris"));
t.plusDays(1);                 // 31/03 09:00 (giữ giờ đồng hồ)
t.plus(Duration.ofHours(24));  // 31/03 10:00 (ngày đó chỉ 23 giờ)
```

- Nhắc lịch hằng ngày dùng `plusDays` (theo lịch).
- Timeout, hết hạn token dùng `Duration` (theo giờ thật).

## 3. Lưu lịch tương lai thế nào?

- Lưu `LocalDateTime` + `ZoneId`, không đổi sẵn ra UTC.
- Chính phủ có thể đổi luật giờ; cập nhật JDK, hệ điều hành, database là tự đúng.

## Câu hỏi nối tiếp

- **Việt Nam không đổi giờ mùa hè, dùng offset cố định được không?** Việt Nam từng đổi offset trong lịch sử; đừng giả định cố định cho mọi vùng.
- **Dùng `EST`, `CST` được không?** Không, viết tắt mơ hồ; dùng `America/New_York`.
- **Bẫy:** "Một ngày luôn có 24 giờ." Ngày đổi giờ mùa hè có 23 hoặc 25 giờ.
