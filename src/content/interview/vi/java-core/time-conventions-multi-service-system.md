---
title: "Bạn đặt quy ước gì về thời gian cho một hệ thống nhiều service?"
level: senior
access: pro
order: 1160
tags: [datetime, timezone, testing, architecture]
posts: [datetime-timezone-cho-backend]
related: [unix-timestamp-instant-vs-localdate, zoneid-vs-offset-dst]
---

## Trả lời ngắn

Quy ước cốt lõi: lưu và truyền thời điểm bằng UTC (`Instant`, cột `timestamptz`, ISO-8601 có `Z` trong API và event), chỉ đổi sang giờ địa phương ở rìa hiển thị theo `ZoneId` của người dùng hoặc của địa điểm; khái niệm lịch (ngày check-in, ngày sinh) dùng `LocalDate` kèm `ZoneId` có chủ đích. Không phụ thuộc timezone mặc định của JVM hay server, và inject `Clock` thay vì gọi `Instant.now()` trực tiếp để test được.

## Giải thích sâu

### Bộ quy ước
- Mọi container chạy `TZ=UTC` và `-Duser.timezone=UTC`; JDBC driver và Jackson cấu hình UTC rõ ràng (`spring.jackson.time-zone`, `hibernate.jdbc.time_zone=UTC`).
- Timezone mặc định của JVM có thể khác server: JVM đọc biến `TZ`, `/etc/localtime` hoặc `-Duser.timezone` lúc khởi động và cache lại; image Docker tối giản thường không có tzdata nên rơi về UTC. Vì vậy code không được dùng `ZoneId.systemDefault()` cho logic nghiệp vụ.
- "Hôm nay" là khái niệm phụ thuộc zone: phải nói rõ hôm nay của ai (khách, khách sạn, cửa hàng).
- Cập nhật tzdata cho JDK, OS, database theo quy trình định kỳ.

### Case: hệ thống đặt phòng tính "hôm nay" sai cho khách ở nước ngoài
Nguyên nhân thường là `LocalDate.now()` chạy theo zone của server. Phân tích: xác định "hôm nay" thuộc về ai; với check-in thì đó là ngày ở khách sạn. Sửa: lưu `ZoneId` cho mỗi khách sạn, tính `LocalDate.now(clock.withZone(hotelZone))`, lưu ngày check-in là `LocalDate` (`date` trong DB), thêm test cho các zone lệch nhiều (`Pacific/Kiritimati` +14, `Pacific/Pago_Pago` −11) và ngày chuyển DST.

### Test code phụ thuộc thời gian
```java
class TokenService {
    private final Clock clock;
    TokenService(Clock clock) { this.clock = clock; }
    boolean expired(Token t) { return Instant.now(clock).isAfter(t.expiresAt()); }
}
// test
var clock = Clock.fixed(Instant.parse("2024-03-31T00:30:00Z"), ZoneOffset.UTC);
assertTrue(new TokenService(clock).expired(token));
```
Spring: khai báo bean `Clock.systemUTC()`; test thay bằng `Clock.fixed` hoặc một mutable clock tự viết để "tua" thời gian.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ghi điểm: so sánh thời điểm giữa các service không tin tuyệt đối vào đồng hồ máy (clock skew, NTP); dùng sequence hoặc version cho thứ tự.
- Nối tiếp: "Cron job chạy 2 giờ sáng ở zone có DST?" → có ngày không chạy hoặc chạy hai lần; chạy theo UTC hoặc chấp nhận và làm job idempotent.
- Log luôn in UTC kèm offset để tương quan giữa các service.
- **Hiểu lầm thường gặp:** để mọi thứ UTC là xong. Ngày lịch và lịch tương lai vẫn cần `ZoneId` của đúng chủ thể.
