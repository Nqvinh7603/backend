---
title: "Lưu thời điểm trong DB thế nào: TIMESTAMP, DATETIME hay timestamptz?"
level: junior
access: pro
order: 1010
tags: [date-time, timezone, data-types]
posts: [luu-ngay-gio-trong-database-va-json, json-ddl-online-kieu-du-lieu-va-view]
related: [java-time-api-serialization-jackson, future-appointments-timezone-recurring]
---

## Trả lời ngắn

Thời điểm hệ thống (`created_at`, `paid_at`) lưu dưới dạng một instant UTC: PostgreSQL dùng `timestamptz`, MySQL dùng `DATETIME(6)` với quy ước UTC ép ở driver (hoặc `TIMESTAMP(6)` nếu chấp nhận giới hạn 2038), Java dùng `Instant`. `timestamptz` không lưu timezone, nó chỉ quy đổi về UTC khi ghi và về `TimeZone` của session khi đọc.

## Giải thích sâu

### MySQL

| | `TIMESTAMP` | `DATETIME` |
|---|---|---|
| Lưu | UTC, đổi theo `time_zone` của session | nguyên giá trị, không có múi giờ |
| Phạm vi | 1970 → 2038-01-19 03:14:07 UTC | năm 1000 → 9999 |
| Dung lượng | 4 byte (+ phần lẻ) | 5 byte (+ phần lẻ) |

Cả hai mặc định 0 chữ số thập phân và làm tròn phần lẻ, nên luôn khai báo `(6)` nếu cần micro giây.

### PostgreSQL

`timestamptz` lưu micro giây UTC. Giá trị có offset được đổi về UTC; giá trị không offset được hiểu theo `TimeZone` của session. `timestamp` (without time zone) chỉ là "giờ đồng hồ", hợp cho giờ địa phương có chủ đích, không hợp cho thời điểm.

### Lọc theo ngày

`WHERE date(created_at) = '2024-06-10'` vừa phụ thuộc timezone session (PgJDBC đặt theo timezone của JVM) vừa bọc cột nên không dùng index. Viết thành khoảng nửa mở với offset tường minh:

```sql
WHERE created_at >= '2024-06-10T00:00+07:00'
  AND created_at <  '2024-06-11T00:00+07:00'
```

### Dữ liệu đã lẫn lộn UTC và giờ địa phương

Chặn thiệt hại trước: ép JVM và driver về UTC (Connector/J `connectionTimeZone=UTC`, `forceConnectionTimeZoneToSession=true`). Sau đó phân loại dữ liệu cũ theo service/phiên bản đã ghi, migrate kiểu expand/contract: cột mới UTC, backfill theo batch bằng `CONVERT_TZ`, dual write, đối soát, rồi bỏ cột cũ.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Thế lịch hẹn tương lai thì sao?" — lúc đó lưu giờ địa phương + zone id, không chỉ instant.
- Ý Senior: viết quy ước thời gian thành ADR và thêm test tích hợp ghi rồi đọc lại qua driver thật.
- Kiểm tra `SHOW time_zone`/`SHOW TimeZone` và `-Duser.timezone` khi debug lệch 7 tiếng.
- **Hiểu lầm thường gặp:** `timestamptz` "lưu kèm timezone" — nó không nhớ offset gốc; cần thì lưu zone id ở cột riêng.
