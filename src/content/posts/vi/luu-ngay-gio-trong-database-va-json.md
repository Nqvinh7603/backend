---
title: "Lưu ngày giờ trong PostgreSQL, MySQL và JSON: timestamptz, DATETIME, Jackson và các bẫy"
description: "Timestamp khác datetime thế nào, PostgreSQL timestamptz vs timestamp, MySQL TIMESTAMP vs DATETIME (giới hạn 2038, chuyển đổi theo session), phần lẻ của giây bị làm tròn, lịch hẹn tương lai cần zone id, JDBC/Hibernate/Connector/J, và các bẫy JSON: Jackson, ISO 8601, epoch, JavaScript Date."
date: 2026-11-18
area: database
level: mid
kind: concept
series: backend-advanced
tags: [timestamptz, mysql-datetime, jackson, iso-8601, fractional-seconds]
---

> Cụm bài **Ngày giờ trong backend**: [1. Epoch, timezone và java.time](/posts/datetime-timezone-cho-backend) · **2. Lưu trong DB và JSON**

Code Java đúng vẫn có thể ghi ra dữ liệu sai: cột kiểu `timestamp` của PostgreSQL lặng lẽ bỏ offset, MySQL `DATETIME(3)` làm tròn mili giây khiến test so sánh bằng nhau thất bại, Jackson đổi `+07:00` thành `Z` khi đọc JSON, còn JavaScript hiểu một chuỗi không có offset là giờ địa phương của trình duyệt. Mỗi tầng (DB, driver, ORM, JSON, frontend) có một cách hiểu thời gian riêng.

Bài này là phần 2 của cụm: cách lưu ngày giờ trong PostgreSQL và MySQL, cấu hình JDBC/Hibernate, và các bẫy khi trao đổi qua JSON. Phần 1, [Epoch, timezone và java.time](/posts/datetime-timezone-cho-backend), giải thích epoch, offset vs zone id, DST và cách chọn kiểu trong `java.time`; bài này giả định bạn biết `Instant` là một thời điểm toàn cầu còn `LocalDateTime` là giờ đồng hồ không thuộc vùng nào. Mọi output SQL và Java in trong bài là output thật (PostgreSQL 17, MySQL 8.4, JDK 21, Jackson 2.18).

## 1. Timestamp và datetime là hai loại dữ liệu khác nhau

Slide gốc chia thời gian thành hai loại, và đây là phân biệt quan trọng nhất của cả bài:

- **Timestamp (thời điểm)**: một điểm cố định trên trục thời gian, xảy ra một lần cho cả thế giới. `created_at`, `paid_at`, thời điểm gửi email. Đổi timezone hiển thị thì giờ hiện ra đổi, nhưng thời điểm không đổi.
- **Datetime (giờ đồng hồ)**: một giá trị trên lịch và đồng hồ mà con người đặt ra. "Cuộc họp 9:00 ngày 01/07/2027 ở Paris", "cửa hàng mở 8:00", "ngày sinh 15/03/1990". Ý nghĩa của nó gắn với một nơi (hoặc không nơi nào).

Lưu sai loại là gốc của hầu hết bug: lưu thời điểm thanh toán thành giờ đồng hồ không có offset (không biết là giờ của ai), hoặc lưu lịch hẹn tương lai thành thời điểm (sai khi luật timezone đổi, xem mục 4).

| Dữ liệu | Loại | PostgreSQL | MySQL | Java |
| --- | --- | --- | --- | --- |
| `created_at`, `paid_at`, event time | Thời điểm | `timestamptz` | `DATETIME(6)` ở UTC (hoặc `TIMESTAMP(6)` nếu chắc chắn trước 2038) | `Instant` |
| Ngày sinh, ngày check-in | Ngày lịch | `date` | `DATE` | `LocalDate` |
| Giờ mở cửa | Giờ trong ngày | `time` | `TIME` | `LocalTime` |
| Lịch hẹn tương lai | Giờ đồng hồ + nơi | `timestamp` + `text` zone id | `DATETIME` + `VARCHAR` zone id | `LocalDateTime` + `ZoneId` |
| Timezone của user, tài sản | Luật | `text` (`Asia/Ho_Chi_Minh`) | `VARCHAR(64)` | `ZoneId` |

## 2. PostgreSQL: `timestamptz` và `timestamp`

Tên gây hiểu nhầm: **`timestamptz` (timestamp with time zone) không lưu timezone.** Nó lưu một thời điểm UTC độ chính xác micro giây (8 byte). Khi ghi, giá trị có offset được đổi về UTC; giá trị không có offset được hiểu theo `TimeZone` của session. Khi đọc, nó được hiển thị theo `TimeZone` của session. Còn `timestamp` (without time zone) lưu nguyên giờ đồng hồ, không đổi gì.

Chạy thật trên PostgreSQL 17, cùng một chuỗi ghi vào hai cột:

```sql
SET TimeZone = 'UTC';
CREATE TABLE ev (id int, at_tz timestamptz, at_local timestamp);
INSERT INTO ev VALUES (1, '2023-09-25T16:20:52.123456789+07:00', '2023-09-25T16:20:52+07:00');
SELECT * FROM ev;
--  at_tz                          | at_local
--  2023-09-25 09:20:52.123457+00  | 2023-09-25 16:20:52

SET TimeZone = 'Asia/Ho_Chi_Minh';
SELECT * FROM ev;
--  2023-09-25 16:20:52.123457+07  | 2023-09-25 16:20:52
```

Ba điều cần thấy:

1. `at_tz` là cùng một thời điểm, chỉ hiển thị khác theo session.
2. `at_local` **lặng lẽ bỏ `+07:00`**: không lỗi, không cảnh báo. Đọc lên không ai biết 16:20 là giờ ở đâu.
3. Phần lẻ `.123456789` (nano giây) bị **làm tròn** thành `.123457`: PostgreSQL chỉ giữ micro giây.

:::pitfall[Cột `timestamp` của PostgreSQL lặng lẽ bỏ offset]{level=mid}
Ghi `'2023-09-25T16:20:52+07:00'` vào cột `timestamp` (without time zone) lưu `2023-09-25 16:20:52`, offset bị bỏ mà không có lỗi hay cảnh báo nào. Nếu ứng dụng có lúc ghi giờ UTC, có lúc ghi giờ Việt Nam vào cùng cột, dữ liệu trộn lẫn không thể phân biệt được nữa. Khi so sánh `timestamp` với `timestamptz`, PostgreSQL ép kiểu theo `TimeZone` của session, nên kết quả truy vấn thay đổi theo cấu hình kết nối. Quy tắc: thời điểm luôn dùng `timestamptz`; `timestamp` chỉ dùng cho giờ đồng hồ có cột zone id đi kèm.
:::

:::tradeoff[PostgreSQL `timestamptz` hay `timestamp`]{level=mid}
- **`timestamptz`**: lưu thời điểm UTC, cùng 8 byte như `timestamp`, so sánh và sắp xếp đúng bất kể client ở đâu. Hiển thị phụ thuộc `TimeZone` của session, nên các phép như `::date`, `date_trunc` cũng phụ thuộc session.
- **`timestamp`**: lưu nguyên giờ đồng hồ, không chuyển đổi gì. Hợp với giờ đồng hồ thuần (lịch hẹn tương lai kèm cột zone id, giờ trên vé tàu in theo giờ địa phương). Dùng cho thời điểm thì phải ngầm hiểu "giờ này là UTC", và giả định ngầm đó sẽ có ngày bị vi phạm.
Mặc định cho mọi cột kiểu `*_at`: `timestamptz`. Wiki "Don't Do This" của PostgreSQL cũng khuyên như vậy. Dung lượng như nhau, nên không có lý do "tiết kiệm" nào để chọn `timestamp` cho thời điểm.
:::

### 2.1 Session `TimeZone` ảnh hưởng gì

`TimeZone` của session quyết định cách đổi `timestamptz` sang ngày và giờ địa phương. Cùng một thời điểm, khác session, khác ngày:

```sql
SET TimeZone = 'UTC';              SELECT '2024-06-09T20:00:00Z'::timestamptz::date;  -- 2024-06-09
SET TimeZone = 'Asia/Ho_Chi_Minh'; SELECT '2024-06-09T20:00:00Z'::timestamptz::date;  -- 2024-06-10
```

Và `interval '1 day'` trên `timestamptz` cũng theo lịch của session (ngày đổi giờ ở Paris):

```sql
SET TimeZone = 'Europe/Paris';
SELECT '2024-03-30 09:00'::timestamptz + interval '1 day'    AS plus_day,  -- 2024-03-31 09:00:00+02
       '2024-03-30 09:00'::timestamptz + interval '24 hours' AS plus_24h;  -- 2024-03-31 10:00:00+02
-- Với TimeZone = 'UTC' hai cột cho cùng kết quả
```

Session `TimeZone` đến từ đâu? PgJDBC gửi **timezone mặc định của JVM** làm `TimeZone` của session lúc kết nối. Nghĩa là cùng một câu `SELECT now()::date`, chạy từ app (JVM UTC) và từ DBeaver trên laptop (JVM Asia/Ho_Chi_Minh) cho ra hai ngày khác nhau trong khoảng 0–7 giờ sáng.

:::pitfall[Lọc theo ngày bằng `created_at::date` vừa phụ thuộc session vừa bỏ qua index]{level=mid}
`WHERE created_at::date = '2024-06-10'` có hai vấn đề. Thứ nhất, "ngày 10/06" được tính theo `TimeZone` của session, nên báo cáo chạy từ app (UTC) và từ máy dev (giờ Việt Nam) cho số khác nhau. Thứ hai, biểu thức bọc cột khiến B-tree index trên `created_at` không dùng được (không sargable). Viết thành khoảng nửa mở với offset tường minh: `WHERE created_at >= '2024-06-10T00:00+07:00' AND created_at < '2024-06-11T00:00+07:00'`. Ngày "của ai" phải được quyết định trong code (timezone của cửa hàng, người dùng), không phải bởi cấu hình kết nối. Với PostgreSQL 12+, nếu buộc phải nhóm theo ngày, dùng `date_trunc('day', created_at, 'Asia/Ho_Chi_Minh')` để zone là tường minh.
:::

`AT TIME ZONE` đổi qua lại giữa hai kiểu, và chiều của nó hay bị nhầm:

| Biểu thức | Kết quả | Ý nghĩa |
| --- | --- | --- |
| `timestamptz AT TIME ZONE 'Europe/Paris'` | `timestamp` | "Thời điểm này, đồng hồ ở Paris chỉ mấy giờ?" |
| `timestamp AT TIME ZONE 'Europe/Paris'` | `timestamptz` | "Giờ đồng hồ này, nếu ở Paris, là thời điểm nào?" |

Và nhắc lại từ phần 1: `AT TIME ZONE '+07:00'` hay `SET TIME ZONE '+07:00'` trong PostgreSQL là **UTC−7** (quy ước POSIX). Dùng tên zone IANA.

### 2.2 Chuyển cột `timestamp` cũ sang `timestamptz`

Hệ thống cũ lưu `created_at timestamp` với giờ Việt Nam. Chuyển đổi phải nói rõ dữ liệu cũ là giờ của vùng nào:

```sql
ALTER TABLE legacy
  ALTER COLUMN created_at TYPE timestamptz
  USING created_at AT TIME ZONE 'Asia/Ho_Chi_Minh';
-- 2024-06-10 08:00:00 (giờ VN)  ->  2024-06-10 01:00:00+00
```

Lệnh này viết lại cả bảng dưới khoá `ACCESS EXCLUSIVE`. Với bảng lớn, làm kiểu expand/contract: thêm cột mới, backfill theo batch, chuyển app sang đọc cột mới, rồi bỏ cột cũ. (PostgreSQL 12+ có thể đổi `timestamp` sang `timestamptz` không viết lại bảng, nhưng chỉ khi session là UTC và không có `USING`, tức là chỉ đúng nếu dữ liệu cũ vốn đã là UTC.)

## 3. MySQL: `TIMESTAMP` và `DATETIME`

MySQL có hai kiểu với hành vi gần như ngược lại:

| | `TIMESTAMP` | `DATETIME` |
| --- | --- | --- |
| Lưu gì | Thời điểm UTC; ghi thì đổi từ `time_zone` của session sang UTC, đọc thì đổi ngược lại | Nguyên giờ đồng hồ, không đổi gì |
| Phạm vi | `1970-01-01 00:00:01` đến `2038-01-19 03:14:07` UTC | `1000-01-01` đến `9999-12-31` |
| Phần lẻ của giây | `TIMESTAMP(0..6)`, mặc định 0 | `DATETIME(0..6)`, mặc định 0 |
| Hợp với | Thời điểm, nếu chắc chắn trước 2038 | Thời điểm lưu ở UTC theo quy ước, ngày giờ tương lai xa, giờ đồng hồ |

Chạy thật trên MySQL 8.4:

```sql
SET time_zone = '+00:00';
CREATE TABLE ev (id int, ts TIMESTAMP(6) NULL, dt DATETIME(6), dt0 DATETIME, dt3 DATETIME(3));
INSERT INTO ev VALUES (1, '2023-09-25 09:20:52.123456', '2023-09-25 09:20:52.123456',
                          '2023-09-25 09:20:52.6', '2023-09-25 09:20:52.1239');
SELECT * FROM ev;
-- ts: 2023-09-25 09:20:52.123456  dt: 2023-09-25 09:20:52.123456
-- dt0: 2023-09-25 09:20:53        dt3: 2023-09-25 09:20:52.124

SET time_zone = '+07:00';
SELECT ts, dt FROM ev;
-- ts: 2023-09-25 16:20:52.123456   (đổi theo session)
-- dt: 2023-09-25 09:20:52.123456   (giữ nguyên)

INSERT INTO ev (id, ts) VALUES (3, '2038-01-19 03:14:08');  -- với session +00:00
-- ERROR 1292 (22007): Incorrect datetime value: '2038-01-19 03:14:08' for column 'ts'
```

Chú ý: ở MySQL, offset trong `time_zone` và `CONVERT_TZ` theo quy ước ISO (`'+07:00'` là UTC+7), ngược với PostgreSQL. `CONVERT_TZ` với tên zone (`'Asia/Ho_Chi_Minh'`) chỉ chạy khi bảng timezone của MySQL đã được nạp (`mysql_tzinfo_to_sql`); image Docker chính thức đã nạp sẵn, nhưng nhiều bản cài khác thì không và hàm trả về `NULL` mà không báo lỗi.

:::tradeoff[MySQL `TIMESTAMP` hay `DATETIME` cho thời điểm]{level=mid}
- **`TIMESTAMP`**: tự đổi theo `time_zone` của session, nên client ở múi khác vẫn đọc ra đúng giờ địa phương của mình; 4 byte (+ phần lẻ). Nhưng hết phạm vi ở `2038-01-19 03:14:07` UTC, và giá trị đọc ra phụ thuộc cấu hình session, nên hai service cấu hình khác nhau thấy hai giờ khác nhau cho cùng một dòng.
- **`DATETIME`**: không bị giới hạn 2038, không có chuyển đổi ngầm; đổi lại DB không biết giá trị là giờ của vùng nào, nên mọi client phải tuân theo một quy ước (thường là "luôn UTC") và quy ước đó phải được thực thi ở driver/ORM.
Với hệ thống mới, thường chọn `DATETIME(6)` lưu UTC + cấu hình driver ép UTC, vì dữ liệu dài hạn (hợp đồng, khoản vay, bảo hành) sẽ vượt 2038 sớm hơn bạn nghĩ. Dùng `TIMESTAMP` chỉ khi chắc chắn giá trị luôn gần hiện tại (ví dụ `updated_at`) và có kế hoạch migrate trước 2038.
:::

:::pitfall[MySQL làm tròn phần lẻ của giây, nên giá trị đọc lại khác giá trị đã ghi]{level=mid}
`DATETIME` và `TIMESTAMP` mặc định có 0 chữ số thập phân, và MySQL **làm tròn** chứ không cắt: `09:20:52.6` thành `09:20:53` (có thể sang giây, phút, thậm chí ngày khác), `.1239` vào `DATETIME(3)` thành `.124`. Trong khi đó `Instant.now()` trên JDK 15+ thường có độ chính xác micro giây. Hệ quả: test kiểu "lưu rồi đọc lại, `assertEquals`" thất bại ngẫu nhiên, optimistic lock hay so sánh `updated_at` không khớp, cursor phân trang theo thời gian bỏ sót hoặc lặp dòng. Cách tránh: khai báo rõ độ chính xác (`DATETIME(6)`, PostgreSQL mặc định micro giây), cắt giá trị trong Java trước khi ghi (`instant.truncatedTo(ChronoUnit.MICROS)` hoặc `MILLIS`), hoặc bật `sql_mode` `TIME_TRUNCATE_FRACTIONAL` nếu muốn MySQL cắt thay vì làm tròn.
:::

## 4. Lịch hẹn tương lai: lưu giờ đồng hồ + zone id

Một cuộc hẹn "9:00 sáng ngày 01/07/2027 ở Paris". Nếu tính ngay thành Instant (`2027-07-01T07:00:00Z` theo luật hiện tại) rồi lưu, và trước năm 2027 Pháp bỏ giờ mùa hè (EU đã từng bỏ phiếu về việc này năm 2019), thì Instant đã lưu sẽ hiển thị thành 8:00 sáng. Người dùng không hẹn lúc 8:00.

Lưu đúng ý định của người dùng, quy đổi khi cần:

```java
record Appointment(LocalDateTime localStart, ZoneId zone) {
    Instant startInstant() { return localStart.atZone(zone).toInstant(); }
}
new Appointment(LocalDateTime.of(2027, 7, 1, 9, 0), ZoneId.of("Europe/Paris")).startInstant();
// 2027-07-01T07:00:00Z  (theo tzdata hiện tại; tự đúng lại khi JDK có tzdata mới)
```

```sql
-- PostgreSQL
CREATE TABLE appointment (
  id          bigserial PRIMARY KEY,
  local_start timestamp   NOT NULL,   -- giờ đồng hồ người dùng chọn
  time_zone   text        NOT NULL,   -- 'Europe/Paris'
  created_at  timestamptz NOT NULL DEFAULT now()
);
```

Khi cần truy vấn theo thời điểm (job gửi nhắc nhở 1 giờ trước), có thể thêm cột `start_at timestamptz` tính sẵn để có index, và **tính lại** cột đó cho các lịch tương lai mỗi khi cập nhật tzdata.

:::tradeoff[Lịch hẹn tương lai: lưu Instant hay giờ đồng hồ + zone id]{level=senior}
- **Lưu Instant** (`timestamptz`): đơn giản, truy vấn và index theo thời điểm dễ, đúng cho mọi thứ đã xảy ra hoặc sắp xảy ra trong vài ngày. Nhưng nếu luật timezone của vùng đó đổi trước ngày hẹn, giờ hiển thị sẽ lệch khỏi giờ người dùng đã chọn.
- **Lưu giờ đồng hồ + zone id**: giữ đúng ý định của người dùng ("9:00 ở Paris") bất kể luật đổi; giá là phải quy đổi khi truy vấn theo thời điểm, xử lý giờ rơi vào gap/overlap DST, và validate zone id.
Kết hợp thường dùng: lưu giờ đồng hồ + zone id làm nguồn sự thật, thêm cột Instant tính sẵn để index và lên lịch, và có job tính lại cột đó cho các lịch tương lai sau mỗi lần cập nhật tzdata. Thời điểm đã xảy ra (`created_at`, `paid_at`) luôn lưu Instant.
:::

## 5. JDBC, Hibernate và driver

**JDBC 4.2** bắt buộc driver hỗ trợ `LocalDate`, `LocalTime`, `LocalDateTime`, `OffsetTime`, `OffsetDateTime` qua `setObject`/`getObject`. `Instant` **không** nằm trong danh sách bắt buộc. Với JDBC thuần trên PostgreSQL, ghi `timestamptz` bằng `OffsetDateTime` ở UTC:

```java
ps.setObject(1, instant.atOffset(ZoneOffset.UTC));               // ghi timestamptz
Instant read = rs.getObject("paid_at", OffsetDateTime.class).toInstant();
```

Đừng dùng `java.sql.Timestamp`: nó chuyển đổi qua timezone mặc định của JVM và là nguồn lệch giờ kinh điển.

**Hibernate 6 / Spring Boot 3**: `Instant` là kiểu an toàn nhất cho thời điểm vì nó không mang giờ địa phương nào. Những cấu hình nên có:

```yaml
spring:
  jpa:
    properties:
      hibernate.jdbc.time_zone: UTC     # chuẩn hoá khi bind/đọc kiểu thời gian
  jackson:
    time-zone: UTC                       # ảnh hưởng java.util.Date và việc chuẩn hoá offset khi đọc
```

Với kiểu có offset (`OffsetDateTime`, `ZonedDateTime`), Hibernate 6 có `@TimeZoneStorage` và thiết lập `hibernate.timezone.default_storage` để quyết định chuẩn hoá về UTC hay lưu offset ở cột riêng; mặc định của các phiên bản đã thay đổi qua thời gian, nên hãy xem DDL Hibernate sinh ra và viết một test ghi rồi đọc lại thay vì đoán.

**MySQL Connector/J 8.0.23+**: các thuộc tính `connectionTimeZone` (tên cũ `serverTimezone`), `forceConnectionTimeZoneToSession`, `preserveInstants`. Cấu hình an toàn khi app và DB đều quy ước UTC:

```text
jdbc:mysql://db:3306/app?connectionTimeZone=UTC&forceConnectionTimeZoneToSession=true
```

Kết hợp với JVM chạy UTC (phần 1), mọi tầng nói cùng một ngôn ngữ.

## 6. JSON: ISO 8601, Jackson và JavaScript

### 6.1 Chuỗi ISO 8601 hay số epoch

:::tradeoff[Chuỗi ISO 8601 hay số epoch trong API JSON]{level=mid}
- **Chuỗi RFC 3339** (`"2023-09-25T09:20:52.342Z"`): đọc được bằng mắt khi debug và trong log, mang offset nên không mơ hồ về đơn vị hay vùng, sắp xếp được theo thứ tự chữ nếu cùng offset và cùng độ dài. Tốn vài byte hơn, và client phải parse.
- **Số epoch** (`1695633652342`): gọn, so sánh nhanh, không cần parse; nhưng không tự mô tả đơn vị (giây hay mili giây?), không đọc được bằng mắt, và JavaScript chỉ biểu diễn chính xác số nguyên đến 2^53 (đủ cho mili giây và micro giây hiện nay, không đủ cho nano giây: khoảng 1,7 × 10^18).
Mặc định cho API công khai: chuỗi RFC 3339 ở UTC (`Z`) cho thời điểm, `"2023-10-01"` cho ngày. Nếu buộc dùng số (hiệu năng, thiết bị IoT), ghi đơn vị vào tên field (`createdAtMs`) và tài liệu hoá trong OpenAPI.
:::

### 6.2 Jackson: chạy thật với 2.18

```java
public record Booking(Instant createdAt, LocalDate checkin, OffsetDateTime paidAt) {}

Booking b = new Booking(Instant.parse("2023-09-25T09:20:52.342Z"), LocalDate.of(2023, 10, 1),
                        OffsetDateTime.parse("2023-09-25T16:20:52+07:00"));
```

| Cấu hình ObjectMapper | Kết quả |
| --- | --- |
| `new ObjectMapper()` (không module) | `InvalidDefinitionException: Java 8 date/time type java.time.Instant not supported by default: add Module "jackson-datatype-jsr310"` |
| `+ JavaTimeModule` | `{"createdAt":1695633652.342000000,"checkin":[2023,10,1],"paidAt":1695633652.000000000}` |
| `+ JavaTimeModule`, tắt `WRITE_DATES_AS_TIMESTAMPS` | `{"createdAt":"2023-09-25T09:20:52.342Z","checkin":"2023-10-01","paidAt":"2023-09-25T16:20:52+07:00"}` |

Dòng giữa là cái bẫy: chỉ đăng ký module mà quên tắt `WRITE_DATES_AS_TIMESTAMPS` thì `Instant` thành số giây có phần thập phân và `LocalDate` thành mảng `[2023,10,1]`. Spring Boot 3 đã đăng ký `JavaTimeModule` và tắt `WRITE_DATES_AS_TIMESTAMPS` sẵn cho `ObjectMapper` mà nó tạo; bẫy xuất hiện khi ai đó tự `new ObjectMapper()` (trong test, trong Kafka serializer, trong một thư viện nội bộ). Jackson 3 (đi cùng Spring Boot 4) tích hợp sẵn hỗ trợ `java.time` vào databind; dù vậy vẫn nên có test serialize cho định dạng ngày giờ.

Chiều đọc cũng có bẫy (output thật):

```java
// Mapper giống Spring Boot: đọc "paidAt":"2023-09-25T16:20:52+07:00"
read.paidAt();  // 2023-09-25T09:20:52Z   (offset +07:00 bị đổi về UTC)

// Tắt ADJUST_DATES_TO_CONTEXT_TIME_ZONE thì giữ offset
read.paidAt();  // 2023-09-25T16:20:52+07:00

// Chuỗi thiếu 'T' và offset cho Instant
"createdAt":"2023-09-25 09:20:52"  // InvalidFormatException
```

:::pitfall[Jackson đổi offset của `OffsetDateTime` về UTC khi đọc JSON]{level=mid}
Với `DeserializationFeature.ADJUST_DATES_TO_CONTEXT_TIME_ZONE` bật (mặc định), Jackson chuyển `OffsetDateTime`/`ZonedDateTime` đọc từ JSON về timezone của context (UTC nếu không cấu hình): `"2023-09-25T16:20:52+07:00"` thành `2023-09-25T09:20:52Z`. Thời điểm vẫn đúng, nhưng thông tin "khách thanh toán lúc 16:20 giờ của họ" bị mất, và `equals` với giá trị gốc trả về `false`. Nếu offset có ý nghĩa nghiệp vụ, tắt tính năng đó (`spring.jackson.deserialization.adjust-dates-to-context-time-zone=false`) hoặc lưu zone id thành field riêng. Nếu không cần offset, dùng `Instant` cho rõ ý.
:::

### 6.3 JavaScript `Date` ở phía client

- `new Date("2023-09-25")` (chỉ có ngày) được hiểu là **UTC nửa đêm**; ở Mỹ nó hiển thị thành ngày 24. `new Date("2023-09-25T09:20:52")` (có giờ, không offset) lại được hiểu là **giờ địa phương của trình duyệt**. Hai quy tắc khác nhau trong cùng một hàm.
- Vì vậy backend nên luôn gửi thời điểm **có offset** (`Z`), và gửi ngày lịch (ngày sinh, ngày check-in) dạng `"2023-09-25"` để frontend xử lý như ngày, không chuyển thành `Date` rồi format lại.
- `Date` của JavaScript chỉ có mili giây; micro giây từ backend bị cắt. Nếu frontend gửi lại giá trị đó làm khoá (cursor, optimistic lock), nó sẽ không khớp với giá trị micro giây trong DB. Cắt về mili giây ở backend trước khi trả ra, hoặc dùng cursor mờ (opaque) thay vì timestamp thô.

Quy ước API gợi ý (đưa vào tài liệu API, xem [Thiết kế REST API với Spring Boot](/posts/thiet-ke-rest-api-spring-boot)):

| Loại | Định dạng JSON | Ví dụ |
| --- | --- | --- |
| Thời điểm | RFC 3339, UTC, mili giây | `"2023-09-25T09:20:52.342Z"` |
| Ngày lịch | `yyyy-MM-dd` | `"2023-10-01"` |
| Giờ đồng hồ + vùng | Hai field | `"localStart": "2027-07-01T09:00:00", "timeZone": "Europe/Paris"` |
| Thời lượng | ISO 8601 duration hoặc số có đơn vị | `"PT30M"` hoặc `"timeoutSeconds": 1800` |

## Bài tập

### Bài 1: Chọn kiểu cột

*Đề (diễn giải):* Chọn kiểu cột PostgreSQL và MySQL cho: (a) thời điểm tạo đơn, (b) ngày sinh khách, (c) lịch khám bác sĩ năm sau ở Singapore, (d) giờ mở cửa hằng ngày của chi nhánh, (e) ngày hết hạn hợp đồng 30 năm.

*Lời giải:*

| Trường | PostgreSQL | MySQL | Lý do |
| --- | --- | --- | --- |
| (a) `created_at` | `timestamptz` | `DATETIME(6)` UTC | Thời điểm |
| (b) `birth_date` | `date` | `DATE` | Ngày lịch, không phải thời điểm (nhớ ví dụ `Asia/Ho_Chi_Minh` từng là +08:00 năm 1970) |
| (c) lịch khám | `timestamp` + `time_zone text` (+ `start_at timestamptz` tính sẵn nếu cần index) | `DATETIME` + `VARCHAR(64)` | Giờ đồng hồ tương lai, giữ ý định của người dùng |
| (d) giờ mở cửa | `time` + `time_zone` của chi nhánh | `TIME` + `VARCHAR(64)` | Lặp lại mỗi ngày, theo giờ địa phương |
| (e) ngày hết hạn | `date` (hoặc `timestamptz` nếu hợp đồng quy định giờ chính xác) | `DATE` / `DATETIME(6)` | Vượt 2038, nên **không** dùng MySQL `TIMESTAMP` |

### Bài 2: Test "lưu rồi đọc lại" thỉnh thoảng thất bại

*Đề (diễn giải):* Một integration test lưu entity có `Instant createdAt = Instant.now()` vào MySQL rồi đọc lại và `assertEquals`. Test chạy xanh trên máy một người, đỏ ngẫu nhiên trên CI. Tìm nguyên nhân và sửa.

*Lời giải:* Cột là `DATETIME` (0 chữ số lẻ) hoặc `DATETIME(3)`, còn `Instant.now()` có micro giây; MySQL làm tròn nên giá trị đọc lại khác (có khi sang giây sau). "Thỉnh thoảng" vì phụ thuộc phần lẻ ngẫu nhiên. Sửa ở cả hai phía: khai báo cột `DATETIME(6)` (hoặc chấp nhận độ chính xác mili giây có chủ đích) và cắt trong code trước khi lưu; trong test dùng `Clock.fixed` để giá trị xác định:

```java
Instant createdAt = Instant.now(clock).truncatedTo(ChronoUnit.MICROS); // khớp DATETIME(6) và timestamptz
```

Mô phỏng chạy thật: `2024-06-10T08:00:00.123789Z` vào cột 3 chữ số lẻ thành `.124`, `equals` trả về `false`; `truncatedTo(MILLIS)` cho `.123` ổn định.

### Bài 3: Di chuyển dữ liệu MySQL đã lưu theo giờ Việt Nam

*Đề (diễn giải):* Bảng `orders.created_at DATETIME` đang lưu giờ Việt Nam. Team quyết định chuẩn hoá về UTC. Viết kế hoạch.

*Lời giải:*

1. Thêm cột mới `created_at_utc DATETIME(6) NULL`.
2. Backfill theo batch theo khoá chính (tránh một `UPDATE` khổng lồ khoá bảng và làm phình undo log):

```sql
UPDATE orders
SET created_at_utc = CONVERT_TZ(created_at, '+07:00', '+00:00')
WHERE id BETWEEN ? AND ? AND created_at_utc IS NULL;
```

   Việt Nam không có DST nên offset cố định `+07:00` an toàn ở đây; với vùng có DST phải dùng tên zone (cần bảng timezone đã nạp) hoặc làm trong Java bằng `ZoneId`. Lưu ý dữ liệu trước giữa năm 1975 (nếu có) ở miền Nam là +08:00.
3. App ghi cả hai cột (dual write), rồi chuyển sang đọc cột mới; so sánh số liệu báo cáo trước/sau.
4. Bỏ cột cũ, đổi tên cột mới. Cập nhật Connector/J `connectionTimeZone=UTC` và JVM UTC để dữ liệu mới không tái phạm.

## Câu hỏi phỏng vấn

### Junior

:::interview[`timestamptz` của PostgreSQL có lưu timezone không?]{level=junior}
Không. Nó lưu một thời điểm UTC (micro giây). Khi ghi, giá trị có offset được đổi về UTC, giá trị không có offset được hiểu theo `TimeZone` của session; khi đọc, nó được hiển thị theo `TimeZone` của session. Muốn nhớ timezone gốc (ví dụ của người dùng), phải lưu zone id ở một cột riêng.
:::

:::interview[Nên dùng kiểu cột nào cho `created_at`?]{level=junior}
PostgreSQL: `timestamptz`. MySQL: `DATETIME(6)` với quy ước luôn UTC được ép ở driver, hoặc `TIMESTAMP(6)` nếu chấp nhận giới hạn 2038. Trong Java dùng `Instant`. Không dùng `timestamp` without time zone hay `DATETIME` mà không có quy ước UTC rõ ràng, vì không ai biết giá trị là giờ của vùng nào.
:::

:::interview[API nên trả ngày giờ ở định dạng nào?]{level=junior}
Thời điểm: chuỗi RFC 3339 có offset, thường là UTC, ví dụ `"2023-09-25T09:20:52.342Z"`. Ngày lịch: `"2023-10-01"`. Không trả định dạng hiển thị như `25/09/2023` hay `Date#toString`. Frontend chịu trách nhiệm hiển thị theo giờ địa phương của người dùng.
:::

### Mid

:::interview[MySQL `TIMESTAMP` khác `DATETIME` thế nào?]{level=mid}
`TIMESTAMP` lưu UTC và tự đổi theo `time_zone` của session khi ghi và đọc, phạm vi 1970 đến 2038-01-19 03:14:07 UTC. `DATETIME` lưu nguyên giá trị, không đổi gì, phạm vi năm 1000 đến 9999. Cả hai mặc định 0 chữ số lẻ và làm tròn phần lẻ. Với dữ liệu có thể vượt 2038 hoặc muốn không có chuyển đổi ngầm, dùng `DATETIME(6)` với quy ước UTC.
:::

:::interview[Vì sao `WHERE created_at::date = '2024-06-10'` là cách lọc tồi?]{level=mid}
Hai lý do. "Ngày" được tính theo `TimeZone` của session (PgJDBC đặt theo timezone của JVM), nên cùng một query cho kết quả khác nhau tuỳ ai chạy. Và bọc cột trong biểu thức làm B-tree index trên `created_at` không dùng được. Viết thành khoảng nửa mở với offset tường minh: `created_at >= '2024-06-10T00:00+07:00' AND created_at < '2024-06-11T00:00+07:00'`.
:::

:::interview[Test lưu rồi đọc lại `Instant` thỉnh thoảng không bằng nhau. Vì sao?]{level=mid}
`Instant.now()` có thể có micro hoặc nano giây; PostgreSQL giữ micro giây (làm tròn phần nano), MySQL giữ theo độ chính xác của cột (mặc định 0) và làm tròn. Giá trị đọc lại khác giá trị ghi. Sửa: khai báo độ chính xác cột rõ ràng, `truncatedTo` trong code trước khi ghi, dùng `Clock.fixed` trong test.
:::

:::interview[Spring Boot trả `LocalDate` thành `[2023,10,1]`. Chuyện gì xảy ra?]{level=mid}
`ObjectMapper` đang dùng có `JavaTimeModule` nhưng `WRITE_DATES_AS_TIMESTAMPS` vẫn bật, thường do ai đó tự tạo `new ObjectMapper()` hoặc ghi đè bean của Boot mà không dùng builder. Boot mặc định tắt tính năng này. Sửa: dùng `ObjectMapper` do Spring quản lý (hoặc `Jackson2ObjectMapperBuilder`), hoặc tắt `SerializationFeature.WRITE_DATES_AS_TIMESTAMPS`; thêm test serialize cho DTO có ngày giờ.
:::

### Senior

:::interview[Thiết kế lưu lịch hẹn tương lai cho một ứng dụng đặt lịch đa quốc gia.]{level=senior}
Nguồn sự thật là giờ đồng hồ người dùng chọn + zone id IANA (`timestamp` + `text` trong PostgreSQL), vì luật timezone có thể đổi trước ngày hẹn. Thêm cột `start_at timestamptz` tính sẵn để index, lên lịch nhắc và truy vấn khoảng thời gian; có job tính lại cột đó cho các lịch tương lai sau mỗi lần cập nhật tzdata. Validate zone id khi nhận. Xử lý giờ rơi vào gap/overlap DST bằng chính sách rõ ràng (dời sau gap, chọn offset sớm hơn ở overlap) và báo cho người dùng. API trả cả giờ địa phương + zone và Instant.
:::

:::interview[Bạn phát hiện hệ thống MySQL lưu `DATETIME` lẫn lộn UTC và giờ Việt Nam. Xử lý thế nào?]{level=senior}
Trước tiên dừng chảy máu: ép JVM và Connector/J về UTC (`connectionTimeZone=UTC`, `forceConnectionTimeZoneToSession=true`) để dữ liệu mới nhất quán, ghi lại thời điểm triển khai. Sau đó phân loại dữ liệu cũ theo nguồn ghi và theo mốc thời gian (service nào, phiên bản nào ghi giờ gì), dùng dữ liệu đối chiếu như log có Instant hoặc ID dạng thời gian để xác định offset. Migrate theo expand/contract: cột mới `DATETIME(6)` UTC, backfill theo batch với `CONVERT_TZ`, dual write, đối soát báo cáo, rồi bỏ cột cũ. Ghi ADR về quy ước và thêm test tích hợp ghi rồi đọc lại.
:::

:::interview[Vì sao Jackson có thể làm mất thông tin khi đọc `OffsetDateTime`, và bạn quyết định thế nào?]{level=senior}
Mặc định `ADJUST_DATES_TO_CONTEXT_TIME_ZONE` bật, nên offset trong JSON bị chuẩn hoá về timezone của context (UTC): thời điểm vẫn đúng nhưng offset gốc mất. Quyết định dựa trên nghiệp vụ: nếu chỉ cần thời điểm thì dùng `Instant` trong DTO cho rõ ý; nếu offset hay vùng của người dùng có ý nghĩa (hoá đơn in theo giờ địa phương, phân tích hành vi theo giờ), tắt tính năng đó hoặc nhận zone id thành field riêng và lưu riêng, vì `timestamptz` cũng không giữ offset.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| point in time | /pɔɪnt ɪn taɪm/ | thời điểm | "A payment is a point in time, so we store it as timestamptz." |
| wall-clock time | /wɔːl klɑːk taɪm/ | giờ đồng hồ địa phương | "A future appointment is a wall-clock time plus a zone id." |
| session time zone | /ˈseʃ.ən taɪm zoʊn/ | timezone của phiên kết nối | "The session time zone changes how timestamptz is rendered." |
| fractional seconds | /ˈfræk.ʃən.əl ˈsek.əndz/ | phần lẻ của giây | "MySQL rounds fractional seconds unless you configure it to truncate." |
| precision | /prɪˈsɪʒ.ən/ | độ chính xác | "We declare DATETIME(6) so the precision matches Java." |
| truncate | /trʌŋˈkeɪt/ | cắt bớt | "We truncate to microseconds before saving." |
| round-trip | /ˈraʊnd.trɪp/ | ghi rồi đọc lại | "Every date type gets a round-trip test against the real database." |
| normalise | /ˈnɔːr.mə.laɪz/ | chuẩn hoá | "Jackson normalises the offset to UTC on deserialisation." |
| serialise / deserialise | /ˈsɪr.i.ə.laɪz/ | chuyển thành / đọc từ JSON | "Instants are serialised as RFC 3339 strings in UTC." |
| sargable | /ˈsɑːr.ɡə.bəl/ | dùng được index | "Casting the column to date makes the predicate non-sargable." |
| backfill | /ˈbæk.fɪl/ | điền dữ liệu cho cột mới | "We backfill the UTC column in batches of ten thousand rows." |
| expand and contract | /ɪkˈspænd ənd kənˈtrækt/ | thêm mới, chuyển dần, rồi bỏ cũ | "The migration follows expand and contract to avoid locking the table." |
| source of truth | /sɔːrs əv truːθ/ | nguồn sự thật | "The local time and zone are the source of truth; the instant is derived." |

---

Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
