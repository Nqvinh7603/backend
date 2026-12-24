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
  wrong:
    - "`date(created_at)` tính theo timezone của session nên kết quả đổi theo cấu hình, và bọc hàm quanh cột làm mất index."
    - "Ngày UTC lệch 7 giờ so với ngày Việt Nam: nó lấy từ 07:00 ngày 01/12 tới 07:00 ngày 02/12 giờ Việt Nam."
    - "Ép cột sang text là bọc hàm quanh cột nên index thường không dùng được, và chuỗi in ra còn tuỳ timezone của session."
---

## Trả lời ngắn

**Thời điểm hệ thống** lưu thành **một instant UTC**: PostgreSQL `timestamptz`, MySQL `DATETIME(6)` quy ước UTC, Java `Instant`. `timestamptz` **không lưu múi giờ**: đổi về UTC khi ghi, theo múi giờ của session khi đọc.

```mermaid
flowchart TD
  J["Java Instant"] -->|"ghi: đổi về UTC"| D["timestamptz<br/>lưu instant UTC"]
  D -->|"đọc: theo TimeZone session"| O["10:00+07:00"]
  D -->|"lọc ngày"| F["Khoảng nửa mở<br/>có offset"]
```

**3 ý phải nói:**

1. Lưu instant UTC.
2. MySQL `TIMESTAMP` hết hạn 2038.
3. Lọc ngày bằng khoảng nửa mở.

## 1. Vì sao lưu UTC?

Giống mọi chi nhánh cùng chỉnh đồng hồ theo giờ trụ sở: so sánh, sắp xếp không bao giờ lệch; ai muốn xem giờ địa phương thì tự đổi khi hiển thị.

- **PostgreSQL**: `timestamptz` cho thời điểm; `timestamp` (không múi giờ) chỉ là "giờ đồng hồ", không hợp cho thời điểm.
- **MySQL**: `TIMESTAMP` chỉ tới 2038-01-19; dùng `DATETIME(6)` quy ước UTC. Khai báo `(6)` để giữ micro giây, mặc định là làm tròn về giây.

## 2. Lọc theo ngày thế nào cho đúng?

`WHERE date(created_at) = '2026-12-01'` vừa **phụ thuộc múi giờ của session kết nối**, vừa **bọc cột nên mất index**. Viết khoảng nửa mở với offset rõ ràng:

```sql
WHERE created_at >= '2026-12-01T00:00+07:00'
  AND created_at <  '2026-12-02T00:00+07:00'
```

Lấy ngày theo UTC thì lệch 7 giờ so với ngày Việt Nam.

## 3. Dữ liệu đã lẫn UTC và giờ địa phương thì sửa sao?

1. Chặn thiệt hại: ép JVM và driver về UTC (`-Duser.timezone=UTC`, `connectionTimeZone=UTC`).
2. Phân loại dữ liệu cũ theo service hoặc phiên bản đã ghi.
3. Thêm cột mới UTC, chép và chuyển đổi theo lô, đối soát, rồi bỏ cột cũ.

## Câu hỏi nối tiếp

- **Lịch hẹn tương lai thì sao?** Lưu giờ địa phương + zone id, không chỉ instant.
- **Debug lệch 7 tiếng xem gì?** Múi giờ session DB (`SHOW TimeZone`) và `-Duser.timezone` của JVM.
- **Bẫy:** "`timestamptz` lưu kèm múi giờ." Nó không nhớ offset gốc; cần thì lưu zone id ở cột riêng.
