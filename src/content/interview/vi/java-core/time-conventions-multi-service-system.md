---
title: "Bạn đặt quy ước gì về thời gian cho một hệ thống nhiều service?"
level: senior
access: pro
order: 840
subtopic: date-time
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
---

## Trả lời ngắn

**Lưu và truyền thời điểm bằng UTC** (`Instant`, `timestamptz`, ISO-8601 có `Z`), **chỉ đổi sang giờ địa phương ở rìa hiển thị**. Ngày lịch dùng **`LocalDate` kèm `ZoneId` có chủ đích**; không dựa vào timezone mặc định của JVM và **inject `Clock`**.

```mermaid
flowchart TD
  A["API, event: ISO-8601 có Z"] --> S["Code: Instant + Clock inject"]
  S --> D["DB: timestamptz, UTC"]
  S -->|"ngày lịch"| L["LocalDate + ZoneId chủ thể"]
  S -->|"rìa hiển thị"| V["Đổi sang giờ địa phương"]
```

**3 ý phải nói:**

1. **Thời điểm UTC từ đầu tới cuối**: `Instant` trong code, `timestamptz` trong DB, ISO-8601 có `Z` trong API/event; **đổi zone ở rìa hiển thị**.
2. Ngày lịch dùng **`LocalDate` + `ZoneId` của đúng chủ thể** (khách sạn, cửa hàng); **không dùng `ZoneId.systemDefault()`** cho logic nghiệp vụ.
3. **Inject `Clock`** (`Clock.systemUTC()`), test bằng `Clock.fixed`; **tzdata** của JDK, OS, DB cập nhật định kỳ.

## 1. Bộ quy ước gồm những gì?

- **Thời điểm**: `Instant` trong code, `timestamptz` trong DB, ISO-8601 có `Z` trong API và event.
- **Môi trường**: container chạy `TZ=UTC` và `-Duser.timezone=UTC`; JDBC và Jackson cấu hình UTC rõ ràng (`spring.jackson.time-zone`, `hibernate.jdbc.time_zone=UTC`).
- **Không dùng `ZoneId.systemDefault()`** cho logic nghiệp vụ.
- **"Hôm nay" phải nói rõ của ai**: khách, khách sạn, cửa hàng.
- **tzdata** cho JDK, OS, database cập nhật theo quy trình định kỳ.
- **Log** luôn in UTC kèm offset để tương quan giữa các service.

## 2. Vì sao không tin timezone mặc định của JVM?

JVM đọc biến `TZ`, `/etc/localtime` hoặc `-Duser.timezone` lúc khởi động rồi **cache lại**, nên có thể khác server. Image Docker tối giản thường không có tzdata nên rơi về UTC. Cùng một code, mỗi môi trường ra một kết quả.

## 3. Case: "hôm nay" sai cho khách ở nước ngoài?

1. **Nguyên nhân**: `LocalDate.now()` chạy theo zone của server.
2. **Phân tích**: "hôm nay" của check-in là ngày **ở khách sạn**.
3. **Sửa**: lưu `ZoneId` cho mỗi khách sạn; tính `LocalDate.now(clock.withZone(hotelZone))`; lưu ngày check-in là `LocalDate` (`date` trong DB).
4. **Test**: zone lệch nhiều (`Pacific/Kiritimati` +14, `Pacific/Pago_Pago` −11) và ngày chuyển DST.

## 4. Test code phụ thuộc thời gian thế nào?

```java
class TokenService {
    private final Clock clock;
    TokenService(Clock clock) { this.clock = clock; }
    boolean expired(Token t) { return Instant.now(clock).isAfter(t.expiresAt()); }
}
var clock = Clock.fixed(Instant.parse("2024-03-31T00:30:00Z"), ZoneOffset.UTC);
assertTrue(new TokenService(clock).expired(token));
```

Spring: khai báo bean `Clock.systemUTC()`; test thay bằng `Clock.fixed` hoặc một mutable clock tự viết để "tua" thời gian.

## Câu hỏi nối tiếp

- **So thứ tự sự kiện giữa các service bằng giờ máy được không?** Không tin tuyệt đối: có clock skew (lệch đồng hồ), NTP chỉnh giờ; dùng sequence hoặc version.
- **Cron chạy 2 giờ sáng ở zone có DST?** Có ngày không chạy hoặc chạy hai lần; chạy theo UTC, hoặc làm job idempotent.
- **Bẫy:** "Để mọi thứ UTC là xong." Ngày lịch và lịch tương lai vẫn cần `ZoneId` của đúng chủ thể.
