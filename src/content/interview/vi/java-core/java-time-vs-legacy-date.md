---
title: "Vì sao java.time thay cho Date và Calendar? Dùng LocalDate, LocalDateTime, Instant thế nào?"
level: junior
access: free
order: 810
subtopic: date-time
tags: [datetime, java-time, immutability]
posts: [datetime-timezone-cho-backend]
related: [unix-timestamp-instant-vs-localdate, zoneid-vs-offset-dst, java-immutable-class-design]
---

## Trả lời ngắn

`java.util.Date`, `Calendar`, `SimpleDateFormat` **mutable** (sửa được), **không thread-safe** và dễ nhầm (tháng tính từ 0). **`java.time`** (Java 8, JSR 310) **bất biến**, thread-safe, tách rõ từng khái niệm: **`LocalDate`** (chỉ ngày), **`LocalTime`** (chỉ giờ), **`LocalDateTime`** (ngày + giờ, chưa có zone), **`Instant`** (một thời điểm tuyệt đối). Code mới chỉ dùng `java.time`.

## 1. `Date` và `Calendar` sai ở đâu?

- **Mutable**: truyền `Date` cho chỗ khác, nó gọi `setTime(...)` là giá trị của bạn đổi theo.
- **Không thread-safe**: `SimpleDateFormat` dùng chung làm static field cho kết quả sai ngẫu nhiên khi nhiều request.
- **Dễ nhầm**: `Calendar.JANUARY == 0`; `date.getYear()` trả năm trừ 1900.
- **Tên gây hiểu lầm**: `Date` thực chất là một thời điểm (mili giây từ epoch), không phải "ngày".

## 2. Bốn kiểu chính dùng khi nào?

| Kiểu | Chứa | Ví dụ |
|---|---|---|
| `LocalDate` | năm-tháng-ngày | ngày sinh, ngày hết hạn hợp đồng |
| `LocalTime` | giờ-phút-giây | giờ mở cửa 09:00 |
| `LocalDateTime` | ngày + giờ, không zone | lịch hẹn khi zone lưu riêng |
| `Instant` | thời điểm trên trục UTC | `created_at`, log, hết hạn token |

Cần zone thì thêm `ZonedDateTime` (theo `ZoneId`, có luật DST) hoặc `OffsetDateTime` (offset cố định).

## 3. Dùng API thế nào?

Mọi phép "sửa" **trả object mới**, object cũ giữ nguyên:

```java
LocalDate d = LocalDate.of(2024, 1, 31);
d.plusMonths(1);                 // 2024-02-29 (tự kẹp về ngày cuối tháng)
d.plusDays(1).isAfter(d);        // true
d.getDayOfWeek();                // WEDNESDAY
d.format(DateTimeFormatter.ofPattern("dd/MM/yyyy"));   // "31/01/2024"
LocalDate.parse("2024-12-25");   // ISO-8601 mặc định
```

`DateTimeFormatter` bất biến, khai báo `static final` dùng chung thoải mái.

## 4. Đổi qua lại với code cũ thế nào?

```java
Instant i = legacyDate.toInstant();                    // Date → Instant
Date back = Date.from(i);                              // Instant → Date
LocalDateTime ldt = LocalDateTime.ofInstant(i, ZoneId.of("Asia/Ho_Chi_Minh"));
Instant again = ldt.atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant();
```

Luôn ghi rõ zone khi chuyển giữa "giờ trên đồng hồ" và thời điểm tuyệt đối.

## Tóm tắt

- `Date`/`Calendar`/`SimpleDateFormat`: mutable, không thread-safe, dễ nhầm.
- `java.time`: bất biến, mỗi khái niệm một kiểu.
- Ngày: `LocalDate`. Thời điểm sự kiện: `Instant`.
- `plus...` trả object mới; formatter dùng chung được.

## Câu hỏi nối tiếp

- **`created_at` nên là `LocalDateTime` không?** Không: nó không biết giờ đó ở zone nào. Dùng `Instant` (cột `timestamptz` trên PostgreSQL).
- **`LocalDateTime.now()` trên server có gì nguy hiểm?** Nó lấy zone mặc định của máy; container UTC và máy dev +07 cho hai kết quả khác nhau. Truyền `Clock` hoặc `ZoneId` rõ ràng, test cũng dễ hơn.
- **Đo thời gian chạy dùng gì?** `System.nanoTime()` hoặc `Duration.between` trên hai `Instant`; khoảng ngày lịch dùng `Period` / `ChronoUnit.DAYS.between`.
- **Bẫy:** "`Instant` có timezone UTC." Nó không có zone nào; chỉ là khi in ra thì dùng dạng UTC (`...Z`).

::::deep[Chi tiết JDBC, Jackson và độ chính xác]
- JDBC 4.2 đọc/ghi thẳng `LocalDate`, `LocalDateTime`, `OffsetDateTime` qua `getObject(col, LocalDate.class)`; Hibernate 6+ map sẵn cả `Instant`.
- Jackson 2 cần module `jackson-datatype-jsr310` và nên tắt `WRITE_DATES_AS_TIMESTAMPS` để ra chuỗi ISO-8601. Jackson 3 (mặc định trong Spring Boot 4) đã gộp sẵn hỗ trợ `java.time` và mặc định ghi ISO-8601.
- `Instant.now()` trên JDK hiện đại có độ phân giải tới micro giây (tuỳ OS); PostgreSQL lưu tới micro giây, nên so sánh sau khi đọc lại có thể lệch phần nano.
::::
