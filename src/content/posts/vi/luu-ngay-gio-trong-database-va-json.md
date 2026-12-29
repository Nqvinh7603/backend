---
title: "Lưu ngày giờ trong PostgreSQL, MySQL và JSON: timestamptz, DATETIME, Jackson và các bẫy"
description: "Báo cáo doanh thu ngày 10/06 chạy từ app ra một số, chạy từ máy bạn ra số khác. Từ đó đi qua cách chọn cột ngày giờ trong PostgreSQL và MySQL, chỗ giá trị bị làm tròn, lịch hẹn năm sau, và cách gửi ngày giờ qua JSON."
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
Lúc tạo đơn hay lúc trả tiền là một thời điểm, giống nhau ở mọi nơi, nên lưu theo UTC: `timestamptz` ở PostgreSQL, `DATETIME(6)` ở MySQL. Lịch hẹn trong tương lai thì lưu giờ người dùng đã chọn kèm tên múi giờ. Cắt phần lẻ của giây trước khi ghi, và gửi qua JSON bằng chuỗi có chữ `Z`.
:::

::::sheet
### Phân biệt thời điểm và giờ đồng hồ
**Thời điểm** như `created_at` giống nhau ở mọi nơi. **Giờ đồng hồ** như "họp 9:00 ở Paris" gắn với một nơi. Nhiều lỗi ngày giờ do lưu nhầm hai loại này.

| Dữ liệu | PostgreSQL | Java |
| --- | --- | --- |
| `created_at`, `paid_at` | `timestamptz` | `Instant` |
| Ngày sinh, ngày check-in | `date` | `LocalDate` |
| Lịch hẹn tương lai | `timestamp` + tên múi giờ | `LocalDateTime` + `ZoneId` |

### timestamptz và timestamp trong PostgreSQL
`timestamptz` không lưu múi giờ. Nó đổi về UTC lúc ghi và hiển thị theo múi giờ của session lúc đọc. `timestamp` bỏ offset mà không báo lỗi.

```sql
INSERT INTO ev VALUES (1,
  '2023-09-25T16:20:52.123456789+07:00',
  '2023-09-25T16:20:52+07:00');
-- at_tz:    2023-09-25 09:20:52.123457+00
-- at_local: 2023-09-25 16:20:52  (mất +07)
```

### TIMESTAMP và DATETIME trong MySQL
`TIMESTAMP` lưu UTC và tự đổi theo session, nhưng chỉ tới năm 2038. Hệ thống mới nên dùng `DATETIME(6)` và quy ước mọi giá trị là UTC.

- Cả hai mặc định giữ 0 chữ số lẻ và làm tròn, nên `.6` thành giây sau.
- Vì vậy test lưu rồi đọc lại lúc xanh lúc đỏ.
- Hãy khai báo `DATETIME(6)` và gọi `truncatedTo(MICROS)` trước khi ghi.
- Connector/J cần `connectionTimeZone=UTC` và `forceConnectionTimeZoneToSession=true`.

### Lưu lịch hẹn tương lai kèm tên múi giờ
Lưu giờ người dùng chọn kèm tên múi giờ `Europe/Paris`. Chỉ lưu `Instant` tính sẵn thì giờ hẹn sẽ sai khi luật múi giờ đổi.

```mermaid
flowchart TD
  A["User chọn 9:00, Europe/Paris"] --> B["Lưu local_start + time_zone"]
  B --> C["Tính sẵn start_at timestamptz"]
  C --> D["Index, job nhắc lịch"]
  E["Cập nhật tzdata"] --> F["Job tính lại start_at"]
  F --> C
```

### Ngày giờ trong JSON với Jackson
Thời điểm gửi dạng chuỗi **RFC 3339** có `Z`, ngày lịch gửi dạng `"2023-10-01"`. Spring Boot 4 (Jackson 3) mặc định làm vậy, còn `ObjectMapper` tự tạo của **Jackson 2** thì không.

| Cấu hình | Kết quả |
| --- | --- |
| `new ObjectMapper()` | Báo lỗi `Instant` not supported |
| thêm `JavaTimeModule` | `1695633652.342000000`, `[2023,10,1]` |
| thêm module và tắt `WRITE_DATES_AS_TIMESTAMPS` | `"2023-09-25T09:20:52.342Z"` |

### Ghi nhớ
- JVM, Hibernate, driver và JSON đều dùng UTC.
- Cột `*_at` ở PostgreSQL luôn là `timestamptz`.
- Với lịch tương lai, giờ đồng hồ và tên múi giờ là dữ liệu gốc.
- Lọc ngày bằng `>=` đầu ngày và `<` đầu ngày sau, có offset, không dùng `::date`.
### Điểm phỏng vấn
- `timestamptz` có lưu múi giờ không? → Không, nó lưu UTC, tên múi giờ để cột riêng.
- MySQL `TIMESTAMP` khác `DATETIME` thế nào? → `TIMESTAMP` đổi theo session và chỉ tới năm 2038.
- Vì sao `LocalDate` ra `[2023,10,1]`? → Mapper tự tạo chưa tắt `WRITE_DATES_AS_TIMESTAMPS`.
### Lỗi thường gặp
- Dùng `java.sql.Timestamp`, làm giờ bị đổi theo múi giờ mặc định của JVM.
- Viết `AT TIME ZONE '+07:00'` trong PostgreSQL, vì nó nghĩa là UTC−7.
- Dùng `new Date("2023-09-25")` cho ngày lịch, người ở Mỹ sẽ thấy ngày 24.
::::

Kế toán hỏi doanh thu ngày 10/06. App trả một con số. Bạn mở DBeaver trên máy mình, chạy đúng câu SQL đó, ra con số khác. Dữ liệu không đổi, câu lệnh cũng không:

```sql
WHERE created_at::date = '2024-06-10'
```

App chạy ở UTC, máy bạn ở giờ Việt Nam. `::date` cắt ngày theo múi giờ của kết nối đang chạy, nên "ngày 10" của hai bên lệch nhau 7 tiếng. Đơn lúc 6 giờ sáng ngày 10 ở Việt Nam, với app vẫn là ngày 9.

Ghi rõ múi giờ của ngày cần lọc thì hai bên ra cùng một con số:

```sql
WHERE created_at >= '2024-06-10T00:00+07:00'
  AND created_at <  '2024-06-11T00:00+07:00'
```

Viết như vậy còn dùng được index trên `created_at`, câu cũ thì không.

## Chọn timestamptz, TIMESTAMP hay DATETIME để lưu thời điểm

`timestamptz` là tên viết tắt của `timestamp with time zone`. Cái tên này làm nhiều người tưởng PostgreSQL lưu cả `+07`. Nó dùng `+07` để đổi sang UTC lúc ghi, rồi bỏ đi. Lúc đọc, nó đổi từ UTC sang múi giờ của kết nối. Lưu như vậy là đủ cho những gì đã xảy ra: đơn được tạo lúc nào, tiền về lúc nào. Mọi cột tên `*_at` mình đều dùng kiểu này, bên Java là `Instant`.

Kiểu `timestamp` trơn thì nguy hiểm hơn. Bạn gửi `16:20+07:00`, nó bỏ `+07:00` mà không báo lỗi, rồi lưu `16:20`. Service khác gửi `09:20Z` cho cùng thời điểm đó thì nó lưu `09:20`. Về sau không ai phân biệt được dòng nào theo múi giờ nào.

MySQL có hai kiểu tên gần giống nhưng nghĩa khác. `TIMESTAMP` của nó lưu UTC và tự đổi theo kết nối, nhưng chỉ tới ngày 19/01/2038, một hợp đồng 15 năm là đã vượt. `DATETIME` lưu nguyên giá trị bạn đưa. Hệ thống mới mình dùng `DATETIME(6)`, quy ước mọi giá trị là UTC, và ép driver theo quy ước đó bằng `connectionTimeZone=UTC` cùng `forceConnectionTimeZoneToSession=true`.

Ngày sinh hay ngày hết hạn hợp đồng thì dùng `date`. Đó là ngày trên lịch, không gắn với giờ nào, nên đổi múi giờ cho nó có thể làm lệch sang ngày khác.

## Cắt phần lẻ của giây trước khi lưu Instant

Số 6 trong `DATETIME(6)` là số chữ số lẻ của giây. Nếu chỉ viết `DATETIME` thì MySQL giữ 0 chữ số, và nó làm tròn: `09:20:52.6` thành `09:20:53`. PostgreSQL giữ tới micro giây, phần nano cũng bị làm tròn.

`Instant.now()` của Java lại có thể mang cả nano giây, tuỳ máy. Trên máy Mac nó dừng ở micro giây nên test lưu rồi đọc lại thường xanh, lên CI chạy Linux có thêm nano là đỏ. Cắt trước khi ghi thì hai bên khớp nhau:

```java
// Mọi tầng nói UTC: JVM, hibernate.jdbc.time_zone=UTC, Connector/J connectionTimeZone=UTC
Instant createdAt = Instant.now(clock).truncatedTo(ChronoUnit.MICROS);  // khớp timestamptz, DATETIME(6)

ps.setObject(1, createdAt.atOffset(ZoneOffset.UTC));                    // JDBC 4.2 không bắt buộc Instant
Instant read = rs.getObject("created_at", OffsetDateTime.class).toInstant();
```

## Lưu lịch hẹn tương lai kèm tên múi giờ

Khách đặt lịch 9 giờ sáng ngày 1/7/2027 tại Paris. Theo luật giờ hiện nay, đó là 7 giờ UTC, và bạn định lưu luôn số đó. Nhưng nếu trước ngày hẹn Pháp bỏ giờ mùa hè, 7 giờ UTC sẽ thành 8 giờ sáng ở Paris. Khách vẫn tới lúc 9 giờ, còn hệ thống đã nhắc sớm một tiếng.

Điều khách muốn là "9 giờ ở Paris", nên lưu đúng như vậy: giờ trên đồng hồ, cộng tên múi giờ.

```java
record Appointment(LocalDateTime localStart, ZoneId zone) {
    Instant startInstant() { return localStart.atZone(zone).toInstant(); }
}
// new Appointment(LocalDateTime.of(2027, 7, 1, 9, 0), ZoneId.of("Europe/Paris")).startInstant()
// 2027-07-01T07:00:00Z (theo tzdata hiện tại)
```

Trong PostgreSQL là một cột `timestamp` và một cột `text`. Cần tìm nhanh "lịch trong một giờ tới" thì thêm cột `timestamptz` tính sẵn, và tính lại khi luật giờ thay đổi. Lưu tên `Europe/Paris`, đừng lưu `+02:00`, vì mùa đông Paris dùng `+01:00`. Trong PostgreSQL còn có bẫy riêng: `AT TIME ZONE '+07:00'` lại nghĩa là UTC trừ 7.

## Gửi ngày giờ qua JSON với Jackson

Thời điểm thì gửi chuỗi RFC 3339 có `Z`, như `"2023-09-25T09:20:52.342Z"`. Ngày lịch thì gửi `"2023-10-01"`. Từ Spring Boot 4 (Jackson 3), bạn không cấu hình gì cũng ra như vậy.

Dự án còn Jackson 2 thì để ý những chỗ tự viết `new ObjectMapper()`. Mapper đó không biết `Instant` là gì và ném `InvalidDefinitionException`. Thêm `JavaTimeModule` thì hết lỗi nhưng `Instant` ra dạng số, `LocalDate` ra `[2023,10,1]`, tới khi bạn tắt `WRITE_DATES_AS_TIMESTAMPS`. Cách gọn nhất là inject `ObjectMapper` mà Spring Boot đã cấu hình sẵn.

Phía trình duyệt cũng có một cái bẫy với ngày lịch. `new Date("2023-09-25")` được hiểu là nửa đêm UTC, người ở Mỹ sẽ thấy ngày 24. Với ngày sinh, cứ giữ nó là chuỗi.

## Bài tập

### Bài 1: Test đọc lại created_at bị lệch một giây

Cột `created_at` là `DATETIME` của MySQL. Test lưu `Instant.now()`, đọc lại, rồi so với giá trị ban đầu đã `truncatedTo(ChronoUnit.SECONDS)`. Khoảng một nửa số lần chạy bị đỏ, lệch đúng một giây. AI đề xuất cho test chạy lại khi đỏ. Vì sao lại là một nửa, và bạn sửa thế nào?

::::deep[Lời giải Bài 1]
Test thì cắt bỏ phần lẻ, còn MySQL làm tròn. Phần lẻ dưới nửa giây thì hai bên ra như nhau. Từ nửa giây trở lên, MySQL đẩy sang giây sau. `Instant.now()` rơi vào nửa nào là ngẫu nhiên, nên đỏ khoảng một nửa.

Đổi cột thành `DATETIME(6)`, cắt `truncatedTo(ChronoUnit.MICROS)` trước khi lưu, và dùng `Clock.fixed` trong test để giá trị không đổi giữa các lần chạy.

Cho chạy lại thì test xanh nhưng lỗi vẫn còn trên production. Phân trang theo `created_at` có thể sót dòng, optimistic lock theo `updated_at` thì báo xung đột dù không ai sửa.
::::

### Bài 2: Chọn kiểu cột ngày giờ trong PostgreSQL

Chọn kiểu cột PostgreSQL cho: lúc tạo đơn, ngày sinh, lịch khám năm sau ở Singapore, ngày hết hạn của hợp đồng 30 năm. Nếu là MySQL thì cái cuối cần tránh gì?

::::deep[Lời giải Bài 2]
Lúc tạo đơn là `timestamptz`. Ngày sinh là `date`.

Lịch khám là `timestamp` kèm cột `time_zone` chứa `Asia/Singapore`. Cần index để nhắc lịch thì thêm một cột `timestamptz` tính sẵn. Singapore lâu rồi không đổi giờ, nhưng bảng này sớm muộn cũng có lịch ở nơi khác.

Ngày hết hạn là `date`. Trên MySQL dùng `DATE`, tránh `TIMESTAMP` vì 30 năm nữa đã qua 2038.
::::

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
