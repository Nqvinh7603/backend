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
### Nội dung đa ngôn ngữ
Cột JSON `{"vi": ..., "en": ...}` đủ khi bản dịch **chỉ để hiển thị**; có **quy trình dịch** (duyệt, biết bản nào cũ) thì dùng bảng dịch riêng.

| Phương án | Hợp khi |
| --- | --- |
| Cột JSON + `CHECK (title ? 'en')` | Ít trường, chủ yếu hiển thị |
| Bảng dịch `(entity, locale, field)` | Có quy trình dịch, metadata |
| Mỗi ngôn ngữ một cột | Tập ngôn ngữ nhỏ, cố định |

### Thứ tự kéo thả
Đánh số **có khoảng trống** (1000, 1500, 2000), chèn vào trung điểm, mỗi lần kéo ghi một dòng. Hết khe thì đánh số lại, không đổi sang số thực.

- Giữa 1000 và 1001 chỉ có 43 trung điểm `double`
- Khoá chuỗi (fractional indexing): luôn chèn được, dài dần
- Khoá chuỗi cần collation `"C"`
- Linked list: ghi 2–3 dòng, đọc phải đệ quy

### Lịch trống homestay
Mỗi (homestay, ngày) một dòng. Đặt phòng là **một UPDATE có điều kiện**, rồi **kiểm tra số dòng** đúng bằng số đêm.

```sql
UPDATE homestay_availability
SET status = 'BOOKED', booking_id = 101
WHERE homestay_id = 42
  AND stay_date >= '2026-12-24'
  AND stay_date <  '2026-12-27'
  AND status = 'OPEN';
-- phải đúng 3 dòng, không thì ROLLBACK
```

### Lịch hẹn lặp lại
Lưu **giờ địa phương + ID múi giờ IANA + RRULE**, sinh từng buổi theo giờ địa phương rồi mới đổi sang UTC.

```mermaid
flowchart TD
  A["9:00 thứ Hai, Europe/Berlin, FREQ=WEEKLY"] --> B{"Cộng 7 ngày vào đâu?"}
  B -->|"vào UTC"| C["Sau DST lệch sang 10:00"]
  B -->|"vào giờ địa phương"| D["Luôn 9:00 ở Berlin"]
```

### Tag và báo cáo click
Bảng N–N là **nguồn sự thật** cho tag; dashboard đọc **bảng tổng hợp theo phút** thay vì `count(*)` mỗi lần mở.

| Bài toán | Số đo lab |
| --- | --- |
| Đổi tên tag: mảng / N–N | 297 ms / 2 ms |
| Tổng click: `count(*)` / tổng hợp | 180–270 ms / 1,2 ms |
| `count(DISTINCT user_id)` | 384 ms |

### Ghi nhớ
- Luôn có ngôn ngữ dự phòng cho bản dịch.
- Job tổng hợp phải idempotent: tính lại 5 phút gần nhất.
- Mảng + GIN đọc nhanh nhưng không có FK.
- Trường JSON lọt vào `WHERE` là muốn thành cột.
### Điểm phỏng vấn
- Kéo thả, hết khe số thì sao? → Đánh số lại cả danh sách, hoặc khoá chuỗi.
- Đặt nhiều đêm an toàn? → UPDATE có điều kiện, kiểm tra row count bằng số đêm.
- Lịch lặp lưu gì? → Giờ địa phương, ID múi giờ IANA, RRULE.
### Lỗi thường gặp
- Đổi vị trí sang float: chỉ thêm ~43 lần chia đôi.
- Test lịch lặp ở Việt Nam: không DST nên luôn xanh.
- Dùng HyperLogLog để tính tổng click: HLL đếm phần tử khác nhau.
::::

Bạn nhận một app cho thuê homestay với danh sách việc có vẻ nhỏ: tên phòng hiện tiếng Việt và tiếng Anh, chủ nhà kéo ảnh để sắp lại, khách xem phòng trống, team họp đều mỗi tuần, phòng gắn tag, và một dashboard lượt xem. Màn nào cũng có người từng làm hỏng, nên mình đi lần lượt.

## Tên phòng có hai thứ tiếng

Trang chi tiết đọc một ngôn ngữ, thiếu thì lấy tiếng Anh. Tên và mô tả luôn được đọc cùng nhau, không ai lọc theo chúng, nên một cột JSON `{"vi": ..., "en": ...}` là đủ. Nhớ bắt buộc phải có ngôn ngữ dự phòng, bằng `CHECK (title ? 'en')`.

Ngày có người dịch riêng, có người duyệt, bạn sẽ cần biết bản tiếng Anh dịch từ bản tiếng Việt nào và đã cũ chưa. JSON không có chỗ ghi chuyện đó. Lúc ấy chuyển sang bảng dịch, mỗi ngôn ngữ một dòng, có trạng thái và ngày sửa.

Tag của phòng thì để bảng nối ngay từ đầu. Lưu thành mảng đọc nhanh, nhưng một hôm đổi tên tag là phải viết lại 60.000 dòng, 297 ms so với 2 ms, và không có khoá ngoại nào giữ cho tag khỏi sai chính tả.

## Kéo ảnh số 5 lên giữa ảnh 1 và ảnh 2

Đánh số 1, 2, 3 thì mỗi lần kéo phải sửa mọi ảnh phía sau. Đánh cách quãng, 1000, 2000, 3000, thì ảnh được kéo nhận số 1500 và chỉ một dòng bị ghi. Khe nào hết chỗ thì đánh số lại cả album, vài chục ảnh thôi nên không đáng lo.

Danh sách dài và nhiều người cùng kéo thì dùng khoá chuỗi: giữa hai chuỗi luôn đặt được một chuỗi nữa, chỉ dài dần ra. Cột đó phải so theo từng byte, `COLLATE "C"` ở PostgreSQL hay `ascii_bin` ở MySQL, kẻo database sắp một kiểu, ứng dụng sắp một kiểu.

## Trống đủ ba đêm

Khách tìm phòng từ 24/12, ở ba đêm. Mỗi phòng mỗi ngày một dòng là dễ nhất: giá từng ngày nằm ngay đó, tìm phòng trống là đếm dòng. Chỗ hay sai là lúc đặt:

```sql
-- Homestay: đặt 3 đêm, phải đúng 3 dòng, không thì ROLLBACK
UPDATE homestay_availability SET status = 'BOOKED', booking_id = 101
WHERE homestay_id = 42 AND stay_date >= '2026-12-24' AND stay_date < '2026-12-27'
  AND status = 'OPEN';
```

Nếu đêm 25 vừa có người lấy, câu này sửa 2 dòng và không báo lỗi. Khách nhận được đêm 24 và đêm 26. Code phải so số dòng với số đêm rồi rollback khi thiếu. Test cho màn này là hai khách giành nhau một đêm ở giữa.

## Chín giờ sáng thứ Hai ở Berlin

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

Người ta hẹn nhau bằng giờ trên đồng hồ, nên hãy lưu đúng thứ đó: giờ địa phương, tên múi giờ `Europe/Berlin` và quy tắc lặp (RRULE). Đừng lưu `+01:00`, vì con số ấy đổi hai lần một năm. Để hỏi nhanh "tuần này có gì", một job sinh sẵn các buổi vài tháng tới, kèm một bảng ghi những buổi bị dời hoặc huỷ. Test phải đi qua ngày đổi giờ của một nơi có đổi giờ.

## Dashboard mở vài trăm lần mỗi phút

Đếm lượt xem 24 giờ bằng `count(*)` mất 180 tới 270 ms, và ai mở dashboard cũng đếm lại từ đầu. Gom sẵn theo phút vào một bảng riêng thì còn 1,2 ms, đổi lại số chậm khoảng một phút. Job gom chạy mỗi phút, tính lại 5 phút gần nhất rồi ghi đè, nên chạy hai lần không sao và lượt xem tới muộn vẫn được tính.

Có thể bạn được khuyên dùng HyperLogLog. Nó ước lượng số người khác nhau, không phải tổng lượt, hỏi lại xem dashboard cần số nào.

Nhìn lại thì JSON chỉ được dùng ở tên phòng, nơi dữ liệu đọc cùng nhau và ít ràng buộc. Tiền, trạng thái, tag đều cần database canh giúp nên ở cột hoặc bảng riêng. [Phần 2](https://steelreed.com/posts/json-ddl-online-kieu-du-lieu-va-view/) nói cách thêm cột khi bảng đã lớn.

## Bài tập

### Bài 1: Chia đôi mãi được không

AI thiết kế `task(id, list_id, position DOUBLE PRECISION)` cho bảng Kanban và ghi "luôn chia đôi được, không bao giờ phải đánh số lại". Có đúng không? Đề nghị một bảng khác, chịu được hai người kéo cùng lúc.

::::deep[Lời giải Bài 1]
Không đúng. Giữa 1000 và 1001, `double` chia đôi được 43 lần là hết, hai thẻ nhận cùng vị trí mà không có lỗi nào. Vòng lặp vài dòng trong Java là thấy.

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

### Bài 2: Phòng họp từ 9:15 tới 10:40

Phòng họp đặt theo giờ bất kỳ, không được trùng nhau, booking đã huỷ thì không tính. AI muốn dùng lại bảng "mỗi ngày một dòng" của homestay. Bạn chọn gì?

::::deep[Lời giải Bài 2]
Mỗi ngày một dòng hợp với homestay vì ai cũng ở tròn đêm. Ở đây giờ nào cũng có thể, nên lưu khoảng thời gian và nhờ PostgreSQL cấm giao nhau:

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
