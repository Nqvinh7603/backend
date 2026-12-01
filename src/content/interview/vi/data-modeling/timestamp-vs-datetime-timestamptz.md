---
title: "Lưu thời điểm trong DB thế nào: TIMESTAMP, DATETIME hay timestamptz?"
level: junior
access: pro
order: 310
subtopic: time-data
tags: [date-time, timezone, data-types]
posts: [luu-ngay-gio-trong-database-va-json, json-ddl-online-kieu-du-lieu-va-view]
related: [java-time-api-serialization-jackson, future-appointments-timezone-recurring]
quiz:
  question: "Cần lấy đơn tạo trong ngày 01/12 theo giờ Việt Nam từ cột `timestamptz` có index. Điều kiện nào đúng?"
  options:
    - "`created_at >= '2026-12-01 00:00+07' AND created_at < '2026-12-02 00:00+07'`"
    - "`date(created_at) = '2026-12-01'`, vì kết quả không phụ thuộc timezone"
    - "`date(created_at AT TIME ZONE 'UTC') = '2026-12-01'`, vì DB lưu UTC"
    - "`created_at::text LIKE '2026-12-01%'` để vẫn dùng được index"
  answer: 0
  why: "Khoảng nửa mở có offset dùng được index và không phụ thuộc timezone session. `date(created_at)` phụ thuộc timezone session và mất index; ngày UTC thì lệch 7 giờ so với ngày Việt Nam."
---

## Trả lời ngắn

**Thời điểm hệ thống** lưu dưới dạng **một instant UTC**: PostgreSQL `timestamptz`, MySQL `DATETIME(6)` quy ước UTC, Java `Instant`. `timestamptz` **không lưu timezone**: đổi về UTC khi ghi, về `TimeZone` của session khi đọc.

```mermaid
flowchart TD
  J["Java Instant"] -->|"ghi: đổi về UTC"| D["timestamptz<br/>lưu instant UTC"]
  D -->|"đọc: theo TimeZone session"| O["10:00+07:00"]
  D -->|"lọc ngày"| F["Khoảng nửa mở<br/>có offset"]
```

**3 ý phải nói:**

1. Thời điểm: **instant UTC** (`timestamptz`, `DATETIME(6)` UTC, `Instant`); `timestamptz` **không nhớ offset gốc**.
2. MySQL **`TIMESTAMP` hết hạn năm 2038**; khai báo **`(6)`** cho micro giây.
3. Lọc ngày bằng **khoảng nửa mở có offset**, không `date(created_at)` (phụ thuộc timezone session, mất index).

## 1. MySQL `TIMESTAMP` khác `DATETIME` ra sao?

| Tiêu chí | `TIMESTAMP` | `DATETIME` |
|---|---|---|
| Lưu | UTC, đổi theo `time_zone` của session | Nguyên giá trị, không múi giờ |
| Phạm vi | 1970 → 2038-01-19 03:14:07 UTC | Năm 1000 → 9999 |
| Dung lượng | 4 byte (+ phần lẻ) | 5 byte (+ phần lẻ) |

Cả hai mặc định **0 chữ số thập phân và làm tròn**: khai báo `(6)` nếu cần micro giây.

## 2. PostgreSQL thì sao?

- **`timestamptz`**: lưu micro giây UTC. Giá trị có offset đổi về UTC; không có offset thì hiểu theo `TimeZone` của session.
- **`timestamp`** (without time zone): chỉ là "giờ đồng hồ", hợp cho giờ địa phương có chủ đích, **không hợp cho thời điểm**.

## 3. Lọc theo ngày thế nào cho đúng?

`WHERE date(created_at) = '2024-06-10'` vừa **phụ thuộc timezone session** (pgjdbc đặt theo timezone JVM), vừa **bọc cột nên mất index**. Viết khoảng nửa mở với offset rõ ràng:

```sql
WHERE created_at >= '2024-06-10T00:00+07:00'
  AND created_at <  '2024-06-11T00:00+07:00'
```

## 4. Dữ liệu đã lẫn UTC và giờ địa phương thì sửa sao?

1. **Chặn thiệt hại**: ép JVM và driver về UTC (Connector/J `connectionTimeZone=UTC`, `forceConnectionTimeZoneToSession=true`).
2. **Phân loại** dữ liệu cũ theo service/phiên bản đã ghi.
3. **Expand/contract**: cột mới UTC, backfill theo batch bằng `CONVERT_TZ`, dual write, đối soát, bỏ cột cũ.

## Câu hỏi nối tiếp

- **Lịch hẹn tương lai thì sao?** Lưu giờ địa phương + zone id, không chỉ instant.
- **Debug lệch 7 tiếng xem gì?** `SHOW time_zone` / `SHOW TimeZone` và `-Duser.timezone`; viết quy ước thời gian thành ADR, có test tích hợp ghi rồi đọc qua driver thật.
- **Bẫy:** "`timestamptz` lưu kèm timezone." Nó không nhớ offset gốc; cần thì lưu zone id ở cột riêng.
