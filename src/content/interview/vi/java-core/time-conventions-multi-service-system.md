---
title: "Bạn đặt quy ước gì về thời gian cho một hệ thống nhiều service?"
level: senior
access: pro_only
order: 840
subtopic: date-time
tier: extended
tags: [datetime, timezone, testing, architecture]
posts: [datetime-timezone-cho-backend]
related: [unix-timestamp-instant-vs-localdate, zoneid-vs-offset-dst, future-appointments-timezone-recurring]
quiz:
  question: "Cửa hàng ở Hà Nội, server chạy timezone UTC, code tính \"hôm nay\" bằng `LocalDate.now()`. Sai ở đâu?"
  options:
    - "Không sai, vì `LocalDate` là ngày lịch, không phụ thuộc timezone"
    - "Nó lấy zone UTC của JVM, nên trước 7h sáng giờ VN ra ngày hôm qua"
    - "Chỉ sai khi có DST, Việt Nam không có nên ổn"
    - "Sai vì phải dùng `LocalDateTime.now()` để biết cả giờ hiện tại"
  answer: 1
  why: "`LocalDate.now()` dùng `ZoneId.systemDefault()`, nên kết quả phụ thuộc máy chạy. Ngày lịch phải tính bằng `ZoneId` của đúng chủ thể, với `Clock` được inject."
  wrong:
    - "Giá trị `LocalDate` không mang timezone, nhưng `now()` phải lấy zone mặc định của JVM để biết hôm nay là ngày nào."
    - "Không liên quan tới DST: Hà Nội luôn lệch UTC 7 tiếng, nên sáng sớm nào ngày cũng lệch."
    - "`LocalDateTime.now()` cũng lấy zone mặc định của JVM, nên vẫn ra giờ UTC chứ không phải giờ Hà Nội."
---

## Trả lời ngắn

**Lưu và truyền thời điểm bằng UTC** (`Instant`, `timestamptz`), **chỉ đổi sang giờ địa phương khi hiển thị**. Ngày lịch dùng `LocalDate` kèm **múi giờ của chủ thể**.

```mermaid
flowchart TD
  A["API, event: ISO-8601 có Z"] --> S["Code: Instant + Clock inject"]
  S --> D["DB: timestamptz, UTC"]
  S -->|"ngày lịch"| L["LocalDate + ZoneId chủ thể"]
  S -->|"rìa hiển thị"| V["Đổi sang giờ địa phương"]
```

**3 ý phải nói:**

1. Không dựa vào múi giờ mặc định của server.
2. "Hôm nay" phải rõ là của ai.
3. Inject `Clock` để test được thời gian.

## 1. Bộ quy ước gồm những gì?

Giống sân bay: lịch bay nội bộ ghi theo một giờ chuẩn, màn hình cho khách mới đổi sang giờ địa phương.

- Code dùng `Instant`, database dùng `timestamptz`, API dùng chuẩn ISO-8601 có `Z`.
- Container chạy `TZ=UTC`; không dùng `ZoneId.systemDefault()` cho logic nghiệp vụ.
- Log in giờ UTC để so giữa các service.

## 2. Case: "hôm nay" sai cho khách ở nước ngoài?

- **Lỗi**: `LocalDate.now()` lấy múi giờ của server.
- **Sửa**: lưu `ZoneId` cho mỗi khách sạn, tính `LocalDate.now(clock.withZone(hotelZone))`.
- **Test**: múi giờ lệch nhiều (+14, −11) và ngày đổi giờ mùa hè.

## 3. Test code phụ thuộc thời gian thế nào?

```java
class TokenService {
    private final Clock clock;
    TokenService(Clock clock) { this.clock = clock; }
    boolean expired(Token t) { return Instant.now(clock).isAfter(t.expiresAt()); }
}
var clock = Clock.fixed(Instant.parse("2024-03-31T00:30:00Z"), ZoneOffset.UTC);
```

## Câu hỏi nối tiếp

- **So thứ tự sự kiện giữa các service bằng giờ máy được không?** Không chắc: đồng hồ các máy lệch nhau; dùng số thứ tự hoặc version.
- **Cron chạy 2 giờ sáng ở vùng có đổi giờ mùa hè?** Có ngày không chạy hoặc chạy hai lần; chạy theo UTC hoặc làm job chạy lặp vẫn an toàn.
- **Bẫy:** "Để mọi thứ UTC là xong." Ngày lịch và lịch tương lai vẫn cần múi giờ của đúng chủ thể.
