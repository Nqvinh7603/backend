---
title: "Ngày giờ trong backend: epoch, UTC, timezone, ISO 8601 và java.time"
description: "6 giờ rưỡi sáng 24/12 ở Đà Nẵng, server vẫn nghĩ hôm nay là 23/12 và bán một đêm đã qua. Ba chỗ hay sai với ngày giờ: hôm nay tính theo đồng hồ nào, epoch là giây hay mili giây, và vì sao cộng một ngày khác cộng 24 giờ."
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
Trước khi chọn kiểu dữ liệu, hỏi giá trị đó là một khoảnh khắc, một ngày trên lịch hay một giờ hẹn ở đâu đó. Server cứ chạy UTC, còn "hôm nay" thì luôn tính theo múi giờ của nơi có khách. Lưu tên vùng như `Europe/Paris`, đừng lưu `+01:00`, vì con số đó đổi theo mùa.
:::

::::sheet
### Epoch tính bằng giây và mili giây
**Epoch** là số giây hoặc mili giây kể từ 1970-01-01T00:00:00Z, giống nhau ở mọi múi giờ. Lỗi hay gặp nhất là nhầm hai đơn vị này.

| Đơn vị | Ví dụ | Ai dùng |
| --- | --- | --- |
| Giây (10 chữ số) | `1695718262` | Unix, JWT `exp` |
| Mili giây (13 chữ số) | `1695718262342` | JS `Date.now()`, Java |

### Offset `+07:00` và zone id `Europe/Paris`
Offset là độ lệch so với UTC tại một thời điểm. **Zone id** kèm theo cả luật đổi giờ mùa hè (DST), nên hãy lưu zone id.

- Paris là `+01:00` mùa đông, `+02:00` mùa hè
- Tên viết tắt như `CST` có nhiều nghĩa, đừng lưu
- Gặp id sai, `ZoneId.of` ném lỗi còn `TimeZone` trả về GMT

### `plusDays(1)` và cộng 24 giờ khi có DST
Nơi có DST có ngày 23 giờ và ngày 25 giờ. `plusDays(1)` giữ nguyên giờ địa phương, còn `Duration.ofHours(24)` cộng đúng 86.400 giây.

```java
ZonedDateTime t = ZonedDateTime.of(
    LocalDateTime.of(2024, 3, 30, 9, 0),
    ZoneId.of("Europe/Paris"));
t.plusDays(1);                 // 09:00 hôm sau
t.plus(Duration.ofHours(24));  // 10:00 hôm sau
```

### Chọn kiểu dữ liệu trong java.time
Chọn kiểu theo ý nghĩa của giá trị, như sơ đồ dưới đây.

```mermaid
flowchart TD
  Q{"Giá trị là gì?"} -->|thời điểm| I["Instant: created_at"]
  Q -->|ngày trên lịch| D["LocalDate: ngày sinh"]
  Q -->|lịch hẹn tương lai| L["LocalDateTime + ZoneId"]
  Q -->|thời lượng| U["Duration / Period"]
```

### Lấy ngày hôm nay với `ZoneId` và `Clock`
Server chạy UTC, còn ngày hôm nay lấy theo `ZoneId` của nơi có khách. Inject **`Clock`** để test được lúc gần nửa đêm.

```java
static boolean isPast(LocalDate checkin,
                      Homestay h, Clock clock) {
  return checkin.isBefore(
      LocalDate.now(clock.withZone(h.zone())));
}
```

### Ghi nhớ
- Ghi đơn vị vào tên field, ví dụ `createdAtMs`, `expiresAtEpochSeconds`.
- API JSON gửi ngày giờ theo RFC 3339, ví dụ `2023-09-25T09:20:52Z`.
- Đếm số đêm bằng `ChronoUnit.DAYS.between` trên hai `LocalDate`.
- Định dạng năm bằng `yyyy`, vì `YYYY` là năm tính theo tuần.
### Điểm phỏng vấn
- Offset khác timezone thế nào? → Offset là độ lệch tại một thời điểm, zone id kèm cả luật đổi giờ.
- `plusDays(1)` khác cộng 24 giờ thế nào? → Vào ngày đổi giờ, chỉ `plusDays` giữ nguyên giờ địa phương.
- Lưu lịch hẹn tương lai thế nào? → Lưu giờ địa phương kèm zone id.
### Lỗi thường gặp
- `LocalDate.now()` không tham số lấy ngày theo múi giờ của server.
- JWT có `exp` bằng mili giây thì gần như không bao giờ hết hạn.
- `TimeZone.getTimeZone("Asia/Hanoi")` không báo id sai, giờ lệch 7 tiếng.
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

Homestay ở Đà Nẵng, server chạy giờ UTC. Lúc 6:30 sáng 24/12, một khách mở app và đặt được phòng cho đêm 23/12, một đêm đã trôi qua. Đoạn kiểm tra đọc qua thì thấy đúng: nếu ngày nhận phòng trước `LocalDate.now()` thì từ chối.

Lúc đó ở UTC mới 23:30 ngày 23. Với server, hôm nay vẫn là 23/12, nên ngày nhận phòng không hề ở quá khứ. Lỗi này chỉ hiện trong khoảng từ nửa đêm tới 7 giờ sáng giờ Việt Nam, nên không ai gặp khi ngồi test ban ngày.

## `LocalDate.now()` lấy ngày theo múi giờ của server

`LocalDate.now()` không có tham số thì lấy múi giờ của máy đang chạy. Trên laptop của bạn là giờ Việt Nam, trên server là UTC, nên hai nơi ra hai kết quả.

Cứ để server, database và container chạy UTC, như vậy log và dữ liệu khớp nhau. Còn chỗ nào cần ngày trên lịch thì truyền rõ múi giờ, ở đây là múi giờ của homestay:

```java
// zone nằm trong dữ liệu của homestay; clock được inject vào
LocalDate today = LocalDate.now(clock.withZone(homestay.zone()));
long nights = ChronoUnit.DAYS.between(checkIn, checkOut);   // hai LocalDate
```

`Clock` ở đây là để test. Trong test bạn truyền vào một `Clock` cố định ở 23:30 UTC, nên chạy test giờ nào cũng tái hiện được lỗi vừa rồi.

Tên múi giờ nên viết bằng `ZoneId.of("Asia/Ho_Chi_Minh")`. Gõ nhầm thành `Asia/Hanoi`, một tên không có thật, thì `ZoneId` ném lỗi ngay. Class cũ `TimeZone` thì không báo lỗi mà trả về GMT, nên giờ bị lệch 7 tiếng.

## Epoch tính bằng giây khác epoch tính bằng mili giây

Cùng tuần đó, có người thấy token đăng nhập không bao giờ hết hạn. Trong code là `exp = System.currentTimeMillis() + 3600_000`, nghĩa là một giờ nữa.

Máy tính giữ một khoảnh khắc bằng một con số: đã bao lâu kể từ 0 giờ ngày 1/1/1970 theo UTC, gọi là epoch. Con số này ở múi giờ nào cũng như nhau, nhưng đơn vị thì mỗi hệ thống dùng một kiểu. Java và JavaScript đếm mili giây, còn JWT và Unix đếm giây. Đưa mili giây vào chỗ cần giây thì ra một năm rất xa, nên token ở trên sống hơn 50.000 năm:

```java
Instant.ofEpochSecond(1695718262342L);   // +55705-03-04T18:39:02Z
```

Nhìn số chữ số là đoán được: thời nay epoch giây có 10 chữ số, mili giây có 13. Mình ghi luôn đơn vị vào tên field, kiểu `expiresAtEpochSeconds`. Còn trong JSON thì gửi chuỗi dạng `2023-09-25T09:20:52Z` (chuẩn RFC 3339), cả người đọc lẫn chương trình đều không phải đoán đơn vị.

## `plusDays(1)` khác cộng 24 giờ vào ngày đổi giờ

Việt Nam không đổi giờ theo mùa nên lỗi này dễ bị bỏ qua, tới khi app có khách ở châu Âu. Ở Paris, một năm có một ngày dài 23 giờ và một ngày dài 25 giờ. Nhắc khách trả phòng lúc 9 giờ sáng hôm sau, vào đúng đêm đổi giờ:

```java
ZoneId paris = ZoneId.of("Europe/Paris");
ZonedDateTime before = ZonedDateTime.of(LocalDateTime.of(2024, 3, 30, 9, 0), paris);
before.plusDays(1);                 // 2024-03-31T09:00+02:00[Europe/Paris]
before.plus(Duration.ofHours(24));  // 2024-03-31T10:00+02:00[Europe/Paris]
```

Lịch hẹn, nhắc việc, "hết hạn cuối ngày mai" thì dùng `plusDays`, vì người dùng tính theo giờ địa phương. Token sống 24 giờ, timeout, giới hạn số lần gọi thì dùng `Duration`.

Đây cũng là lý do đừng lưu `+01:00`. Con số đó chỉ đúng cho Paris vào mùa đông, sang hè là `+02:00`. Tên `Europe/Paris` thì kèm theo cả bộ luật đổi giờ. Luật do chính phủ từng nước quyết và thỉnh thoảng có thay đổi, JDK cập nhật chúng trong các bản vá, nên hãy nâng bản vá JDK đều đặn.

## Chọn `Instant`, `LocalDate` hay giờ địa phương kèm `ZoneId`

Gặp một field ngày giờ mới, mình tự hỏi: khách bay sang nước khác thì ngày giờ hiển thị cho họ có phải đổi theo múi giờ mới không?

```mermaid
flowchart TD
  Q{"Giá trị nghĩa là gì?"} -->|"thời điểm"| I["Instant"]
  Q -->|"ngày trên lịch"| LD["LocalDate"]
  Q -->|"lịch hẹn tương lai"| LZ["Giờ địa phương + ZoneId"]
  LZ -.-> DST["DST: ngày 23 hoặc 25 giờ"]
```

Lúc khách trả tiền là một thời điểm, mỗi nơi hiển thị theo giờ của mình, nên dùng `Instant`. Ngày sinh và ngày nhận phòng là ngày trên lịch, ở đâu cũng đọc như nhau, nên dùng `LocalDate` và đừng gắn giờ vào. Cuộc hẹn 9 giờ sáng tháng sau ở Paris thì lưu giờ địa phương kèm `ZoneId`. Nếu đổi sang UTC ngay từ bây giờ mà sau đó luật đổi giờ thay đổi, cuộc hẹn sẽ bị lệch giờ.

Khi in ngày ra chuỗi, viết `yyyy`. `YYYY` là năm tính theo tuần, đúng gần như cả năm nhưng tới cuối tháng 12 thì in ngày 30/12/2024 thành `2025-12-30`.

[Bài sau](https://steelreed.com/posts/luu-ngay-gio-trong-database-va-json/) nói tiếp cách lưu các kiểu này trong PostgreSQL, MySQL và JSON.

## Bài tập

### Bài 1: Đổi giờ Hà Nội sang Paris và California

Có thời điểm `2023-09-26T07:15:52+07:00`. AI viết `instant.atOffset(ZoneOffset.ofHours(1))` cho Paris và `ofHours(-8)` cho California. Kết quả lệch bao nhiêu, vì sao, và sửa thế nào?

::::deep[Lời giải Bài 1]
Lệch một tiếng ở cả hai nơi. Cuối tháng 9, Paris và California vẫn đang theo giờ mùa hè. Dùng tên vùng thì khỏi phải nhớ:

```java
Instant instant = OffsetDateTime.parse("2023-09-26T07:15:52+07:00").toInstant();
instant.atZone(ZoneId.of("Europe/Paris")).toOffsetDateTime();        // 2023-09-26T02:15:52+02:00
instant.atZone(ZoneId.of("America/Los_Angeles")).toOffsetDateTime(); // 2023-09-25T17:15:52-07:00
```

Để ý thêm là ở California vẫn còn ngày hôm trước.
::::

### Bài 2: Sửa code kiểm tra ngày nhận phòng và đếm số đêm

AI viết đoạn này cho homestay ở Đà Nẵng và ghi "đã test". Server chạy UTC, `zone` là `ZoneId` của homestay. Có hai lỗi, một lỗi bạn đã gặp ở đầu bài. Tìm cả hai và viết test cho từng lỗi.

```java
if (req.checkIn().isBefore(LocalDate.now())) throw new InvalidDatesException();
long nights = Duration.between(req.checkIn().atStartOfDay(zone), req.checkOut().atStartOfDay(zone)).toHours() / 24;
```

::::deep[Lời giải Bài 2]
Lỗi đầu là `LocalDate.now()` lấy ngày của server. Test với `Clock.fixed(Instant.parse("2026-12-23T23:30:00Z"), ZoneOffset.UTC)`, tức 6:30 sáng 24/12 ở Việt Nam: nhận phòng 23/12 phải bị từ chối, 24/12 thì được. Với homestay ở múi giờ sau UTC, ví dụ ở Mỹ, lỗi xảy ra theo chiều ngược lại: khách nhận phòng đúng ngày hôm nay bị từ chối.

Lỗi thứ hai là đếm đêm bằng giờ. Ở Đà Nẵng nó luôn đúng nên test không bắt được. Mở thêm một chỗ ở Paris, khách ở từ 30/3/2024 tới 1/4/2024 là hai đêm, nhưng giữa đó có ngày 23 giờ, tổng 47 giờ, chia 24 ra 1. Khách trả tiền một đêm. Dùng `ChronoUnit.DAYS.between(checkIn, checkOut)`.
::::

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
