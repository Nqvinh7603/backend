---
title: "Case study data modeling: đa ngôn ngữ, sắp xếp, lịch phòng, lịch hẹn, tag và báo cáo"
description: "Sáu bài toán mô hình hoá dữ liệu hay gặp, mỗi bài có constraint, phương án, lựa chọn và lỗi thường gặp, kèm SQL đã chạy trên PostgreSQL 16 và MySQL 8.4: bản dịch, thứ tự kéo thả, lịch trống homestay, sự kiện lặp qua DST, tag và đếm click."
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
```mermaid
flowchart LR
  CS["Case study"] --> T["Bản dịch: JSON hoặc bảng dịch"]
  CS --> K["Kéo thả: khoảng trống / khoá chuỗi"]
  CS --> H["Homestay: một dòng mỗi ngày"]
  CS --> R["Lịch lặp: local + IANA + RRULE"]
  CS --> TG["Tag: bảng N–N"]
  CS --> CL["Click: tổng hợp theo phút"]
```

- Bản dịch: chỉ hiển thị thì cột JSON, có quy trình dịch thì bảng dịch.
- Kéo thả: số có khoảng trống + đánh số lại, hoặc khoá chuỗi; số thực không cứu được.
- Homestay: mỗi ngày một dòng; đặt phòng là UPDATE có điều kiện, **kiểm tra số dòng**.
- Lịch lặp: giờ địa phương + ID múi giờ IANA + RRULE, không cộng ngày vào UTC.
- Trường JSON lọt vào `WHERE` là dấu hiệu nó muốn thành cột.

**Đọc tiếp nếu:** bạn sắp thiết kế bảng cho bản dịch, thứ tự kéo thả, lịch đặt chỗ, sự kiện lặp, tag hay dashboard đếm.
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

## 1. Vấn đề

Lịch họp 9:00 thứ Hai giờ Berlin sinh bằng cách cộng 7 ngày vào UTC. Test ở Việt Nam xanh vì `Asia/Ho_Chi_Minh` không có giờ mùa hè. Từ 29/3/2027, đồng nghiệp ở Berlin thấy cuộc họp nhảy sang 10:00.

## 2. Ý chính

Chọn mô hình làm rẻ **truy vấn chạy nhiều nhất** mà vẫn để database giữ được **constraint phải giữ**.

| Bài toán | Truy vấn chính | Chọn | Bẫy |
| --- | --- | --- | --- |
| Bản dịch | đọc một ngôn ngữ, fallback | cột JSON `{"vi","en"}`; có quy trình dịch thì bảng dịch | JSON không biết bản dịch nào đã cũ |
| Kéo thả | `ORDER BY position` | số có khoảng trống (1000, 2000), vị trí mới `(trên + dưới) / 2`; hết khe thì đánh số lại | `DOUBLE` chỉ thêm ~43 lần chia đôi rồi trùng |
| Lịch homestay | "trống đủ 3 đêm từ 24/12" | mỗi (homestay, ngày) một dòng, partial index ngày trống | đặt nhiều đêm không kiểm số dòng: giữ phòng lẻ |
| Sự kiện lặp | "sự kiện tuần này" | RRULE + giờ địa phương + IANA, sinh sẵn buổi thành `timestamptz` | cộng ngày vào UTC lệch khi qua DST |
| Tag | tag của một bài | bảng N–N làm nguồn sự thật | mảng + GIN: đổi tên tag viết lại 60.000 dòng |
| Tổng click | tổng 24 giờ, mở hàng trăm lần/phút | bảng tổng hợp theo phút (1,2 ms thay 200 ms) | HyperLogLog đếm số người khác nhau, không đếm tổng |

### 2.1 Khi nào dùng cột JSON?

| | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Cột JSON | đọc cùng nhau, ít constraint: bản dịch hiển thị, payload đối tác | tiền, trạng thái quy trình, tag có vòng đời |
| Cột thường hoặc bảng riêng | cần FK, UNIQUE, cập nhật từng phần, lọc trong `WHERE` | thuộc tính mở rộng mỗi dòng mỗi khác |

## 3. Trong SQL

```sql
-- Sai: cộng 7 ngày vào thời điểm UTC
SELECT ts AT TIME ZONE 'Europe/Berlin'
FROM generate_series(timestamptz '2027-03-15 08:00+00', timestamptz '2027-04-05 08:00+00', interval '7 days') ts;
-- 09:00, 09:00, 10:00, 10:00   ← từ 29/3 lệch sang 10 giờ

-- Đúng: cộng 7 ngày theo giờ địa phương rồi mới đổi sang UTC
SELECT l AT TIME ZONE 'Europe/Berlin'
FROM generate_series(timestamp '2027-03-15 09:00', timestamp '2027-04-05 09:00', interval '7 days') l;
-- 08:00Z, 08:00Z, 07:00Z, 07:00Z   ← luôn 09:00 ở Berlin

-- Homestay: đặt 3 đêm, phải đúng 3 dòng, không thì ROLLBACK
UPDATE homestay_availability SET status = 'BOOKED', booking_id = 101
WHERE homestay_id = 42 AND stay_date >= '2026-12-24' AND stay_date < '2026-12-27'
  AND status = 'OPEN';
```

Lưu `timestamp` không offset cộng ID múi giờ IANA (không lưu `+07:00`).

::::deep[Khoá chuỗi, ngoại lệ lịch lặp và bảng tổng hợp]
- **Khoá chuỗi** (fractional indexing, kiểu LexoRank): sinh chuỗi nằm giữa hai chuỗi, không bao giờ hết khe, chỉ dài dần. Cột phải so theo collation `"C"` (PostgreSQL) hoặc `ascii_bin` (MySQL), không thì DB và app sắp khác nhau.
- **Sự kiện lặp** cần thêm bảng ngoại lệ (buổi bị dời, huỷ) và job sinh tiếp khi hết cửa sổ. Giờ không tồn tại (02:30 ngày chuyển giờ) phải có quy tắc: dời sang giờ hợp lệ kế tiếp.
- **Bảng tổng hợp theo phút**: job mỗi phút tính lại 5 phút gần nhất bằng upsert, nên idempotent và bắt được click đến muộn.
- **Tag**: muốn đọc nhanh thì thêm cột mảng làm bản denormalized, cập nhật từ bảng N–N.
::::

## 4. Làm việc với AI

**Giao cho AI:** DDL từ đề bài, dữ liệu mẫu cỡ thật (300.000 dòng), `EXPLAIN ANALYZE` so hai phương án, test qua ngày chuyển giờ.

**Tự kiểm trong code AI viết:**

- [ ] Constraint quan trọng nằm ở database (primary key, UNIQUE, exclusion), không chỉ trong code.
- [ ] Đặt nhiều dòng một lần có so số dòng cập nhật.
- [ ] Giờ lặp lưu theo giờ địa phương + IANA; có test với múi giờ có DST.
- [ ] Trường JSON không xuất hiện trong `WHERE` mà thiếu index.

## 5. Bài tập

### Bài 1: Duyệt cột vị trí kéo thả

AI thiết kế `task(id, list_id, position DOUBLE PRECISION)`, mô tả "luôn chia đôi được, không bao giờ phải đánh số lại". Đúng không? Đề xuất thay thế cho Kanban nhiều cột, an toàn khi hai người kéo cùng lúc.

::::deep[Lời giải Bài 1]
Sai: giữa 1000 và 1001, `double` chỉ chia đôi được khoảng 43 lần rồi hai task trùng vị trí, không báo lỗi.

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

`UNIQUE (column_id, rank)` chặn hai thẻ trùng vị trí khi hai người cùng thả vào một khe.
::::

### Bài 2: Chọn mô hình đặt phòng họp

Phòng họp đặt theo khoảng giờ bất kỳ (9:15–10:40), không được trùng booking khác của cùng phòng, booking đã huỷ không tính. AI đề xuất dùng lại mô hình "mỗi ngày một dòng" của homestay. Chọn mô hình, nêu lý do.

::::deep[Lời giải Bài 2]
Không dùng mỗi ngày một dòng: không có giá theo ngày, và khoảng giờ không chia đều. Dùng khoảng thời gian và exclusion constraint:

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

Database chặn mọi cặp booking giao nhau, kể cả khi hai request chèn cùng lúc. MySQL không có exclusion constraint: khoá theo phòng (`SELECT ... FOR UPDATE` trên dòng `room`) rồi kiểm giao nhau.
::::

## Tóm tắt

- Chọn mô hình theo truy vấn chạy nhiều nhất và constraint phải giữ.
- Kéo thả: số có khoảng trống hoặc khoá chuỗi; không dùng số thực.
- Đặt nhiều đêm: UPDATE có điều kiện và kiểm số dòng.
- Lịch lặp: giờ địa phương + IANA, test qua ngày chuyển giờ.
- JSON cho dữ liệu đọc cùng nhau; lọt vào `WHERE` thì thành cột.

Đọc thêm: [Cột JSON, DDL online, kiểu dữ liệu và view](/posts/json-ddl-online-kieu-du-lieu-va-view).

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
