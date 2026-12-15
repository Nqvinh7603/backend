---
title: "Ngày giờ trong backend: epoch, UTC, timezone, ISO 8601 và java.time"
description: "Máy tính lưu thời gian thế nào (epoch giây và mili giây, Y2038), UTC khác GMT ra sao, ISO 8601 / RFC 3339 / RFC 1123, vì sao phải dùng zone id IANA chứ không dùng offset cố định (DST), chọn đúng kiểu trong java.time, timezone của JVM, và case study tính số đêm và 'hôm nay' sai khi đặt phòng."
date: 2026-11-18
area: java-core
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [timezone, java-time, iso-8601, dst, epoch]
---

> Cụm bài **Ngày giờ trong backend**: **1. Epoch, timezone và java.time** · [2. Lưu trong DB và JSON](/posts/luu-ngay-gio-trong-database-va-json)

:::summary
```mermaid
flowchart TD
  Q{"Giá trị nghĩa là gì?"} -->|"thời điểm"| I["Instant"]
  Q -->|"ngày trên lịch"| LD["LocalDate"]
  Q -->|"lịch hẹn tương lai"| LZ["Giờ địa phương + ZoneId"]
  LZ -.-> DST["DST: ngày 23 hoặc 25 giờ"]
```

- Epoch là một con số, không có timezone. Ghi rõ đơn vị: JS/Java dùng mili giây, Unix/JWT dùng giây.
- Offset (`+07:00`) chỉ là độ lệch tại một thời điểm; zone id IANA (`Europe/Paris`) mới mang luật DST.
- Có DST thì một ngày dài 23 hoặc 25 giờ: `plusDays(1)` khác `plus(Duration.ofHours(24))`.
- `Instant` cho thời điểm, `LocalDate` cho ngày trên lịch, giờ địa phương + `ZoneId` cho lịch hẹn tương lai.
- JVM, DB, container chạy UTC; "hôm nay" tính bằng `ZoneId` tường minh; inject `Clock`.

**Đọc tiếp nếu:** service của bạn tính "hôm nay", số đêm, hạn token, hoặc nhận ngày giờ từ client ở nhiều múi giờ.
:::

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

::::lab
**Nhiệm vụ:** Tính ngày đến hạn các kỳ trả góp của MiniWallet (Phase 6, `bnpl-service`) theo lịch Việt Nam: mua lúc 01:00 sáng 31/01 giờ Việt Nam thì kỳ 1 là 28/02, kỳ 2 là 31/03.

**Tự viết:** `Installments.dueDates`, đổi `purchasedAt` thành ngày mua, test · **Được nhờ agent:** bean `Clock`, migration.

1. Thêm bean `Clock` với zone `Asia/Ho_Chi_Minh`; code không gọi `LocalDate.now()` không có clock.
2. Lưu `purchased_at` kiểu `timestamptz` (một instant) và `due_date` kiểu `date` (một ngày trên lịch Việt Nam).
3. Đổi instant thành ngày mua: `LocalDate.ofInstant(purchasedAt, clock.getZone())`.
4. Viết `dueDates(purchaseDate, n)`: kỳ k là `purchaseDate.plusMonths(k)`, luôn cộng từ ngày mua gốc.
5. Gọi `POST /purchases` với `purchasedAt` là `2026-01-30T18:00:00Z`, 3 kỳ; in ngày mua và ba ngày đến hạn.

### Kết quả phải thấy
```text
purchasedAt 2026-01-30T18:00:00Z = 2026-01-31T01:00+07:00[Asia/Ho_Chi_Minh] -> purchase date 2026-01-31
due dates = [2026-02-28, 2026-03-31, 2026-04-30]
```

### Thử phá
Đổi bước 3 sang `ZoneOffset.UTC`: ngày mua thành 30/01, kỳ 2 thành 30/03 thay vì 31/03. Đổi bước 4 sang cộng dồn (`due = due.plusMonths(1)`): ra `[2026-02-28, 2026-03-28, 2026-04-28]`, từ kỳ 2 khách bị thu sớm 2–3 ngày.

### Agent hỏi lại bạn
- Server chạy UTC, job thu tiền chạy 00:05 giờ Việt Nam: lúc đó là mấy giờ UTC, "hôm nay" là ngày nào?
- Vì sao `due_date` nên là `date` mà không phải `timestamptz`?
- Khách ở Nhật mua: ngày đến hạn theo lịch nào, cần lưu thêm gì?
::::

## 1. Vấn đề

Server chạy UTC, homestay ở Đà Nẵng. Lúc 6:30 sáng 24/12 giờ Việt Nam, `LocalDate.now()` trên server vẫn là 23/12, nên API nhận check-in ngày 23/12: một đêm đã qua, phòng bị bán cho đêm không ai ở được. Cùng tuần, một JWT có `exp = System.currentTimeMillis() + 3600_000` "hết hạn" sau hàng chục nghìn năm, vì `exp` tính bằng **giây**.

## 2. Ý chính

Máy tính lưu thời gian là **số giây (hoặc mili giây) kể từ 1970-01-01T00:00:00Z**, giống nhau ở mọi nơi. Timezone chỉ là cách mỗi nơi đọc con số đó. **Offset** (`+01:00`) là độ lệch tại một thời điểm; **zone id IANA** (`Europe/Paris`) là luật, gồm cả giờ mùa hè (DST): Paris `+01:00` mùa đông, `+02:00` mùa hè. Viết tắt (`CST`, `IST`) mơ hồ, đừng lưu.

| Kiểu `java.time` | Ý nghĩa | Ví dụ dữ liệu |
| --- | --- | --- |
| `Instant` | điểm trên trục thời gian (UTC) | `created_at`, thanh toán, log |
| `OffsetDateTime` | Instant + offset | từ API kèm offset, JDBC cho `timestamptz` |
| `LocalDate` | ngày trên lịch | ngày sinh, check-in |
| `LocalDateTime` + `ZoneId` | giờ đồng hồ ở một vùng | giờ hẹn tương lai |
| `Duration` / `Period` | thời lượng / khoảng theo lịch | timeout 30 giây / gia hạn 1 tháng |

### 2.1 Cộng một ngày bằng gì?

| Cách cộng | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `plusDays(1)`, `Period` | lịch hẹn, nhắc việc, "hết hạn cuối ngày mai" | TTL, timeout |
| `plus(Duration.ofHours(24))` | TTL, token 24 giờ, rate limit | giờ đồng hồ phải giữ nguyên qua DST |

API JSON dùng **RFC 3339** (`2023-09-25T09:20:52.342Z`); định dạng kiểu Việt Nam chỉ để hiển thị.

## 3. Trong Java

```java
ZoneId paris = ZoneId.of("Europe/Paris");
ZonedDateTime before = ZonedDateTime.of(LocalDateTime.of(2024, 3, 30, 9, 0), paris);
before.plusDays(1);                 // 2024-03-31T09:00+02:00[Europe/Paris]
before.plus(Duration.ofHours(24));  // 2024-03-31T10:00+02:00[Europe/Paris]

Instant.ofEpochSecond(1695718262342L);   // +55705-03-04T18:39:02Z (ms đọc thành giây)

// "Hôm nay" của homestay, không phải của server; Clock inject để test được giờ biên
LocalDate today = LocalDate.now(clock.withZone(homestay.zone()));
long nights = ChronoUnit.DAYS.between(checkIn, checkOut);   // LocalDate: không bị DST làm lệch

ZoneId.of("Asia/Hanoi");                 // ZoneRulesException: id sai, báo ngay
TimeZone.getTimeZone("Asia/Hanoi");      // im lặng trả GMT
DateTimeFormatter.ofPattern("YYYY-MM-dd").format(LocalDate.of(2024, 12, 30)); // 2025-12-30
```

`YYYY` là week-based year; dùng `yyyy` hoặc `ISO_OFFSET_DATE_TIME`. Ngôn ngữ khác: JavaScript `Date.now()` là mili giây, Python `time.time()` là giây; Go `time.LoadLocation("Europe/Paris")`.

::::deep[Gap, overlap, Y2038 và timezone của JVM]
- **Gap**: 02:30 ngày 31/03/2024 ở Paris không tồn tại; `ZonedDateTime.of` dời sang 03:30. **Overlap**: 02:30 ngày 27/10/2024 xảy ra hai lần; chọn bằng `withEarlierOffsetAtOverlap()` hoặc `withLaterOffsetAtOverlap()`.
- **Y2038**: epoch giây kiểu 32 bit có dấu tràn lúc 2038-01-19T03:14:07Z. Cột `INT` lưu epoch, hay MySQL `TIMESTAMP`, có giới hạn này.
- `OffsetDateTime.equals` so cả offset; so thời điểm dùng `isEqual`.
- JVM lấy timezone mặc định từ `-Duser.timezone`, biến `TZ` hoặc OS. Đặt UTC cho JVM, DB session và container, rồi truyền `ZoneId` tường minh ở mọi phép tính theo lịch.
- Luật timezone do chính phủ đổi; cập nhật JDK (tzdata) đều đặn.
::::

## 4. Làm việc với AI

**Giao cho AI:** test qua ngày chuyển giờ của `Europe/Paris` và `America/Los_Angeles`, bảng ánh xạ field sang kiểu `java.time`, normalize epoch đầu vào.

**Tự kiểm trong code AI viết:**

- [ ] Không có `LocalDate.now()`, `LocalDateTime.now()` không tham số; có `Clock` inject.
- [ ] Field epoch ghi đơn vị trong tên (`expiresAtEpochSeconds`, `createdAtMs`) hoặc dùng `Instant`.
- [ ] Lưu zone id IANA, không lưu offset cố định hay viết tắt.
- [ ] TTL dùng `Duration`; lịch hẹn dùng `Period`/`plusDays`.
- [ ] Pattern format dùng `yyyy`, `dd`, không `YYYY`, `DD`.

## 5. Bài tập

### Bài 1: Đổi giờ Hà Nội sang Paris, California

Cho thời điểm `2023-09-26T07:15:52+07:00`. AI viết `instant.atOffset(ZoneOffset.ofHours(1))` cho Paris và `ofHours(-8)` cho California. Kết quả đúng không? Sửa.

::::deep[Lời giải Bài 1]
Sai một tiếng: cuối tháng 9, Paris và California **đang ở giờ mùa hè**. Dùng zone id:

```java
Instant instant = OffsetDateTime.parse("2023-09-26T07:15:52+07:00").toInstant();
instant.atZone(ZoneId.of("Europe/Paris")).toOffsetDateTime();        // 2023-09-26T02:15:52+02:00
instant.atZone(ZoneId.of("America/Los_Angeles")).toOffsetDateTime(); // 2023-09-25T17:15:52-07:00
```

California vẫn là ngày hôm trước. Offset là kết quả của luật tại một thời điểm, không phải thuộc tính cố định của thành phố.
::::

### Bài 2: Duyệt kiểm tra ngày check-in

AI viết đoạn dưới cho homestay ở Đà Nẵng, ghi "đã test". Server chạy UTC, `zone` là `ZoneId` của homestay. Tìm hai lỗi, nêu test chứng minh, sửa.

```java
if (req.checkIn().isBefore(LocalDate.now())) throw new InvalidDatesException();
long nights = Duration.between(req.checkIn().atStartOfDay(zone), req.checkOut().atStartOfDay(zone)).toHours() / 24;
```

::::deep[Lời giải Bài 2]
- `LocalDate.now()` lấy ngày của server (UTC): từ 0h tới 7h sáng giờ Việt Nam, "hôm nay" của server vẫn là hôm qua, nên nhận check-in ngày đã qua; ở múi giờ đi sau UTC thì ngược lại, từ chối oan ngày hôm nay. Sửa: `LocalDate.now(clock.withZone(homestay.zone()))`.
- Số đêm qua `Duration` và giờ: với homestay ở vùng có DST, ngày 23 giờ làm `/ 24` ra thiếu một đêm. Sửa: `ChronoUnit.DAYS.between(checkIn, checkOut)` trên `LocalDate`.
- Test: `Clock.fixed(Instant.parse("2026-12-23T23:30:00Z"), UTC)` (6:30 sáng 24/12 ở Việt Nam), check-in 23/12 phải bị từ chối, 24/12 hợp lệ; homestay `Europe/Paris` từ 30/3/2024 tới 1/4/2024 (có ngày 23 giờ) phải ra 2 đêm.
::::

## Tóm tắt

- Epoch không có timezone; ghi rõ giây hay mili giây.
- Lưu zone id IANA; offset chỉ đúng tại một thời điểm.
- Có DST thì một ngày dài 23 hoặc 25 giờ: `Period` cho lịch, `Duration` cho TTL.
- Chọn kiểu theo ý nghĩa: `Instant`, `LocalDate`, giờ địa phương + `ZoneId`.
- Server chạy UTC; "hôm nay" tính theo `ZoneId` của nghiệp vụ, qua `Clock` inject.

Đọc thêm: [Lưu ngày giờ trong database và JSON](/posts/luu-ngay-gio-trong-database-va-json).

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
