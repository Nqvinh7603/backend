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

Lưu một instant UTC: PostgreSQL dùng `timestamptz`, MySQL dùng `DATETIME(6)` và quy ước là UTC, Java dùng `Instant`. `timestamptz` không giữ múi giờ. Nó đổi về UTC khi ghi và theo múi giờ của session khi đọc.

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

## 1. `timestamptz`, `TIMESTAMP` và `DATETIME` lưu gì

Đơn đặt lúc 00:30 ngày 01/12 giờ Việt Nam, đổi ra UTC là 17:30 ngày 30/11. Cột `timestamptz` giữ đúng thời điểm đó; ai đọc với session `+07` thì thấy lại 00:30. Còn `timestamp` không múi giờ chỉ giữ mấy con số trên đồng hồ, về sau không biết là giờ của nơi nào.

MySQL có `TIMESTAMP` tự đổi UTC, nhưng chỉ chứa tới 19/01/2038. Vì vậy nên chọn `DATETIME(6)` và cả đội thống nhất ghi UTC. Bỏ số `(6)` thì phần lẻ bị làm tròn về giây.

## 2. Lọc đơn theo ngày giờ Việt Nam

`WHERE date(created_at) = '2026-12-01'` tính ngày theo múi giờ của kết nối. Session để UTC thì đơn 00:30 ở trên rơi sang ngày 30/11. Bọc hàm quanh cột còn làm index thường không dùng được. Viết rõ hai đầu kèm offset:

```sql
WHERE created_at >= '2026-12-01T00:00+07:00'
  AND created_at <  '2026-12-02T00:00+07:00'
```

## 3. Sửa cột đã lẫn UTC với giờ Việt Nam

1. Chặn dữ liệu sai mới: đặt `-Duser.timezone=UTC` cho JVM và `connectionTimeZone=UTC` cho driver MySQL.
2. Phân loại dòng cũ theo service hoặc phiên bản đã ghi ra nó.
3. Thêm cột UTC mới, chép và đổi theo lô, đối soát rồi mới bỏ cột cũ.

## Câu hỏi nối tiếp

- **Lịch hẹn tương lai thì sao?** Lưu giờ địa phương kèm zone id, vì luật múi giờ có thể đổi trước ngày hẹn.
- **Lệch đúng 7 tiếng thì xem gì trước?** `SHOW TimeZone` của session PostgreSQL và `-Duser.timezone` của JVM.
- **Bẫy:** Tin rằng `timestamptz` nhớ khách ở múi giờ nào. Offset gốc mất ngay lúc ghi; cần thì lưu zone id ở cột riêng.
