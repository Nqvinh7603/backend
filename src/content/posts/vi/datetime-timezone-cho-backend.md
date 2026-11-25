---
title: "Ngày giờ trong backend: epoch, UTC, timezone, ISO 8601 và java.time"
description: "Máy tính lưu thời gian thế nào (epoch giây và mili giây, Y2038), UTC khác GMT ra sao, ISO 8601 / RFC 3339 / RFC 1123, vì sao phải dùng zone id IANA chứ không dùng offset cố định (DST), chọn đúng kiểu trong java.time, timezone của JVM, và case study tính số đêm và 'hôm nay' sai khi đặt phòng."
date: 2026-11-18
area: java-core
level: mid
kind: concept
series: backend-advanced
tags: [timezone, java-time, iso-8601, dst, epoch]
---

> Cụm bài **Ngày giờ trong backend**: **1. Epoch, timezone và java.time** · [2. Lưu trong DB và JSON](/posts/luu-ngay-gio-trong-database-va-json)

Bug ngày giờ hay đúng trên máy dev rồi lệch 7 tiếng trên server UTC, thiếu một đêm vào ngày đổi giờ, hay ra năm 55705 khi app gửi epoch mili giây. Phần 1 này về epoch, timezone, định dạng, `java.time` (JDK 21, output thật) và một case study đặt phòng. Phần 2, [Lưu ngày giờ trong database và JSON](/posts/luu-ngay-gio-trong-database-va-json), đi vào PostgreSQL `timestamptz`, MySQL `DATETIME`/`TIMESTAMP`, JDBC/Hibernate và Jackson.

:::summary
- Epoch là một con số, không có timezone. Ghi rõ đơn vị: JS/Java dùng mili giây, Unix/JWT dùng giây.
- Offset (`+07:00`) chỉ là độ lệch tại một thời điểm; zone id IANA (`Europe/Paris`) mới mang luật DST.
- Có DST thì một ngày dài 23 hoặc 25 giờ: `plusDays(1)` khác `plus(Duration.ofHours(24))`.
- `Instant` cho thời điểm, `LocalDate` cho ngày trên lịch, giờ địa phương + `ZoneId` cho lịch hẹn tương lai.
- JVM, DB session, container chạy UTC; phép tính theo lịch truyền `ZoneId` tường minh; inject `Clock`.
- Bẫy số 1: `LocalDate.now()` không tham số lấy "hôm nay" của server, không phải của người dùng hay homestay.

**Hình dung:** `Instant` là một điểm trên dây thời gian chung của cả thế giới; timezone chỉ là chiếc đồng hồ treo tường mỗi nơi dùng để đọc điểm đó.
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart TD
  Q{Giá trị nghĩa là gì?} -->|thời điểm| I[Instant]
  Q -->|ngày trên lịch| LD[LocalDate]
  Q -->|lịch hẹn tương lai| LZ["Giờ địa phương + ZoneId"]
  E["Epoch: ms hay giây?"] --> I
  Z["Lưu zone id IANA, không offset"] --> LZ
  LZ -.-> DST["DST: ngày 23 hoặc 25 giờ"]
  S["JVM, DB, container: UTC"] --> CL["Inject Clock, ZoneId tường minh"]
```

::::sheet
### Epoch là một con số
**Epoch** là số giây (hoặc mili giây) kể từ 1970-01-01T00:00:00Z, giống nhau ở mọi nơi, **không có timezone**. Bug kinh điển là nhầm đơn vị.

| Đơn vị | Ví dụ | Ai dùng |
| --- | --- | --- |
| Giây (10 chữ số) | `1695718262` | Unix, JWT `exp` |
| Mili giây (13 chữ số) | `1695718262342` | JS `Date.now()`, Java |

### Offset khác zone id
**Offset** (`+07:00`) là độ lệch tại một thời điểm; **zone id** IANA (`Europe/Paris`) mang luật, gồm giờ mùa hè (DST). Lưu zone id.

- Paris: `+01:00` mùa đông, `+02:00` mùa hè
- Viết tắt `CST` mơ hồ: đừng lưu, đừng parse
- `ZoneId.of` báo lỗi id sai; `TimeZone` im lặng trả GMT

### Ngày không luôn 24 giờ
Có DST thì một năm có ngày 23 giờ và ngày 25 giờ. Nên **`plusDays(1)`** (giữ giờ đồng hồ) khác **`Duration.ofHours(24)`** (đúng 86.400 giây).

```java
ZonedDateTime t = ZonedDateTime.of(
    LocalDateTime.of(2024, 3, 30, 9, 0),
    ZoneId.of("Europe/Paris"));
t.plusDays(1);                 // 09:00 hôm sau
t.plus(Duration.ofHours(24));  // 10:00 hôm sau
```

### Chọn kiểu java.time
Chọn theo **ý nghĩa dữ liệu**. Hỏi: người dùng bay sang nước khác, giá trị này có đổi không?

```mermaid
flowchart TD
  Q{"Giá trị là gì?"} -->|thời điểm| I["Instant: created_at"]
  Q -->|ngày trên lịch| D["LocalDate: ngày sinh"]
  Q -->|lịch hẹn tương lai| L["LocalDateTime + ZoneId"]
  Q -->|thời lượng| U["Duration / Period"]
```

### Hôm nay của ai
JVM, DB session, container chạy UTC; phép tính theo lịch truyền **`ZoneId` tường minh**; inject **`Clock`** để test được giờ biên.

```java
static boolean isPast(LocalDate checkin,
                      Homestay h, Clock clock) {
  return checkin.isBefore(
      LocalDate.now(clock.withZone(h.zone())));
}
```

### Ghi nhớ
- Ghi đơn vị vào tên field: `createdAtMs`, `expiresAtEpochSeconds`.
- API JSON dùng RFC 3339, ví dụ `2023-09-25T09:20:52Z`.
- Số đêm: `ChronoUnit.DAYS.between` trên `LocalDate`.
- Format năm bằng `yyyy`, không phải `YYYY`.
### Điểm phỏng vấn
- Offset khác timezone thế nào? → Offset là độ lệch một lúc, zone id là luật.
- `plusDays(1)` khác cộng 24 giờ? → Ngày đổi giờ: plusDays giữ giờ đồng hồ.
- Lưu lịch hẹn tương lai thế nào? → Giờ địa phương cộng zone id, không lưu offset.
### Lỗi thường gặp
- `LocalDate.now()` không tham số: lấy "hôm nay" của server UTC.
- JWT `exp` tính bằng mili giây: token hết hạn sau hàng chục nghìn năm.
- `TimeZone.getTimeZone("Asia/Hanoi")`: id sai, im lặng lệch 7 tiếng.
::::

## 1. Máy tính lưu thời gian thế nào

**Ý chính:** thời gian là số giây (hoặc mili giây) kể từ 1970-01-01T00:00:00Z, giống nhau ở mọi nơi; bug đến từ nhầm đơn vị và kiểu 32 bit.

### 1.1 Unix timestamp (epoch)

`1695718262` là một thời điểm duy nhất, dù Hà Nội đang 15:51 còn London 09:51.

| Đơn vị | Ví dụ | Số chữ số (hiện nay) | Ai dùng |
| --- | --- | --- | --- |
| Giây | `1695718262` | 10 | Unix `time_t`, JWT, nhiều API REST |
| Mili giây | `1695718262342` | 13 | JS `Date.now()`, `System.currentTimeMillis()`, Kafka |

```java
Instant.ofEpochSecond(1695718262342L); // +55705-03-04T18:39:02Z  (ms đọc thành giây)
Instant.ofEpochMilli(1695718262L);     // 1970-01-20T15:01:58.262Z (giây đọc thành ms)
```

:::pitfall[Epoch giây và epoch mili giây bị nhầm cho nhau]{level=junior}
Hay gặp nhất: `exp` của JWT (tính bằng giây) đặt bằng `System.currentTimeMillis() + 3600_000`, token "hết hạn" sau hàng chục nghìn năm. Ghi đơn vị vào tên field (`expiresAtEpochSeconds`, `createdAtMs`), trong code dùng `Instant` thay vì `long`.
:::

::::deep[Nhận biết đơn vị epoch]
- Đọc ms thành giây ra năm 55705; đọc giây thành ms ra ngày 20/01/1970.
- JWT: `exp`, `iat`, `nbf` đều tính bằng giây. Mili giây còn có JavaScript `Date.now()`, Java `System.currentTimeMillis()`, Kafka record timestamp.
- Ở API ưu tiên chuỗi ISO 8601. Buộc nhận cả hai thì kiểm tra độ lớn: dưới 10^11 là giây (10^11 giây là năm 5138, 10^11 ms mới là năm 1973).
::::

::::deep[Vì sao 1970, leap second và Y2038]
**Vì sao 1970?** Unix ra đời cuối thập niên 60, đầu 70; người ta chọn một mốc tròn gần đó. Không có lý do sâu xa hơn.

**Leap second** (giây nhuận, thêm vào UTC để bám vòng quay Trái Đất): Unix time **bỏ qua** nó, mỗi ngày luôn coi là đúng 86.400 giây. Khi có leap second, đồng hồ hệ thống "lặp" hoặc "trải" giây đó (Google và AWS dùng leap smear trải đều trong 24 giờ). `Instant` của Java cũng dùng time-scale giả định mỗi ngày 86.400 giây.

:::til[Leap second sẽ bị bỏ trước năm 2035]
Năm 2022, Hội nghị Cân đo Quốc tế (CGPM) quyết định ngừng thêm leap second vào UTC muộn nhất từ 2035, vì chúng gây sự cố (năm 2012 một leap second làm treo nhiều server Linux, gồm cả Reddit). Với backend thông thường: cứ coi mỗi ngày đúng 86.400 giây, và đừng bao giờ tự cộng trừ leap second.
:::

### 1.2 Y2038

Lưu epoch giây bằng số nguyên **có dấu 32 bit** thì giá trị lớn nhất là 2.147.483.647, tức `2038-01-19T03:14:07Z`. Một giây sau, số tràn thành âm:

```java
Instant.ofEpochSecond(Integer.MAX_VALUE);           // 2038-01-19T03:14:07Z
Instant.ofEpochSecond((int) (Integer.MAX_VALUE + 1L)); // 1901-12-13T20:45:52Z
```

`Instant` dùng `long` nên không bị ảnh hưởng. Nhưng Y2038 vẫn sống trong:

- cột `INT` lưu epoch giây do ai đó thiết kế "cho gọn";
- kiểu `TIMESTAMP` của MySQL (giới hạn đúng ở 2038, xem phần 2);
- firmware, thiết bị nhúng 32 bit, file format cũ.

Một khoản vay 15 năm tạo năm 2024 đã có ngày đáo hạn sau 2038.

Nhiều tài liệu ghi ngược rằng `DATETIME` của MySQL "phụ thuộc timezone". Thật ra `TIMESTAMP` mới là kiểu bị đổi theo `time_zone` của session, có chạy thử ở [Schema thay đổi theo thời gian: kiểu dữ liệu](/posts/json-ddl-online-kieu-du-lieu-va-view).
::::

## 2. UTC, GMT và timezone

**Ý chính:** mọi timezone là độ lệch so với UTC (Việt Nam UTC+7); luật do chính phủ đặt và đổi, nên dựa vào cơ sở dữ liệu IANA tz chứ không tự nhớ.

UTC là *chuẩn thời gian*, GMT là *múi giờ* (giờ Anh mùa đông): đừng dùng `Europe/London` khi ý là "không có offset".

::::deep[UTC, GMT và luật timezone thay đổi]
- Đừng viết "GMT" khi ý là "UTC"; offset bằng nhau nhưng là hai khái niệm.
- **UTC** (Coordinated Universal Time) dựa trên đồng hồ nguyên tử, điều chỉnh bằng leap second. Mùa hè London là BST (UTC+1), nên "UTC = GMT = offset 0" chỉ đúng một nửa.
- Timezone giữ cho 7 giờ sáng ở đâu cũng là buổi sáng. Cái giá: một thời điểm có nhiều cách viết, và luật đổi liên tục (Mexico bỏ giờ mùa hè từ cuối 2022, Kazakhstan gộp về một múi UTC+5 từ 3/2024).
- **IANA tz** (tzdata) ghi toàn bộ lịch sử đó, cập nhật nhiều lần mỗi năm.
::::

### 2.1 Offset khác zone id

| Khái niệm | Ví dụ | Mang thông tin gì |
| --- | --- | --- |
| Offset | `+07:00`, `-08:00`, `Z` | Lệch bao nhiêu so với UTC *tại một thời điểm* |
| Zone id (IANA) | `Asia/Ho_Chi_Minh`, `Europe/Paris` | *Luật*: offset nào áp dụng lúc nào, gồm DST và lịch sử |
| Viết tắt | `ICT`, `CST`, `IST` | Mơ hồ (`CST`: Trung Mỹ, Trung Quốc hay Cuba?); đừng lưu, đừng parse |

Paris là `+01:00` mùa đông, `+02:00` mùa hè: chỉ lưu `+01:00` thì không biết 6 tháng sau Paris lệch bao nhiêu.

::::deep[Hai bẫy zone id hiếm: Etc/GMT đảo dấu và lịch sử Asia/Ho_Chi_Minh]
:::pitfall[`Etc/GMT+7` là UTC−7, không phải UTC+7]{level=mid}
Các zone `Etc/GMT±N` theo quy ước POSIX nên **dấu bị đảo**: `ZoneId.of("Etc/GMT+7")` cho offset `-07:00` (JDK 21).

PostgreSQL còn bẫy hơn: *tên timezone* dạng chuỗi được hiểu theo POSIX. Vì vậy `SET TIME ZONE '+07:00'`, `AT TIME ZONE '+07:00'` và cả `AT TIME ZONE 'UTC+7'` đều là **UTC−7** (PostgreSQL 17: `timezone('+07:00', '2024-01-01 00:00Z')` ra `2023-12-31 17:00`). Riêng offset nằm *trong literal* như `'2024-06-10 00:30+07'` thì theo ISO, đúng là UTC+7.

Muốn giờ Việt Nam, dùng `Asia/Ho_Chi_Minh`. Muốn offset cố định, dùng `ZoneOffset.ofHours(7)` (Java) hoặc `INTERVAL '+07:00' HOUR TO MINUTE` (PostgreSQL), và luôn kiểm tra bằng một giá trị biết trước.
:::

:::til[`Asia/Ho_Chi_Minh` từng là UTC+8]
Theo tzdata, trước giữa năm 1975 miền Nam Việt Nam dùng UTC+8: `ZonedDateTime.of(1970, 1, 1, 0, 0, 0, 0, ZoneId.of("Asia/Ho_Chi_Minh")).getOffset()` là `+08:00` (JDK 21). Một ngày sinh năm 1970 lưu thành "nửa đêm giờ Sài Gòn" rồi đổi ra UTC sẽ lệch 8 tiếng chứ không phải 7, và có thể nhảy sang hôm trước nếu ai đó trừ cứng 7 giờ. Ngày sinh là `LocalDate`, đừng lưu nó thành thời điểm.
:::
::::

### 2.2 DST: một ngày không phải lúc nào cũng có 24 giờ

| Hiện tượng | Đồng hồ | Ví dụ Paris |
| --- | --- | --- |
| **Gap** | Nhảy 02:00 lên 03:00 | 02:30 ngày 31/03/2024 không có thật |
| **Overlap** | Lùi 03:00 về 02:00 | 02:30 ngày 27/10/2024 xảy ra lúc `+02:00` rồi lại lúc `+01:00` |

```java
ZoneId paris = ZoneId.of("Europe/Paris");
ZonedDateTime.of(LocalDateTime.of(2024, 3, 31, 2, 30), paris);
// 2024-03-31T03:30+02:00[Europe/Paris]   gap: dời tới sau khoảng trống

ZonedDateTime o = ZonedDateTime.of(LocalDateTime.of(2024, 10, 27, 2, 30), paris);
o.withEarlierOffsetAtOverlap();  // 2024-10-27T02:30+02:00[Europe/Paris]
o.withLaterOffsetAtOverlap();    // 2024-10-27T02:30+01:00[Europe/Paris]

ZonedDateTime before = ZonedDateTime.of(LocalDateTime.of(2024, 3, 30, 9, 0), paris);
before.plusDays(1);                 // 2024-03-31T09:00+02:00[Europe/Paris]
before.plus(Duration.ofHours(24));  // 2024-03-31T10:00+02:00[Europe/Paris]
Duration.between(before, before.plusDays(1)).toHours(); // 23
```

| Cộng | Nghĩa | Dùng cho |
| --- | --- | --- |
| `plusDays(1)` / `Period` | Giữ giờ đồng hồ (09:00 vẫn 09:00) | Lịch hẹn, nhắc việc hằng ngày, "hết hạn cuối ngày mai" |
| `plus(Duration.ofHours(24))` / `Duration` | Đúng 86.400 giây | TTL, timeout, token 24 giờ, rate limit |

Sự kiện lặp ("9 giờ thứ Hai ở Berlin") lưu RRULE + giờ địa phương + zone id, không lưu chuỗi Instant cách nhau 7×24 giờ: [Case study data modeling](/posts/data-modeling-case-study-da-ngon-ngu-sap-xep-lich).

::::deep[Quy tắc Period và Duration]
- Ở vùng có giờ mùa hè (DST), mỗi năm có một ngày 23 giờ và một ngày 25 giờ; `java.time` xử lý gap và overlap một cách xác định.
- Thứ con người hiểu theo lịch dùng `Period` trên `LocalDate`/`ZonedDateTime`; thứ máy đo thời lượng dùng `Duration` trên `Instant`. `Instant` không có ngày lịch nên `Instant.plus(1, DAYS)` luôn là 24 giờ.
- Việt Nam không có DST, nên bug này chỉ lộ khi có người dùng hoặc tài sản ở nước khác. Sự kiện lặp phải giữ 9 giờ địa phương qua mốc đổi giờ.
::::

## 3. Định dạng: ISO 8601, RFC 3339 và các bạn

**Ý chính:** API JSON dùng RFC 3339 (ISO 8601 đủ ngày, giờ, offset), ví dụ `2023-09-25T09:20:52.342Z`; định dạng kiểu Việt Nam chỉ để hiển thị.

Header HTTP (`Date`, `Expires`) dùng RFC 1123, email dùng RFC 2822/5322; đừng dùng `Date#toString`.

::::deep[Bảng đầy đủ các định dạng ngày giờ và chỗ dùng]
| Chuẩn | Ví dụ | Dùng ở đâu |
| --- | --- | --- |
| ISO 8601 | `2023-09-25T16:20:52+07:00`, `2023-09-25T09:20:52Z` | Chuẩn quốc tế, rất rộng (có cả tuần, ngày thứ N trong năm, dạng rút gọn `20230925T162052`) |
| RFC 3339 | `2023-09-25T09:20:52.342Z` | "Profile" của ISO 8601 cho Internet; đây là thứ API JSON nên dùng |
| RFC 2822 / 5322 | `Mon, 25 Sep 2023 09:16:58 +0000` | Header email |
| RFC 1123 (HTTP-date, RFC 9110) | `Mon, 25 Sep 2023 09:20:52 GMT` | Header HTTP `Date`, `Expires`, `Last-Modified` |
| Hiển thị cho người Việt | `25/09/2023 16:20` | Chỉ ở UI, không bao giờ ở API |
| `java.util.Date#toString` | `Tue Sep 26 15:51:02 ICT 2023` | Không dùng: phụ thuộc timezone JVM, viết tắt mơ hồ |
::::

`2023-09-25T16:20:52+07:00` và `2023-09-25T09:20:52Z` là **cùng một thời điểm** (`Z`, Zulu, là `+00:00`); trong Java `equals` khác `isEqual`:

```java
OffsetDateTime a = OffsetDateTime.parse("2023-09-25T16:20:52+07:00");
OffsetDateTime b = OffsetDateTime.parse("2023-09-25T09:20:52Z");
a.isEqual(b); // true  (cùng thời điểm)
a.equals(b);  // false (khác offset)
Instant.parse("2023-09-25T16:20:52+07:00"); // 2023-09-25T09:20:52Z (JDK 12+ chấp nhận offset)
LocalDateTime.parse("2023-09-25T09:20:52Z"); // DateTimeParseException: unparsed text found at index 19
```

:::pitfall[`YYYY` trong `DateTimeFormatter` là week-based year]{level=mid}
`LocalDate.of(2024, 12, 30)` format với `"YYYY-MM-dd"` ra `2025-12-30`. Dùng `yyyy` (hoặc `uuuu`) và `dd` (`DD` là ngày thứ N trong năm), tốt nhất là `DateTimeFormatter.ISO_OFFSET_DATE_TIME`.
:::

::::deep[Week-based year]
`YYYY` là năm của tuần ISO, không phải năm lịch; vài ngày cuối tháng 12 thuộc tuần 1 của năm sau. Ưu tiên formatter có sẵn thay vì tự viết pattern.
::::

## 4. Chọn đúng kiểu trong java.time

**Ý chính:** chọn kiểu theo **ý nghĩa dữ liệu**: thời điểm, ngày trên lịch hay giờ đồng hồ tại một vùng; code mới dùng `java.time` (JSR-310, từ Java 8).

| Kiểu | Ý nghĩa | Ví dụ dữ liệu |
| --- | --- | --- |
| `Instant` | Điểm trên trục thời gian (UTC) | `created_at`, thanh toán, log |
| `OffsetDateTime` | Instant + offset | Từ API kèm offset, JDBC cho `timestamptz` |
| `ZonedDateTime` | Instant + zone id | "9 giờ sáng mai ở Paris" |
| `LocalDateTime` | Giờ đồng hồ, **không** thuộc vùng nào | Giờ hẹn tương lai (kèm cột zone id) |
| `LocalDate` | Ngày trên lịch | Ngày sinh, check-in |
| `LocalTime` | Giờ trong ngày | Giờ mở cửa 08:00 |
| `Duration` / `Period` | Thời lượng / khoảng theo lịch | Timeout 30 giây / gia hạn 1 tháng |
| `ZoneId` | Luật timezone | Zone của user, homestay |

Hỏi: *"Người dùng bay sang nước khác, giá trị này có đổi không?"* "Báo thức 7 giờ sáng" đi theo người (LocalTime + zone hiện tại của user).

::::deep[Chọn kiểu: ví dụ thêm và vì sao bỏ Date, Calendar]
- Thời điểm thanh toán không đổi khi bay (Instant). Ngày sinh cũng không, nhưng nó không phải thời điểm (LocalDate).
- Ví dụ thêm: `Instant` cho event; `ZonedDateTime` để tính toán theo lịch ở một vùng (có luật DST); `LocalDateTime` cho giờ mở cửa theo lịch; `LocalDate` cho kỳ lương, ngày lễ.
- API cũ (`java.util.Date`, `Calendar`, `SimpleDateFormat`) mutable, `SimpleDateFormat` không thread-safe, tháng bắt đầu từ 0, và `Date` thực chất là Instant nhưng `toString` in theo timezone JVM.
::::

### 4.1 Zone id: dùng `ZoneId.of`, đừng dùng `TimeZone.getTimeZone`

:::pitfall[`TimeZone.getTimeZone` với id sai trả về GMT mà không báo lỗi]{level=mid}
`TimeZone.getTimeZone("Asia/Hanoi")` (id đúng là `Asia/Ho_Chi_Minh`) im lặng trả `GMT`, mọi giờ lệch 7 tiếng. `ZoneId.of("Asia/Hanoi")` ném `ZoneRulesException: Unknown time-zone ID` ngay (JDK 21).
:::

::::deep[Viết tắt và validate zone id]
- `Asia/Hanoi` không có trong tzdata.
- `ZoneId.of("CST")` cũng ném lỗi vì viết tắt mơ hồ; chỉ chạy nếu bạn truyền `ZoneId.SHORT_IDS`, và khi đó `CST` thành `America/Chicago`, có thể không phải ý bạn.
- Luôn dùng id IANA đầy đủ, validate zone id từ client bằng `ZoneId.getAvailableZoneIds()`, đừng parse viết tắt.
::::

### 4.2 Inject `Clock`, đừng gọi `now()` khắp nơi

`now()` không tham số là input ẩn; inject `Clock` để test được giờ biên.

```java
@Configuration
class TimeConfig {
    @Bean Clock clock() { return Clock.systemUTC(); }
}

@Service
@RequiredArgsConstructor
class InvoiceService {
    private final Clock clock;
    Instant issuedAt() { return clock.instant(); }
}

// Trong test: thời gian cố định, tái hiện được mọi tình huống biên
Clock fixed = Clock.fixed(Instant.parse("2024-06-09T17:30:00Z"), ZoneOffset.UTC);
```

## 5. Timezone của JVM, OS và container

**Ý chính:** JVM có timezone mặc định và tzdata riêng, có thể khác OS và DB; an toàn nhất là mọi thứ chạy UTC, phép tính theo lịch truyền `ZoneId` tường minh.

JVM lấy timezone mặc định (`ZoneId.systemDefault()`) từ `user.timezone`, rồi `TZ`, rồi `/etc/localtime`; `LocalDate.now()`, `Date#toString` phụ thuộc nó.

| Cách chạy | Được | Mất |
| --- | --- | --- |
| **JVM ở UTC** (`-Duser.timezone=UTC`, `TZ=UTC`) | Nhất quán giữa môi trường, bug lộ sớm | Log lệch 7 giờ; `now()` sai lúc 0–7 giờ sáng giờ VN |
| **Giờ địa phương** (`Asia/Ho_Chi_Minh`) | Log dễ đọc, "hôm nay" khớp người Việt | Vỡ khi có người dùng nước khác |

Khuyến nghị: tất cả UTC, log ISO 8601 có `Z`, không gọi `TimeZone.setDefault`. Job theo giờ VN: `@Scheduled(cron = "0 0 2 * * *", zone = "Asia/Ho_Chi_Minh")` ([Cron job](/posts/cron-job)).

::::deep[JVM ở UTC: chi tiết và giờ chạy job]
- Cũng phụ thuộc timezone JVM: `SimpleDateFormat` không set zone, Jackson với `java.util.Date`, PgJDBC.
- JVM có thể khác timezone OS bạn thấy khi SSH vào, và khác của DB. PgJDBC gửi timezone JVM làm `TimeZone` của session PostgreSQL; phần 2 giải thích vì sao quan trọng.
- Image `eclipse-temurin` mặc định đã UTC. JVM ở UTC: log, `Instant` và chuyển đổi mặc định nhất quán; bug "máy dev đúng, server sai" lộ sớm nếu dev cũng chạy UTC. Giá: code lỡ dùng `now()` không tham số để lấy "hôm nay" của người dùng sẽ sai.
- Giờ địa phương chỉ đúng khi mọi người dùng ở một múi; cấu hình khác nhau giữa các service gây lệch khó tìm.
- `TimeZone.setDefault` là trạng thái global. `@Scheduled` với `zone` chạy theo giờ VN dù JVM ở UTC. DB session cũng nên UTC.
- Phép tính theo lịch truyền `ZoneId` của người dùng hoặc tài sản. `TimeZone.setDefault` đổi giữa chừng ảnh hưởng thread khác.
- Ở vùng có DST, tránh đặt job vào 01:00–03:00 vì giờ đó có thể không tồn tại hoặc xảy ra hai lần.
::::

::::deep[JDK mang tzdata riêng: cập nhật luật timezone ở đâu]
JDK có **bản tzdata riêng** (file `tzdb.dat` trong JDK), không đọc tzdata của OS. Khi một nước đổi luật giờ, cần cập nhật JDK (bản vá JDK thường kèm tzdata mới) hoặc dùng TZUpdater của Oracle; cập nhật OS không đủ.

PostgreSQL có thể dùng tzdata của OS hoặc bản đi kèm, tuỳ cách build. Ba nơi (JVM, OS, DB) có thể đang dùng ba phiên bản luật khác nhau.
::::

## 6. Case study: tính "hôm nay" và số đêm khi đặt phòng

**Ý chính:** "hôm nay" của một đặt phòng là ngày theo **timezone của homestay**; code dùng `LocalDate.now()` chỉ đúng khi server, khách và homestay cùng múi giờ.

### 6.1 "Hôm nay" của ai?

```java
// Lỗi: "hôm nay" là ngày của JVM, không phải của homestay
static boolean isPastBuggy(LocalDate checkin, Clock serverClock) {
    return checkin.isBefore(LocalDate.now(serverClock));
}
```

Server UTC, kết quả chạy thật:

| Tình huống | Giờ UTC | `isPastBuggy` | Đúng ra |
| --- | --- | --- | --- |
| Đà Lạt, 00:30 ngày 10/06 giờ VN, check-in 09/06 | 2024-06-09T17:30Z | `false` (cho đặt) | Đã qua, phải từ chối |
| Los Angeles, 17:30 ngày 09/06 giờ LA, check-in 09/06 | 2024-06-10T00:30Z | `true` (từ chối) | Hôm nay, phải cho đặt |

Sửa: mỗi homestay lưu `ZoneId` (cột `time_zone text`, ví dụ `Asia/Ho_Chi_Minh`); `isPast` trả `true` rồi `false`.

```java
record Homestay(String name, ZoneId zone) {}

static boolean isPast(LocalDate checkin, Homestay h, Clock clock) {
    return checkin.isBefore(LocalDate.now(clock.withZone(h.zone())));
}
```

:::pitfall[`LocalDate.now()` lấy "hôm nay" theo timezone của server]{level=mid}
Server UTC thì "hôm nay" sai suốt 00:00–07:00 giờ VN. Xác định "hôm nay của ai", lưu `ZoneId` của đối tượng đó, gọi `LocalDate.now(clock.withZone(zone))`; test bằng `Clock.fixed` ở 00:30 và 23:30 giờ địa phương.
:::

::::deep[Hệ quả của "hôm nay" sai]
Tình huống Đà Lạt: khách đặt check-in hôm qua; Los Angeles: check-in hôm nay. Với người dùng Việt Nam, "hôm nay" của server UTC sai suốt 7 tiếng mỗi ngày. Không cần đổi timezone server. Hệ quả: cho đặt phòng đêm đã qua, từ chối đơn hợp lệ ở múi phía tây, khoá báo cáo ngày sai ngày. "Của ai" có thể là người dùng, cửa hàng, homestay; `Clock` được inject.
::::

### 6.2 Số đêm

Số đêm là khái niệm của lịch: `ChronoUnit.DAYS.between` trên `LocalDate`, không dùng `Duration`.

```java
static long nights(LocalDate checkin, LocalDate checkout) {
    return ChronoUnit.DAYS.between(checkin, checkout);
}
```

Tính từ 14:00 đến 12:00 rồi lấy `Duration#toDays` là tặng khách một đêm.

::::deep[Vì sao nightsBuggy thiếu đêm, và quy ước nửa mở]
```java
static long nightsBuggy(LocalDate checkin, LocalDate checkout, ZoneId zone) {
    ZonedDateTime in = checkin.atTime(14, 0).atZone(zone);
    ZonedDateTime out = checkout.atTime(12, 0).atZone(zone);
    return Duration.between(in, out).toDays();
}
```

Output thật ở Los Angeles: 09/03 → 12/03/2024 cho `nights = 3`, `nightsBuggy = 2`; 09/06 → 10/06 (một đêm) cho `nightsBuggy = 0`. Khoảng 14:00 → 12:00 luôn thiếu 2 tiếng so với số ngày tròn, và ngày đổi giờ (10/03/2024 ở LA) chỉ có 23 tiếng. `toDays()` cắt phần lẻ.

Một chi tiết nữa từ code mẫu: truy vấn lịch trống dùng `date BETWEEN checkin AND checkout - 1`. Quy ước **nửa mở** `[checkin, checkout)` (đêm check-out không tính) phải nhất quán giữa query, hàm `nights` và giá tiền; ai truyền `checkout` thay vì `checkout - 1` là thừa một đêm. Viết rõ quy ước trong tên hoặc Javadoc, và dùng `checkin.datesUntil(checkout)` (JDK 9+) khi cần liệt kê từng đêm.
::::

## Bài tập

### Bài 1: Đổi giờ Hà Nội sang Tokyo, Paris, California

*Đề:* Cho thời điểm `2023-09-26T07:15:52+07:00` ở Hà Nội, viết thời điểm đó ở Tokyo, Paris và California dạng ISO 8601 có offset.

::::deep[Lời giải Bài 1: dùng zone id thay cho offset cố định]
Một ví dụ hay gặp dùng offset cố định (Tokyo +09, Paris +01, California −08) và ra Paris `01:15:52+01:00`, California `2023-09-25T16:15:52-08:00`. Cuối tháng 9, Paris và California **đang ở giờ mùa hè**, nên hai kết quả đó sai một tiếng. Dùng zone id:

```java
Instant instant = OffsetDateTime.parse("2023-09-26T07:15:52+07:00").toInstant();
for (String zone : List.of("Asia/Tokyo", "Europe/Paris", "America/Los_Angeles")) {
    System.out.println(zone + " -> " + instant.atZone(ZoneId.of(zone)).toOffsetDateTime());
}
```

Output thật:

```text
Asia/Tokyo -> 2023-09-26T09:15:52+09:00
Europe/Paris -> 2023-09-26T02:15:52+02:00
America/Los_Angeles -> 2023-09-25T17:15:52-07:00
```

California vẫn đang là *ngày hôm trước*. Cùng phép đổi vào tháng 1 thì offset đúng là `+01:00` và `-08:00`. Đó chính là lý do không hard-code offset: offset là kết quả của luật tại một thời điểm, không phải thuộc tính cố định của thành phố.

:::pitfall[Offset cố định cho một thành phố sai nửa năm]{level=junior}
`ZoneOffset.ofHours(1)` cho Paris hay `-08:00` cho California chỉ đúng mùa đông; vào giờ mùa hè (khoảng tháng 3 đến tháng 10/11) lệch một tiếng. Đổi múi bằng zone id IANA (`Europe/Paris`, `America/Los_Angeles`) qua `ZonedDateTime` để `java.time` tự áp luật DST và cả thay đổi luật trong lịch sử. Chỉ dùng offset cố định khi dữ liệu thật sự là offset (ví dụ chuỗi ISO từ client), không phải khi bạn biết tên thành phố.
:::
::::

### Bài 2: Kiểm tra ngày check-in và số đêm có test

*Đề:* Viết hàm kiểm tra ngày check-in không ở quá khứ theo timezone của homestay và hàm tính số đêm, kèm test cho các thời điểm biên.

::::deep[Lời giải Bài 2: test JUnit với Clock.fixed]
Dùng `isPast` và `nights` ở mục 6. Test (JUnit 5, viết gọn):

```java
@Test
void vietnamJustAfterMidnight_yesterdayIsPast() {
    Clock clock = Clock.fixed(Instant.parse("2024-06-09T17:30:00Z"), ZoneOffset.UTC); // 00:30 ngày 10/06 ở VN
    Homestay dalat = new Homestay("Da Lat", ZoneId.of("Asia/Ho_Chi_Minh"));
    assertTrue(isPast(LocalDate.of(2024, 6, 9), dalat, clock));
}

@Test
void losAngelesEvening_todayIsNotPast() {
    Clock clock = Clock.fixed(Instant.parse("2024-06-10T00:30:00Z"), ZoneOffset.UTC); // 17:30 ngày 09/06 ở LA
    Homestay la = new Homestay("Venice Beach", ZoneId.of("America/Los_Angeles"));
    assertFalse(isPast(LocalDate.of(2024, 6, 9), la, clock));
}

@Test
void nightsAcrossDstChange() {
    assertEquals(3, nights(LocalDate.of(2024, 3, 9), LocalDate.of(2024, 3, 12)));
}
```

Các giá trị trên đã được kiểm chứng bằng chương trình chạy thật trên JDK 21 (không dùng JUnit, cùng logic).
::::

### Bài 3: Chuẩn hoá epoch đầu vào

*Đề:* Một API cũ nhận `timestamp` dạng số, client web gửi mili giây, client IoT gửi giây. Viết hàm chuyển về `Instant`.

::::deep[Lời giải Bài 3: đoán đơn vị theo độ lớn]
```java
static Instant fromEpochGuess(long value) {
    // 10^11 giây là năm 5138; 10^11 ms là năm 1973. Nhỏ hơn ngưỡng thì là giây.
    return Math.abs(value) < 100_000_000_000L ? Instant.ofEpochSecond(value) : Instant.ofEpochMilli(value);
}
// fromEpochGuess(1695718262L)    -> 2023-09-26T08:51:02Z
// fromEpochGuess(1695718262342L) -> 2023-09-26T08:51:02.342Z
```

Đây là phương án chữa cháy. Senior sẽ làm thêm: version API mới nhận chuỗi RFC 3339 hoặc field có đơn vị trong tên (`occurredAtMs`), log cảnh báo khi phải đoán, và từ chối giá trị ngoài khoảng hợp lý (ví dụ trước 2000 hoặc sau hiện tại + 1 ngày).
::::

## Ghi nhớ

- [ ] Epoch không có timezone; nhận ra nhầm giây với mili giây qua độ lớn.
- [ ] Phân biệt offset, zone id, viết tắt; lịch hẹn tương lai lưu giờ địa phương + zone id.
- [ ] `plusDays(1)`/`Period` cho lịch, `Duration` cho thời lượng; khác nhau vào ngày đổi giờ.
- [ ] `Instant`, `LocalDate`, `LocalDateTime` + `ZoneId` chọn theo ý nghĩa; inject `Clock`.
- [ ] JVM, DB, container chạy UTC; `ZoneId.of` thay cho `TimeZone.getTimeZone`.
- [ ] "Hôm nay" theo zone của homestay; số đêm tính trên `LocalDate`, khoảng nửa mở.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| epoch | /ˈep.ək/ | mốc thời gian gốc 1970-01-01 UTC | "The value is seconds since the Unix epoch, not milliseconds." |
| time zone | /taɪm zoʊn/ | múi giờ | "We store the property's time zone as an IANA id." |
| offset | /ˈɔːf.set/ | độ lệch so với UTC | "An offset tells you the difference at one instant, not the rules." |
| daylight saving time (DST) | /ˈdeɪ.laɪt ˈseɪ.vɪŋ taɪm/ | giờ mùa hè | "Paris is on daylight saving time in September, so it's plus two." |
| wall-clock time | /wɔːl klɑːk taɪm/ | giờ đồng hồ treo tường, giờ địa phương | "An appointment is a wall-clock time plus a zone id." |
| instant | /ˈɪn.stənt/ | một thời điểm trên trục thời gian | "Payment time is an instant; it's the same everywhere." |
| leap second | /liːp ˈsek.ənd/ | giây nhuận | "Unix time ignores leap seconds; every day has 86,400 seconds." |
| ambiguous | /æmˈbɪɡ.ju.əs/ | mơ hồ, nhiều nghĩa | "CST is ambiguous, so we never parse abbreviations." |
| gap / overlap | /ɡæp/ /ˌoʊ.vərˈlæp/ | khoảng giờ không tồn tại / xảy ra hai lần | "At the spring gap, 2:30 a.m. simply doesn't exist." |
| half-open interval | /hæf ˈoʊ.pən ˈɪn.tər.vəl/ | khoảng nửa mở | "Stays use a half-open interval: check-in inclusive, check-out exclusive." |
| inject a clock | /ɪnˈdʒekt ə klɑːk/ | tiêm đồng hồ (để test) | "We inject a Clock so tests can freeze time at midnight." |
| tz database | /tiː ziː ˈdeɪ.t̬ə.beɪs/ | cơ sở dữ liệu múi giờ IANA | "The JDK ships its own copy of the tz database." |
