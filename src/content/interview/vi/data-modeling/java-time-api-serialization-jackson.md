---
title: "API trả ngày giờ định dạng nào, và Jackson/JDBC hay làm sai ngày giờ ở đâu?"
level: mid
access: pro
order: 1090
tags: [date-time, jackson, api]
posts: [luu-ngay-gio-trong-database-va-json]
related: [timestamp-vs-datetime-timestamptz, future-appointments-timezone-recurring]
---

## Trả lời ngắn

Thời điểm trả chuỗi RFC 3339/ISO 8601 có offset, thường là UTC (`"2023-09-25T09:20:52.342Z"`); ngày lịch trả `"2023-10-01"`. Không trả định dạng hiển thị như `25/09/2023`, frontend tự hiển thị theo giờ địa phương. Lỗi hay gặp: `LocalDate` ra mảng `[2023,10,1]` vì `WRITE_DATES_AS_TIMESTAMPS` bật, Jackson chuẩn hoá `OffsetDateTime` về UTC làm mất offset gốc, và `Instant` đọc lại từ DB không bằng giá trị đã ghi do làm tròn phần lẻ giây.

## Giải thích sâu

### LocalDate thành mảng

Spring Boot mặc định tắt `WRITE_DATES_AS_TIMESTAMPS`. Khi thấy `[2023,10,1]` thường là ai đó tự `new ObjectMapper()` hoặc ghi đè bean mà không dùng builder, nên mất cấu hình của Boot. Sửa: inject `ObjectMapper` của Spring, hoặc tuỳ biến qua `Jackson2ObjectMapperBuilderCustomizer`; thêm test serialize cho DTO có ngày giờ.

### OffsetDateTime mất offset

`DeserializationFeature.ADJUST_DATES_TO_CONTEXT_TIME_ZONE` bật mặc định: `"2024-01-01T10:00+07:00"` thành `03:00Z`. Thời điểm vẫn đúng, offset gốc mất. Chỉ cần thời điểm thì dùng `Instant` trong DTO cho rõ ý. Offset/vùng có ý nghĩa nghiệp vụ (hoá đơn in theo giờ địa phương) thì tắt tính năng đó hoặc nhận zone id thành field riêng — vì `timestamptz` cũng không giữ offset.

### Instant ghi rồi đọc không bằng nhau

`Instant.now()` trên JDK 17+ có thể có micro/nano giây. PostgreSQL giữ micro giây; MySQL giữ theo độ chính xác cột (mặc định 0) và làm tròn.

```java
Instant now = Instant.now().truncatedTo(ChronoUnit.MICROS);
repo.save(new Event(now));
assertThat(repo.findById(id).get().getAt()).isEqualTo(now);
// test: inject Clock, dùng Clock.fixed(...)
```

## Mẹo trả lời / Câu hỏi nối tiếp

- Map kiểu Java: thời điểm → `Instant`/`OffsetDateTime`; ngày sinh, ngày lễ → `LocalDate`; giờ hẹn tương lai → `LocalDateTime` + `ZoneId`.
- Đặt `-Duser.timezone=UTC` cho JVM để kết quả không phụ thuộc máy chạy.
- Ý Senior: tiêm `Clock` thay vì gọi `now()` trực tiếp để test được logic thời gian.
- **Hiểu lầm thường gặp:** `java.util.Date`/`LocalDateTime` cho thời điểm hệ thống — `LocalDateTime` không có múi giờ nên không phải một thời điểm.
