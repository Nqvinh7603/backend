---
title: "API trả ngày giờ định dạng nào, và Jackson/JDBC hay làm sai ngày giờ ở đâu?"
level: mid
access: pro
order: 320
subtopic: time-data
tier: extended
tags: [date-time, jackson, api]
posts: [luu-ngay-gio-trong-database-va-json]
related: [timestamp-vs-datetime-timestamptz, future-appointments-timezone-recurring]
quiz:
  question: "API Spring Boot trả `LocalDate` thành `[2023,10,1]` thay vì chuỗi `2023-10-01`. Nguyên nhân hay gặp nhất?"
  options:
    - "Database lưu cột ngày dưới dạng mảng số"
    - "Ai đó tự tạo `ObjectMapper` của Jackson 2, mất cấu hình của Spring Boot"
    - "`LocalDate` không serialize được thành chuỗi ISO 8601"
    - "Thiếu `@JsonFormat`, vì mặc định Spring Boot xuất ngày dạng mảng"
  answer: 1
  why: "Mapper của Spring Boot ghi ngày thành chuỗi ISO. Tự tạo `ObjectMapper` Jackson 2 mà chỉ thêm `JavaTimeModule` thì ra mảng, vì Jackson 2 mặc định ghi ngày dạng timestamp. Không cần `@JsonFormat` trên từng field."
  wrong:
    - "DB lưu kiểu `DATE`. Mảng `[2023,10,1]` là do Jackson tạo ra lúc serialize, không phải từ database."
    - "`LocalDate` serialize thành `2023-10-01` bình thường khi mapper tắt chế độ ghi ngày dạng timestamp."
    - "Mặc định mapper của Spring Boot đã xuất ngày dạng chuỗi ISO, không cần `@JsonFormat` trên từng field."
---

## Trả lời ngắn

**Thời điểm** trả chuỗi ISO 8601 **có offset**, thường UTC (`"2023-09-25T09:20:52.342Z"`); **ngày lịch** trả `"2023-10-01"`. Không trả định dạng hiển thị: frontend tự đổi sang giờ địa phương.

```mermaid
flowchart TD
  V{"Giá trị là gì?"} -->|"thời điểm"| I["Instant / OffsetDateTime"]
  I --> J1["2023-09-25T09:20:52.342Z"]
  V -->|"ngày lịch"| D["LocalDate"]
  D --> J2["2023-10-01"]
```

**3 ý phải nói:**

1. Dùng `ObjectMapper` của Spring Boot.
2. Jackson đổi offset về UTC.
3. Cắt độ chính xác cho khớp DB.

## 1. Chọn kiểu Java nào?

Giống phân biệt "lúc 9:20 sáng nay ở Hà Nội" (một thời điểm) với "ngày 1/10" (một ô trên lịch, ở đâu cũng là ngày đó).

| Dữ liệu | Kiểu | JSON |
|---|---|---|
| thời điểm đã xảy ra | `Instant` | `"2023-09-25T09:20:52.342Z"` |
| ngày sinh, ngày lễ | `LocalDate` | `"2023-10-01"` |
| giờ hẹn tương lai | `LocalDateTime` + `ZoneId` | hai field |

## 2. Vì sao `LocalDate` ra `[2023,10,1]`?

Spring Boot đã cấu hình Jackson ghi ngày thành chuỗi ISO. Thường là ai đó **tự tạo `ObjectMapper` của Jackson 2** và mất cấu hình đó.
- Jackson 2: có `JavaTimeModule` thì ra mảng, thiếu thì ném exception.
- Jackson 3 (Boot 4) mặc định ghi chuỗi ISO.
- Inject mapper của Spring, hoặc tuỳ biến qua customizer của Boot (Boot 4 dùng Jackson 3: `JsonMapperBuilderCustomizer`).
- Thêm test serialize cho DTO có ngày giờ.

## 3. Hai lỗi ngày giờ hay gặp khác?

- **Mất offset**: Jackson đổi `"10:00+07:00"` thành `03:00Z`. Thời điểm vẫn đúng, offset gốc mất; cần giờ địa phương thì lưu **zone thành field riêng**.
- **Ghi rồi đọc không bằng**: `Instant.now()` có nano giây, PostgreSQL chỉ giữ micro giây, MySQL làm tròn theo cột. Cắt trước khi lưu: `Instant.now().truncatedTo(ChronoUnit.MICROS)`.

## Câu hỏi nối tiếp

- **Test logic thời gian thế nào?** Tiêm `Clock`, dùng `Clock.fixed(...)` thay vì gọi `now()` trực tiếp.
- **JVM chạy múi giờ nào?** `-Duser.timezone=UTC` để kết quả không phụ thuộc máy.
- **Bẫy:** Dùng `LocalDateTime` cho thời điểm hệ thống. Nó không có múi giờ nên không phải một thời điểm.
