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

Offset (`+07:00`) là độ lệch so với UTC tại một lúc. `ZoneId` (`Europe/Paris`) là một vùng có luật giờ, gồm cả giờ mùa hè (DST).

```mermaid
flowchart TD
  T["2024-03-30 09:00<br/>Europe/Paris"] -->|"plusDays(1)"| D["03-31 09:00+02:00<br/>giữ giờ đồng hồ"]
  T -->|"plus 24 giờ Duration"| H["03-31 10:00+02:00<br/>ngày đó chỉ 23 giờ"]
```

**3 ý phải nói:**

1. `plusDays(1)` giữ nguyên giờ đồng hồ.
2. Cộng `Duration` là cộng giờ thật.
3. Ngày đổi giờ có 23 hoặc 25 giờ.

## 1. `Europe/Paris` đổi offset hai lần mỗi năm

Mùa đông Paris ở `+01:00`. Cuối tháng 3 thành phố này chuyển sang `+02:00`, cuối tháng 10 quay về. `ZoneId` biết các mốc đó, còn `+01:00` thì mãi là lệch một tiếng.

Vì vậy thời điểm đã xảy ra chỉ cần offset là đủ rõ. Lịch họp và nhắc việc trong tương lai cần `ZoneId`, vì offset của ngày đó phải tra theo luật.

## 2. `plusDays(1)` ra 9 giờ, cộng 24 giờ ra 10 giờ

```java
ZonedDateTime t = ZonedDateTime.of(2024, 3, 30, 9, 0, 0, 0, ZoneId.of("Europe/Paris"));
t.plusDays(1);                 // 31/03 09:00 (giữ giờ đồng hồ)
t.plus(Duration.ofHours(24));  // 31/03 10:00 (ngày đó chỉ 23 giờ)
```

Rạng sáng 31/3, đồng hồ Paris nhảy từ 2 giờ lên 3 giờ. Từ 9 giờ hôm trước tới 9 giờ hôm sau chỉ có 23 giờ thật, nên đủ 24 giờ thì đồng hồ đã chỉ 10 giờ.

Nhắc uống thuốc lúc 9 giờ mỗi sáng thì dùng `plusDays`. Token sống 24 giờ thì dùng `Duration`.

## 3. Lịch hẹn tương lai lưu `LocalDateTime` kèm `ZoneId`

Khách hẹn 9 giờ sáng ở Paris thì lưu đúng "9 giờ" và `Europe/Paris`. Nếu đổi sẵn ra UTC rồi nước đó đổi luật giờ, cuộc hẹn sẽ lệch. Lưu theo cách trên thì chỉ cần cập nhật dữ liệu múi giờ của JDK, hệ điều hành và database.

## Câu hỏi nối tiếp

- **Việt Nam không có giờ mùa hè, dùng offset cố định được không?** Vẫn nên dùng `Asia/Ho_Chi_Minh`, vì Việt Nam từng đổi offset trong lịch sử.
- **Dùng `EST`, `CST` được không?** Không. `CST` vừa là giờ miền Trung nước Mỹ, vừa là giờ Trung Quốc. Dùng `America/Chicago`.
- **Bẫy:** Viết `plusHours(24)` để sang ngày mai. Test chạy đúng gần như cả năm, tới ngày đổi giờ thì mọi lịch nhắc lệch một tiếng.
