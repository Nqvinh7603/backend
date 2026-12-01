---
title: "API trả ngày giờ định dạng nào, và Jackson/JDBC hay làm sai ngày giờ ở đâu?"
level: mid
access: pro
order: 320
subtopic: time-data
tags: [date-time, jackson, api]
posts: [luu-ngay-gio-trong-database-va-json]
related: [timestamp-vs-datetime-timestamptz, future-appointments-timezone-recurring]
quiz:
  question: "API Spring Boot trả `LocalDate` thành `[2023,10,1]` thay vì chuỗi `2023-10-01`. Nguyên nhân hay gặp nhất?"
  options:
    - "Database lưu cột ngày dưới dạng mảng số"
    - "Ai đó tự `new ObjectMapper()`, mất cấu hình Jackson của Spring Boot"
    - "`LocalDate` không serialize được thành chuỗi ISO 8601"
    - "Thiếu `@JsonFormat`, vì mặc định Spring Boot xuất ngày dạng mảng"
  answer: 1
  why: "`ObjectMapper` của Spring Boot đã tắt ghi ngày dạng timestamp nên ra chuỗi ISO. Tự tạo `ObjectMapper` mới bỏ mất cấu hình đó; không cần `@JsonFormat` trên từng field."
---

## Trả lời ngắn

**Thời điểm** trả ISO 8601 **có offset**, thường UTC (`"2023-09-25T09:20:52.342Z"`); **ngày lịch** trả `"2023-10-01"`. Không trả định dạng hiển thị: frontend tự hiển thị theo giờ địa phương.

```mermaid
flowchart TD
  V{"Giá trị là gì?"} -->|"thời điểm"| I["Instant / OffsetDateTime"]
  I --> J1["2023-09-25T09:20:52.342Z"]
  V -->|"ngày lịch"| D["LocalDate"]
  D --> J2["2023-10-01"]
```

**3 ý phải nói:**

1. `LocalDate` ra **mảng số** `[2023,10,1]` vì ai đó **tự `new ObjectMapper()`**, mất cấu hình của Spring Boot.
2. Jackson **chuẩn hoá offset về UTC**; cần offset gốc thì **lưu zone riêng**.
3. `Instant` ghi rồi đọc không bằng: **cắt độ chính xác** cho khớp DB (PostgreSQL giữ micro giây, MySQL làm tròn theo cột).

## 1. Chọn kiểu Java nào?

| Dữ liệu | Kiểu | JSON |
|---|---|---|
| Thời điểm đã xảy ra | `Instant` / `OffsetDateTime` | `"2023-09-25T09:20:52.342Z"` |
| Ngày sinh, ngày lễ | `LocalDate` | `"2023-10-01"` |
| Giờ hẹn tương lai | `LocalDateTime` + `ZoneId` | Hai field |

## 2. Vì sao `LocalDate` ra `[2023,10,1]`?

`WRITE_DATES_AS_TIMESTAMPS` đang bật. Spring Boot mặc định tắt, nên thường là ai đó **tự `new ObjectMapper()`** hoặc ghi đè bean, làm mất cấu hình của Boot.

- Inject mapper của Spring, hoặc tuỳ biến qua customizer của Boot.
- Thêm **test serialize** cho DTO có ngày giờ.

## 3. Vì sao `OffsetDateTime` mất offset?

`ADJUST_DATES_TO_CONTEXT_TIME_ZONE` bật mặc định: `"2024-01-01T10:00+07:00"` thành `03:00Z`. **Thời điểm vẫn đúng, offset gốc mất.**

- Chỉ cần thời điểm: dùng `Instant` trong DTO cho rõ ý.
- Offset/vùng có ý nghĩa nghiệp vụ (hoá đơn in theo giờ địa phương): tắt tính năng đó hoặc nhận **zone id thành field riêng**, vì `timestamptz` cũng không giữ offset.

## 4. Vì sao `Instant` ghi rồi đọc không bằng nhau?

`Instant.now()` trên JDK 17+ có thể có **micro/nano giây**. PostgreSQL giữ micro giây; MySQL giữ theo độ chính xác cột (mặc định 0) và **làm tròn**.

```java
Instant now = Instant.now().truncatedTo(ChronoUnit.MICROS);
repo.save(new Event(now));
assertThat(repo.findById(id).get().getAt()).isEqualTo(now);   // bằng nhau
```

## Câu hỏi nối tiếp

- **Làm sao test logic thời gian?** Tiêm `Clock`, dùng `Clock.fixed(...)` thay vì gọi `now()` trực tiếp.
- **JVM nên chạy múi giờ nào?** `-Duser.timezone=UTC` để kết quả không phụ thuộc máy.
- **Bẫy:** Dùng `LocalDateTime` cho thời điểm hệ thống. Nó không có múi giờ nên không phải một thời điểm.

::::deep[Spring Boot 4 và Jackson 3]
Spring Boot 4 chuyển mặc định sang Jackson 3 (package `tools.jackson`). Ở Jackson 3, hỗ trợ `java.time` có sẵn không cần module riêng, ghi ngày dạng số đã tắt mặc định, và các cờ ngày giờ như `WRITE_DATES_AS_TIMESTAMPS`, `ADJUST_DATES_TO_CONTEXT_TIME_ZONE` chuyển sang nhóm `DateTimeFeature`. Customizer tương ứng là `JsonMapperBuilderCustomizer`; dự án còn ở Jackson 2 dùng `Jackson2ObjectMapperBuilderCustomizer`. Nguyên tắc vẫn vậy: dùng mapper do Boot cấu hình, không tự tạo.
::::
