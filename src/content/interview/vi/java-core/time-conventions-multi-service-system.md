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

Lưu và truyền thời điểm bằng UTC, chỉ đổi sang giờ địa phương khi hiển thị. Ngày lịch dùng `LocalDate` kèm múi giờ của chủ thể.

```mermaid
flowchart TD
  A["API, event: ISO-8601 có Z"] --> S["Code: Instant + Clock inject"]
  S --> D["DB: timestamptz, UTC"]
  S -->|"ngày lịch"| L["LocalDate + ZoneId chủ thể"]
  S -->|"rìa hiển thị"| V["Đổi sang giờ địa phương"]
```

**3 ý phải nói:**

1. Không dựa vào múi giờ của server.
2. "Hôm nay" phải rõ của ai.
3. Inject `Clock` để test thời gian.

## 1. `LocalDate.now()` ra ngày hôm qua lúc 3 giờ sáng ở Hà Nội

Khách nhận phòng ở Hà Nội lúc 3 giờ sáng 29/12, hệ thống lại ghi ngày 28/12. Server chạy UTC, lúc đó mới 20 giờ ngày 28, và `LocalDate.now()` lấy múi giờ mặc định của JVM. Ngày nào cũng vậy, cho tới 7 giờ sáng giờ Việt Nam.

Cách sửa là lưu `ZoneId` cho từng khách sạn rồi tính `LocalDate.now(clock.withZone(hotelZone))`. Test thêm múi giờ xa như +14, −11 và ngày đổi giờ mùa hè.

## 2. Quy ước UTC cho code, database, API và log

- Code giữ thời điểm bằng `Instant`, database dùng `timestamptz`.
- API và event dùng ISO-8601 có `Z`.
- Container đặt `TZ=UTC`, log in giờ UTC để ghép được log của nhiều service.
- Cấm `ZoneId.systemDefault()` trong logic nghiệp vụ.

Dòng cuối vẫn cần dù container đã là UTC, vì máy của dev thường để giờ Việt Nam.

## 3. Inject `Clock` để test token hết hạn

```java
class TokenService {
    private final Clock clock;
    TokenService(Clock clock) { this.clock = clock; }
    boolean expired(Token t) { return Instant.now(clock).isAfter(t.expiresAt()); }
}
var clock = Clock.fixed(Instant.parse("2024-03-31T00:30:00Z"), ZoneOffset.UTC);
```

Test truyền `Clock.fixed` nên chạy ngày nào cũng cùng kết quả. Mốc trong ví dụ là nửa tiếng trước khi Paris chuyển sang giờ mùa hè.

## Câu hỏi nối tiếp

- **So thứ tự sự kiện giữa các service bằng giờ máy được không?** Không chắc, vì đồng hồ các máy lệch nhau. Dùng số thứ tự hoặc version.
- **Cron 2 giờ sáng ở vùng có giờ mùa hè?** Có ngày bị bỏ qua hoặc chạy hai lần. Đặt lịch theo UTC, hoặc làm job chạy lặp vẫn an toàn.
- **Bẫy:** Đổi mọi thứ sang UTC vẫn chưa đủ. Lịch hẹn 9 giờ sáng tháng sau mà chỉ lưu UTC thì sẽ lệch khi vùng đó đổi luật giờ.
