---
title: "Case study data modeling: đa ngôn ngữ, sắp xếp, lịch phòng, lịch hẹn, tag và báo cáo"
description: "Làm một app cho thuê homestay và đi qua sáu màn hình của nó: tên phòng hai thứ tiếng, kéo ảnh, lịch trống, lịch họp lặp với đồng nghiệp ở Berlin, tag và số lượt xem. Màn nào cũng có một cách lưu trông ổn cho tới ngày nó hỏng."
date: 2026-11-18
area: database
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [data-modeling, i18n-schema, fractional-indexing, availability-calendar, recurring-events, approximate-count]
---

> Cụm bài **Data modeling**: [1. Quy trình data modeling](/posts/quy-trinh-data-modeling-va-table-template) · [2. Cột JSON, DDL online, kiểu dữ liệu và view](/posts/json-ddl-online-kieu-du-lieu-va-view) · **3. Case study đa ngôn ngữ, sắp xếp, lịch và báo cáo**

:::summary
Với mỗi màn hình, hỏi câu truy vấn nào chạy nhiều nhất và điều gì không được phép sai, rồi chọn cách lưu theo hai câu trả lời đó. Đặt nhiều đêm thì phải đếm số dòng vừa sửa, lịch lặp thì lưu giờ địa phương kèm tên múi giờ, còn vị trí kéo thả thì đừng trông vào số thực. Trường JSON nào bắt đầu được lọc trong `WHERE` thì nên thành cột.
:::

::::sheet
### Lưu nội dung đa ngôn ngữ
Cột JSON đủ dùng khi bản dịch chỉ để hiển thị. Khi cần duyệt và biết bản nào đã cũ thì dùng **bảng dịch** riêng.

| Cách lưu | Phù hợp khi |
| --- | --- |
| Cột JSON + `CHECK (title ? 'en')` | Ít trường, chủ yếu hiển thị |
| Bảng dịch `(entity, locale, field)` | Có người duyệt, cần trạng thái và ngày sửa |
| Mỗi ngôn ngữ một cột | Ít ngôn ngữ và không đổi |

### Lưu thứ tự kéo thả
Đánh số 1000, 2000, 3000 thì ảnh chèn giữa nhận số 1500 và chỉ một dòng bị ghi. Hết chỗ chèn thì đánh số lại cả danh sách.

- Giữa 1000 và 1001, `double` chỉ chia đôi được 43 lần
- **Fractional indexing** dùng khoá chuỗi, luôn chèn được nhưng dài dần
- Khoá chuỗi cần `COLLATE "C"` để so từng byte
- Linked list phải ghi 2–3 dòng và đọc đệ quy

### Đặt homestay nhiều đêm
Mỗi homestay mỗi ngày là một dòng. Chạy một câu **UPDATE có điều kiện** rồi so số dòng với số đêm.

```sql
UPDATE homestay_availability
SET status = 'BOOKED', booking_id = 101
WHERE homestay_id = 42
  AND stay_date >= '2026-12-24'
  AND stay_date <  '2026-12-27'
  AND status = 'OPEN';
-- phải đúng 3 dòng, không thì ROLLBACK
```

### Lưu lịch hẹn lặp lại
Lưu giờ địa phương, tên múi giờ IANA và quy tắc lặp **RRULE**. Cộng ngày theo giờ địa phương trước rồi mới đổi sang UTC.

```mermaid
flowchart TD
  A["9:00 thứ Hai, Europe/Berlin, FREQ=WEEKLY"] --> B{"Cộng 7 ngày vào đâu?"}
  B -->|"vào UTC"| C["Sau DST lệch sang 10:00"]
  B -->|"vào giờ địa phương"| D["Luôn 9:00 ở Berlin"]
```

### Lưu tag và đếm lượt xem
Tag lưu ở bảng nối có khoá ngoại. Dashboard đọc bảng cộng sẵn theo phút thay vì chạy `count(*)`.

| Thao tác | Thời gian đo được |
| --- | --- |
| Đổi tên tag: cột mảng / bảng nối | 297 ms / 2 ms |
| Tổng lượt xem: `count(*)` / bảng theo phút | 180–270 ms / 1,2 ms |
| Số người xem: `count(DISTINCT user_id)` | 384 ms |

### Ghi nhớ
- Bản dịch luôn phải có ngôn ngữ dự phòng.
- Job tổng hợp tính lại 5 phút gần nhất rồi ghi đè.
- Tag lưu bằng mảng và GIN đọc nhanh nhưng không có khoá ngoại.
- Trường JSON được lọc trong `WHERE` thì nên tách thành cột.
### Điểm phỏng vấn
- Kéo thả mà hết số ở giữa thì làm gì? → Đánh số lại cả danh sách, hoặc dùng khoá chuỗi.
- Đặt nhiều đêm sao cho an toàn? → Dùng UPDATE có điều kiện, số dòng khác số đêm thì rollback.
- Lịch lặp cần lưu gì? → Giờ địa phương, tên múi giờ IANA và RRULE.
### Lỗi thường gặp
- Đổi vị trí sang `double` và nghĩ rằng chia đôi được mãi.
- Chỉ test lịch lặp ở Việt Nam, nơi không có giờ mùa hè.
- Dùng HyperLogLog, vốn đếm số người khác nhau, để tính tổng lượt xem.
::::

Bạn nhận một app cho thuê homestay với danh sách việc có vẻ nhỏ: tên phòng hiện tiếng Việt và tiếng Anh, chủ nhà kéo ảnh để sắp lại, khách xem phòng trống, team họp đều mỗi tuần, phòng gắn tag, và một dashboard lượt xem. Màn nào cũng có một lỗi thiết kế hay gặp, nên mình đi lần lượt.

## Lưu bản dịch bằng cột JSON và lưu tag bằng bảng nối

Trang chi tiết đọc tên phòng bằng một ngôn ngữ, thiếu thì lấy tiếng Anh. Tên và mô tả luôn được đọc cùng nhau, không ai lọc theo chúng, nên một cột JSON `{"vi": ..., "en": ...}` là đủ. Nhớ bắt buộc phải có ngôn ngữ dự phòng, bằng `CHECK (title ? 'en')`.

Khi có người dịch riêng và người duyệt, bạn sẽ cần biết bản tiếng Anh dịch từ bản tiếng Việt nào và đã cũ chưa. Cột JSON này không có chỗ ghi các thông tin đó. Lúc ấy chuyển sang bảng dịch, mỗi ngôn ngữ một dòng, có trạng thái và ngày sửa.

Tag của phòng thì nên lưu ở bảng nối ngay từ đầu. Lưu thành mảng thì đọc nhanh, nhưng khi đổi tên một tag phải viết lại 60.000 dòng, 297 ms so với 2 ms, và không có khoá ngoại nào giữ cho tag khỏi sai chính tả.

## Lưu thứ tự kéo thả bằng số cách quãng hoặc khoá chuỗi

Chủ nhà kéo ảnh số 5 vào giữa ảnh 1 và ảnh 2. Nếu đánh số 1, 2, 3 thì mỗi lần kéo phải sửa số của nhiều ảnh phía sau. Nếu đánh số cách quãng 1000, 2000, 3000 thì ảnh được kéo nhận số 1500 và chỉ một dòng bị ghi. Khi giữa hai số hết chỗ chèn thì đánh số lại cả album, chỉ vài chục ảnh nên rất nhanh.

Danh sách dài và nhiều người cùng kéo thì dùng khoá chuỗi: giữa hai chuỗi luôn đặt được một chuỗi nữa, nhưng chuỗi sẽ dài dần. Cột đó phải so theo từng byte, `COLLATE "C"` ở PostgreSQL hay `ascii_bin` ở MySQL, nếu không thì database và ứng dụng có thể sắp xếp khác nhau.

## Đặt phòng nhiều đêm bằng một câu UPDATE có điều kiện

Khách tìm phòng từ 24/12, ở ba đêm. Cách dễ nhất là mỗi phòng mỗi ngày một dòng: giá từng ngày nằm ngay đó, tìm phòng trống là đếm dòng. Chỗ hay sai là lúc đặt:

```sql
-- Homestay: đặt 3 đêm, phải đúng 3 dòng, không thì ROLLBACK
UPDATE homestay_availability SET status = 'BOOKED', booking_id = 101
WHERE homestay_id = 42 AND stay_date >= '2026-12-24' AND stay_date < '2026-12-27'
  AND status = 'OPEN';
```

Nếu đêm 25 vừa có người lấy, câu này sửa 2 dòng và không báo lỗi. Khách nhận được đêm 24 và đêm 26. Code phải so số dòng với số đêm rồi rollback khi thiếu. Test cho màn này cần cho hai khách đặt cùng lúc và trùng nhau một đêm ở giữa.

## Lưu lịch họp lặp lại theo giờ địa phương và múi giờ

Team họp với đồng nghiệp ở Berlin lúc 9:00 thứ Hai hằng tuần. Code lấy buổi đầu, đổi ra UTC, rồi cộng 7 ngày cho mỗi buổi sau. Test ở Việt Nam luôn xanh, vì Việt Nam không có giờ mùa hè. Từ 29/3/2027, ở Berlin cuộc họp nhảy sang 10:00.

```sql
-- Sai: cộng 7 ngày vào thời điểm UTC
SELECT ts AT TIME ZONE 'Europe/Berlin'
FROM generate_series(timestamptz '2027-03-15 08:00+00', timestamptz '2027-04-05 08:00+00', interval '7 days') ts;
-- 09:00, 09:00, 10:00, 10:00   ← từ 29/3 lệch sang 10 giờ

-- Đúng: cộng 7 ngày theo giờ địa phương rồi mới đổi sang UTC
SELECT l AT TIME ZONE 'Europe/Berlin'
FROM generate_series(timestamp '2027-03-15 09:00', timestamp '2027-04-05 09:00', interval '7 days') l;
-- 08:00Z, 08:00Z, 07:00Z, 07:00Z   ← luôn 09:00 ở Berlin
```

Mọi người hẹn nhau theo giờ địa phương, nên hãy lưu đúng những gì họ hẹn: giờ địa phương, tên múi giờ `Europe/Berlin` và quy tắc lặp (RRULE). Đừng lưu `+01:00`, vì con số ấy đổi hai lần một năm. Để hỏi nhanh "tuần này có gì", một job sinh sẵn các buổi vài tháng tới, kèm một bảng ghi những buổi bị dời hoặc huỷ. Test phải đi qua ngày đổi giờ của một nơi có đổi giờ.

## Đếm lượt xem dashboard bằng bảng tổng hợp theo phút

Dashboard được mở vài trăm lần mỗi phút. Đếm lượt xem 24 giờ bằng `count(*)` mất 180 tới 270 ms, và ai mở dashboard cũng đếm lại từ đầu. Nếu cộng sẵn theo từng phút vào một bảng riêng thì mỗi lần đọc còn 1,2 ms, đổi lại số liệu chậm khoảng một phút. Job gom chạy mỗi phút, tính lại 5 phút gần nhất rồi ghi đè, nên chạy hai lần vẫn ra kết quả đúng và lượt xem tới muộn vẫn được tính.

Có thể bạn được khuyên dùng HyperLogLog. Nó ước lượng số người xem khác nhau, còn tổng lượt xem chỉ là một phép cộng. Hãy hỏi lại xem dashboard cần số nào.

Nhìn lại thì JSON chỉ được dùng ở tên phòng, nơi dữ liệu đọc cùng nhau và ít ràng buộc. Tiền, trạng thái, tag đều cần ràng buộc của database nên nằm ở cột hoặc bảng riêng. [Phần 2](https://steelreed.com/posts/json-ddl-online-kieu-du-lieu-va-view/) nói cách thêm cột khi bảng đã lớn.

## Bài tập

### Bài 1: Lưu vị trí thẻ Kanban bằng DOUBLE PRECISION

AI thiết kế `task(id, list_id, position DOUBLE PRECISION)` cho bảng Kanban và ghi "luôn chia đôi được, không bao giờ phải đánh số lại". Có đúng không? Đề nghị một bảng khác, chịu được hai người kéo cùng lúc.

::::deep[Lời giải Bài 1]
Không đúng. Giữa 1000 và 1001, `double` chia đôi được 43 lần là hết, hai thẻ nhận cùng vị trí mà không có lỗi nào. Viết một vòng lặp vài dòng trong Java là kiểm chứng được.

```sql
CREATE TABLE card (
  id        bigint PRIMARY KEY,
  column_id bigint NOT NULL,
  rank      text COLLATE "C" NOT NULL,
  version   int NOT NULL DEFAULT 0,
  UNIQUE (column_id, rank)
);
UPDATE card SET column_id = 3, rank = :newRank, version = version + 1
WHERE id = 9 AND version = 5;            -- 0 dòng: người khác vừa kéo, tải lại
```

Hai người kéo cùng một thẻ thì `version` chặn người sau. Hai người thả hai thẻ khác nhau vào cùng một khe thì cả hai tính ra cùng một chuỗi, `UNIQUE` báo lỗi cho một bên, tính lại rồi ghi.
::::

### Bài 2: Đặt phòng họp theo giờ và cấm trùng lịch

Phòng họp đặt theo giờ bất kỳ, không được trùng nhau, booking đã huỷ thì không tính. AI muốn dùng lại bảng "mỗi ngày một dòng" của homestay. Bạn chọn gì?

::::deep[Lời giải Bài 2]
Mỗi ngày một dòng hợp với homestay vì ai cũng ở tròn đêm. Phòng họp có thể đặt ở bất kỳ giờ nào, nên lưu khoảng thời gian và nhờ PostgreSQL cấm giao nhau:

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE TABLE room_booking (
  id      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  room_id bigint NOT NULL,
  during  tstzrange NOT NULL,
  status  text NOT NULL,
  EXCLUDE USING gist (room_id WITH =, during WITH &&) WHERE (status <> 'CANCELLED')
);
```

Đã có 9:15 tới 10:40, chèn thêm 10:00 tới 11:00 thì nhận `conflicting key value violates exclusion constraint`, kể cả khi hai request tới cùng lúc. MySQL không có loại ràng buộc này: khoá dòng của phòng bằng `SELECT ... FOR UPDATE`, kiểm giao nhau, rồi mới chèn.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| fallback locale | /ˈfɔːlbæk ləʊˈkɑːl/ | ngôn ngữ dự phòng | "If there's no Japanese translation, we fall back to English." |
| fractional indexing | /ˈfrækʃənl ˈɪndeksɪŋ/ | khoá vị trí luôn chèn được ở giữa | "Fractional indexing means a reorder touches exactly one row." |
| conditional update | /kənˈdɪʃənl ˈʌpdeɪt/ | cập nhật có điều kiện | "Booking is one conditional update, and we check the row count." |
| exclusion constraint | /ɪkˈskluːʒn kənˈstreɪnt/ | ràng buộc cấm giao nhau | "An exclusion constraint makes overlapping bookings impossible." |
| recurrence rule | /rɪˈkʌrəns ruːl/ | quy tắc lặp | "We keep the recurrence rule and materialize six months of occurrences." |
| daylight saving time | /ˈdeɪlaɪt ˈseɪvɪŋ taɪm/ | giờ mùa hè | "Adding seven days in UTC breaks across a daylight saving change." |
| rollup table | /ˈrəʊlʌp ˈteɪbl/ | bảng tổng hợp sẵn | "The dashboard reads a per-minute rollup instead of raw clicks." |
| distinct count | /dɪˈstɪŋkt kaʊnt/ | số giá trị khác nhau | "HyperLogLog is for distinct counts, not for totals." |
