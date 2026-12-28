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

Thời điểm trả chuỗi ISO 8601 có offset, thường là UTC. Ngày lịch trả `"2023-10-01"`. Frontend tự đổi sang giờ địa phương và định dạng hiển thị.

```mermaid
flowchart TD
  V{"Giá trị là gì?"} -->|"thời điểm"| I["Instant / OffsetDateTime"]
  I --> J1["2023-09-25T09:20:52.342Z"]
  V -->|"ngày lịch"| D["LocalDate"]
  D --> J2["2023-10-01"]
```

**3 ý phải nói:**

1. Dùng mapper Spring Boot đã cấu hình.
2. Jackson đổi offset về UTC.
3. Cắt độ chính xác cho khớp DB.

## 1. Chọn `Instant`, `LocalDate` hay `LocalDateTime`

Một response có `createdAt` và `birthday`. `createdAt` là một thời điểm, người ở Hà Nội và ở Tokyo thấy giờ khác nhau. `birthday` là một ngày trên lịch; đổi múi giờ cho nó có thể làm lệch một ngày.

| Dữ liệu | Kiểu | JSON |
|---|---|---|
| thời điểm đã xảy ra | `Instant` | `"2023-09-25T09:20:52.342Z"` |
| ngày sinh, ngày lễ | `LocalDate` | `"2023-10-01"` |
| giờ hẹn tương lai | `LocalDateTime` + `ZoneId` | hai field |

## 2. Tự tạo `ObjectMapper` làm `LocalDate` thành mảng

API trả `[2023,10,1]` thường vì có chỗ gọi `new ObjectMapper()` của Jackson 2. Mapper đó không có cấu hình của Spring Boot: đăng ký `JavaTimeModule` thì ngày ra mảng, không đăng ký thì ném exception. Jackson 3 đi kèm Boot 4 mặc định đã ghi chuỗi ISO.

Nên inject mapper của Spring, cần chỉnh thì khai báo `JsonMapperBuilderCustomizer` (Boot 4). Viết thêm test serialize cho DTO có ngày giờ.

## 3. Mất offset ở Jackson, mất nano giây ở database

Client gửi giờ `10:00+07:00`, Jackson đọc vào `OffsetDateTime` thành `03:00Z`. Thời điểm vẫn đúng nhưng offset gốc đã mất. Cần giờ địa phương thì thêm field riêng cho zone.

Lỗi còn lại hay gặp trong test: lưu `Instant.now()` rồi đọc lên thì `equals` trả `false`. Java có thể giữ tới nano giây, PostgreSQL chỉ giữ micro giây, MySQL làm tròn theo khai báo của cột. Cắt trước khi lưu bằng `Instant.now().truncatedTo(ChronoUnit.MICROS)`.

## Câu hỏi nối tiếp

- **Test logic thời gian thế nào?** Inject `Clock` và truyền `Clock.fixed(...)` trong test.
- **JVM nên chạy múi giờ nào?** Đặt `-Duser.timezone=UTC` để kết quả không phụ thuộc máy.
- **Bẫy:** Lưu giờ tạo đơn bằng `LocalDateTime`. Hai server khác múi giờ sẽ ghi hai giá trị khác nhau cho cùng một lúc.
