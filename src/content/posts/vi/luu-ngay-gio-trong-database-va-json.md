---
title: "Lưu ngày giờ trong PostgreSQL, MySQL và JSON: timestamptz, DATETIME, Jackson và các bẫy"
description: "Timestamp khác datetime thế nào, PostgreSQL timestamptz vs timestamp, MySQL TIMESTAMP vs DATETIME (giới hạn 2038, đổi theo session), phần lẻ của giây bị làm tròn, lịch hẹn tương lai cần zone id, JDBC/Hibernate/Connector/J, và bẫy JSON: Jackson, ISO 8601, epoch, JavaScript Date."
date: 2026-11-18
area: database
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [timestamptz, mysql-datetime, jackson, iso-8601, fractional-seconds]
---

> Cụm bài **Ngày giờ trong backend**: [1. Epoch, timezone và java.time](/posts/datetime-timezone-cho-backend) · **2. Lưu trong DB và JSON**

:::summary
```mermaid
flowchart TD
  A{"Dữ liệu là gì?"} -->|"Thời điểm"| B["Lưu ở UTC"]
  A -->|"Lịch hẹn tương lai"| C["Giờ đồng hồ + zone id"]
  B --> D["PostgreSQL: timestamptz<br/>MySQL: DATETIME(6) UTC"]
  D --> H["JSON: RFC 3339 có Z"]
```

- Thời điểm (`created_at`, `paid_at`) lưu Instant; lịch hẹn tương lai lưu giờ đồng hồ + zone id.
- PostgreSQL: `timestamptz` **không lưu timezone**, nó lưu UTC; `timestamp` lặng lẽ bỏ offset.
- MySQL: `TIMESTAMP` đổi theo session, hết hạn 2038; hệ mới dùng `DATETIME(6)` ở UTC.
- Cả hai DB **làm tròn** phần lẻ của giây, nên test "lưu rồi đọc lại" fail ngẫu nhiên.
- JSON: chuỗi RFC 3339 có `Z`; bẫy số 1 là `new ObjectMapper()` tự tạo.

**Đọc tiếp nếu:** báo cáo chạy từ app và từ máy dev ra hai con số khác nhau cho cùng một ngày.
:::

::::sheet
### Thời điểm khác giờ đồng hồ
**Thời điểm** (`created_at`, `paid_at`) giống nhau cho cả thế giới; **giờ đồng hồ** ("họp 9:00 ở Paris", giờ mở cửa) gắn với một nơi. Lưu nhầm loại là gốc của hầu hết bug.

| Dữ liệu | PostgreSQL | Java |
| --- | --- | --- |
| `created_at`, `paid_at` | `timestamptz` | `Instant` |
| Ngày sinh, check-in | `date` | `LocalDate` |
| Lịch hẹn tương lai | `timestamp` + zone id | `LocalDateTime` + `ZoneId` |

### PostgreSQL: tên dễ hiểu nhầm
`timestamptz` **không lưu timezone**: nó đổi về UTC lúc ghi, hiển thị theo `TimeZone` của session lúc đọc. `timestamp` lặng lẽ **bỏ offset**.

```sql
INSERT INTO ev VALUES (1,
  '2023-09-25T16:20:52.123456789+07:00',
  '2023-09-25T16:20:52+07:00');
-- at_tz:    2023-09-25 09:20:52.123457+00
-- at_local: 2023-09-25 16:20:52  (mất +07)
```

### MySQL: TIMESTAMP hay DATETIME
`TIMESTAMP` lưu UTC, đổi theo session nhưng **hết hạn năm 2038**. Hệ mới thường chọn `DATETIME(6)` ở UTC và ép UTC ở driver.

- Cả hai mặc định 0 chữ số lẻ và **làm tròn**: `.6` thành giây sau.
- Hệ quả: test "lưu rồi đọc lại" fail ngẫu nhiên.
- Sửa: khai báo `DATETIME(6)`, `truncatedTo(MICROS)` trước khi ghi.
- Connector/J: `connectionTimeZone=UTC` + `forceConnectionTimeZoneToSession`.

### Lịch hẹn tương lai
Lưu đúng ý định "9:00 ở Paris" cùng **zone id**. Instant tính sẵn sẽ sai nếu luật timezone đổi trước ngày hẹn.

```mermaid
flowchart TD
  A["User chọn 9:00, Europe/Paris"] --> B["Lưu local_start + time_zone"]
  B --> C["Tính sẵn start_at timestamptz"]
  C --> D["Index, job nhắc lịch"]
  E["Cập nhật tzdata"] --> F["Job tính lại start_at"]
  F --> C
```

### JSON và Jackson
Gửi thời điểm dạng chuỗi **RFC 3339** có `Z`, ngày lịch dạng `"2023-10-01"`. Bẫy nằm ở `ObjectMapper` tự tạo.

| Cấu hình | Kết quả |
| --- | --- |
| `new ObjectMapper()` | Lỗi: `Instant` not supported |
| `+ JavaTimeModule` | `1695633652.342`, `[2023,10,1]` |
| `+` tắt `WRITE_DATES_AS_TIMESTAMPS` | `"2023-09-25T09:20:52.342Z"` |

### Ghi nhớ
- Mọi tầng nói UTC: JVM, Hibernate, driver, JSON.
- `*_at` ở PostgreSQL luôn là `timestamptz`.
- Lịch tương lai: giờ đồng hồ + zone id là nguồn sự thật.
- Lọc theo ngày bằng khoảng nửa mở có offset, không `::date`.
### Điểm phỏng vấn
- `timestamptz` có lưu timezone không? → Không, lưu UTC; zone id để cột riêng.
- MySQL `TIMESTAMP` khác `DATETIME`? → TIMESTAMP đổi theo session, chỉ tới 2038.
- `LocalDate` ra `[2023,10,1]` vì sao? → Mapper tự tạo, chưa tắt `WRITE_DATES_AS_TIMESTAMPS`.
### Lỗi thường gặp
- Dùng `java.sql.Timestamp`, giờ bị đổi theo timezone mặc định của JVM.
- Viết `+07:00` trong `AT TIME ZONE` PostgreSQL: thực ra là UTC−7.
- `new Date("2023-09-25")` ở JavaScript là nửa đêm UTC, ở Mỹ thành ngày 24.
::::

## 1. Vấn đề

Báo cáo "ngày 10/06" chạy từ app (JVM UTC) và từ DBeaver trên laptop (giờ Việt Nam) ra hai con số, vì `created_at::date` tính theo timezone của session.

## 2. Ý chính

DB, driver, ORM, JSON, frontend mỗi tầng hiểu thời gian một kiểu. Trước hết phân biệt hai loại dữ liệu:

- **Thời điểm**: điểm trên trục thời gian, giống nhau cả thế giới (`created_at`, `paid_at`). Như tia chớp, ai cũng thấy cùng lúc.
- **Giờ đồng hồ**: giờ trên lịch, gắn với một nơi ("họp 9:00 ở Paris", ngày sinh). Chỉ có nghĩa khi biết luật giờ của nơi đó.

| Dữ liệu | PostgreSQL | MySQL | Java |
| --- | --- | --- | --- |
| Thời điểm | `timestamptz` | `DATETIME(6)` ở UTC | `Instant` |
| Ngày lịch (ngày sinh) | `date` | `DATE` | `LocalDate` |
| Giờ trong ngày (giờ mở cửa) | `time` | `TIME` | `LocalTime` |
| Lịch hẹn tương lai | `timestamp` + zone id `text` | `DATETIME` + `VARCHAR` | `LocalDateTime` + `ZoneId` |

### 2.1 Cột nào làm gì?

| Kiểu | Dùng khi | Không dùng khi |
| --- | --- | --- |
| PostgreSQL **`timestamptz`** | mọi cột `*_at`; lưu UTC, hiển thị theo session | giờ đồng hồ thuần (giờ in trên vé tàu) |
| PostgreSQL **`timestamp`** | giờ đồng hồ có cột zone id đi kèm | thời điểm: offset bị bỏ, dữ liệu trộn lẫn |
| MySQL **`DATETIME(6)`** UTC | thời điểm, hệ mới; driver ép UTC | thiếu `(6)`: mất micro giây |
| MySQL **`TIMESTAMP`** | giá trị gần hiện tại, có kế hoạch trước 2038 | hợp đồng dài hạn; nhiều service khác `time_zone` |

### 2.2 Ba bẫy hay gặp

- **Lọc theo ngày**: `WHERE created_at::date = '2024-06-10'` phụ thuộc session và bỏ qua index. Viết khoảng nửa mở có offset: `created_at >= '2024-06-10T00:00+07:00' AND created_at < '2024-06-11T00:00+07:00'`.
- **Làm tròn**: PostgreSQL giữ micro giây, MySQL mặc định 0 chữ số lẻ và **làm tròn** (`.6` thành giây sau). `Instant.now()` có thể có nano giây.
- **Lịch hẹn tương lai**: hẹn 9:00 ở Paris năm 2027 lưu ngay thành Instant thì sai nếu Pháp bỏ giờ mùa hè trước đó. Lưu giờ đồng hồ + zone id; cột Instant chỉ tính sẵn để index.

## 3. Trong Java

```java
// Mọi tầng nói UTC: JVM, hibernate.jdbc.time_zone=UTC, Connector/J connectionTimeZone=UTC
Instant createdAt = Instant.now(clock).truncatedTo(ChronoUnit.MICROS);  // khớp timestamptz, DATETIME(6)

ps.setObject(1, createdAt.atOffset(ZoneOffset.UTC));                    // JDBC 4.2 không bắt buộc Instant
Instant read = rs.getObject("created_at", OffsetDateTime.class).toInstant();

record Appointment(LocalDateTime localStart, ZoneId zone) {
    Instant startInstant() { return localStart.atZone(zone).toInstant(); }
}
// new Appointment(LocalDateTime.of(2027, 7, 1, 9, 0), ZoneId.of("Europe/Paris")).startInstant()
// 2027-07-01T07:00:00Z (theo tzdata hiện tại)

new ObjectMapper();   // tự tạo: Instant ném InvalidDefinitionException; + JavaTimeModule vẫn ra số
```

`ObjectMapper` của Spring Boot đã cấu hình sẵn: `"createdAt":"2023-09-25T09:20:52.342Z"`. Hành vi tự tạo ở trên là của Jackson 2; Jackson 3 (mặc định từ Boot 4) hỗ trợ sẵn `java.time` và mặc định ghi chuỗi ISO.

JSON gửi thời điểm dạng RFC 3339 có `Z`, ngày lịch dạng `"2023-10-01"`. JavaScript `new Date("2023-09-25")` hiểu là nửa đêm UTC, ở Mỹ thành ngày 24.

::::deep[PostgreSQL và MySQL: session timezone, AT TIME ZONE, 2038]
- `TimeZone` của session quyết định `timestamptz` thành ngày giờ địa phương nào; với PgJDBC đó là timezone mặc định của JVM.
- `AT TIME ZONE '+07:00'` ở PostgreSQL là **UTC−7** (quy ước POSIX); ở MySQL `'+07:00'` là UTC+7. Dùng tên zone IANA. Nhóm theo ngày: `date_trunc('day', created_at, 'Asia/Ho_Chi_Minh')`.
- Đổi cột `timestamp` cũ sang `timestamptz`: `USING created_at AT TIME ZONE 'Asia/Ho_Chi_Minh'` để nói rõ dữ liệu cũ là giờ nào; bảng lớn làm expand/contract vì lệnh viết lại cả bảng dưới khoá.
- MySQL `TIMESTAMP` chỉ tới `2038-01-19 03:14:07` UTC; ghi quá là `ERROR 1292`. `CONVERT_TZ` với tên zone trả `NULL` im lặng nếu chưa nạp bảng timezone.
- Jackson mặc định đổi offset của `OffsetDateTime` về UTC khi đọc (`ADJUST_DATES_TO_CONTEXT_TIME_ZONE`); offset có nghĩa nghiệp vụ thì tắt nó hoặc lưu zone id riêng.
::::

## 4. Làm việc với AI

**Giao cho AI:** migration đổi kiểu cột, test ghi rồi đọc, cấu hình Jackson và driver.

**Tự kiểm:**

- [ ] Cột thời điểm là `timestamptz` hoặc `DATETIME(6)`, không `timestamp` hay `DATETIME` trơn.
- [ ] Không có `java.sql.Timestamp`, `new ObjectMapper()` tự tạo mà thiếu `JavaTimeModule`.
- [ ] Lọc theo ngày bằng khoảng nửa mở có offset, không `::date`, `DATE(col)`.
- [ ] Lịch tương lai có cột zone id; zone là tên IANA, không phải offset.

## 5. Bài tập

### Bài 1: Test "lưu rồi đọc lại" đỏ ngẫu nhiên

Integration test lưu `Instant createdAt = Instant.now()` vào MySQL, đọc lại, `assertEquals`. Xanh trên máy dev, đỏ 1/5 lần trên CI. AI đề xuất "thêm retry cho test". Chẩn đoán và sửa.

::::deep[Lời giải Bài 1]
- Cột là `DATETIME` hoặc `DATETIME(3)`, còn `Instant.now()` có micro giây; MySQL **làm tròn** nên giá trị đọc lại khác, có khi sang giây sau. "Thỉnh thoảng" vì phụ thuộc phần lẻ ngẫu nhiên. Retry chỉ che lỗi.
- Sửa: cột `DATETIME(6)`, cắt `truncatedTo(ChronoUnit.MICROS)` trước khi lưu, test dùng `Clock.fixed`.
- Lỗi này còn làm optimistic lock theo `updated_at` và cursor phân trang theo thời gian sai, không chỉ test.
::::

### Bài 2: Chọn kiểu cột

Chọn kiểu PostgreSQL cho: (a) thời điểm tạo đơn, (b) ngày sinh, (c) lịch khám năm sau ở Singapore, (d) ngày hết hạn hợp đồng 30 năm (và nếu là MySQL thì sao?).

::::deep[Lời giải Bài 2]
- **(a)** `timestamptz`: thời điểm.
- **(b)** `date`: ngày lịch, không phải thời điểm.
- **(c)** `timestamp` + `time_zone text` (`Asia/Singapore`), thêm `start_at timestamptz` tính sẵn nếu cần index.
- **(d)** `date`. Trên MySQL dùng `DATE` hoặc `DATETIME(6)`, **không** `TIMESTAMP` vì vượt 2038.
::::

## Tóm tắt

- Thời điểm lưu UTC (`timestamptz`, `DATETIME(6)`); giờ đồng hồ tương lai lưu kèm zone id.
- `timestamptz` không lưu timezone; `timestamp` bỏ offset.
- MySQL `TIMESTAMP` hết hạn 2038 và đổi theo session.
- DB làm tròn phần lẻ giây: cắt trước khi ghi.
- JSON: RFC 3339 có `Z`; dùng `ObjectMapper` của Spring.

Đọc lại: [Phần 1: Epoch, timezone và java.time](/posts/datetime-timezone-cho-backend).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| point in time | /pɔɪnt ɪn taɪm/ | thời điểm | "A payment is a point in time, so we store it as timestamptz." |
| wall-clock time | /wɔːl klɑːk taɪm/ | giờ đồng hồ địa phương | "A future appointment is a wall-clock time plus a zone id." |
| session time zone | /ˈseʃ.ən taɪm zoʊn/ | timezone của phiên kết nối | "The session time zone changes how timestamptz is rendered." |
| fractional seconds | /ˈfræk.ʃən.əl ˈsek.əndz/ | phần lẻ của giây | "MySQL rounds fractional seconds unless you configure it to truncate." |
| round-trip | /ˈraʊnd.trɪp/ | ghi rồi đọc lại | "Every date type gets a round-trip test against the real database." |
| sargable | /ˈsɑːr.ɡə.bəl/ | dùng được index | "Casting the column to date makes the predicate non-sargable." |
| backfill | /ˈbæk.fɪl/ | điền dữ liệu cho cột mới | "We backfill the UTC column in batches of ten thousand rows." |
| expand and contract | /ɪkˈspænd ənd kənˈtrækt/ | thêm mới, chuyển dần, rồi bỏ cũ | "The migration follows expand and contract to avoid locking the table." |
| source of truth | /sɔːrs əv truːθ/ | nguồn sự thật | "The local time and zone are the source of truth; the instant is derived." |
