---
title: "Thiết kế database đặt vé máy bay: quan hệ, ghế trống và overbooking"
description: "Case study mô hình dữ liệu hãng bay phần 1: viết quan hệ bằng câu, ER, tiến hoá từ v1 lên v2, dữ liệu tham chiếu, bảng ghế trống theo từng ghế hay counter, công thức overbooking đúng và index cho các truy vấn chính."
date: 2026-11-18
area: database
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [data-modeling, er-diagram, seat-inventory, overbooking, composite-index]
---

> Cụm bài **Thiết kế database đặt vé máy bay**: **1. Chuyến bay, ghế và overbooking** · [2. Giữ ghế khi đặt đồng thời](/posts/dat-ve-may-bay-giu-ghe-dong-thoi) · [3. Booking, ledger và lịch sử](/posts/dat-ve-may-bay-booking-ledger-lich-su)

Bán vé máy bay gom đủ thứ khó của thiết kế dữ liệu vào một miền nhỏ: dữ liệu tham chiếu, ghế có hạn, bán vượt số ghế, tiền và kiểm toán. Bài này đi từ v1 lên v2 và sửa vài chỗ sai hay gặp; SQL chạy thử trên PostgreSQL 16 (khác biệt của MySQL 8.4 cũng được chạy). Nên đọc trước: [chuẩn hoá](/posts/database-phan-2), [index và EXPLAIN](/posts/database-phan-3), [transaction và locking](/posts/transaction-isolation-locking).

:::summary
```mermaid
erDiagram
    AIRPORT ||--o{ FLIGHT : "khởi hành / hạ cánh"
    AIRCRAFT ||--o{ FLIGHT : "bay"
    AIRCRAFT ||--o{ SEAT : "có"
    FLIGHT ||--o{ SEAT_AVAILABILITY : "từng ghế"
    FLIGHT ||--o{ FLIGHT_INVENTORY : "bộ đếm theo hạng"
```

- Mỗi quan hệ một câu có **bản số**, đọc **cả hai chiều**; mỗi quan hệ một cột.
- Giờ bay lưu **thời điểm tuyệt đối** (`timestamptz`), múi giờ IANA ở bảng sân bay.
- **Mỗi ghế một dòng** (chọn được ghế) hay **counter theo hạng** (overbook được, một dòng nóng); hãng thật kết hợp.
- **Overbooking**: nhận `q` ghế khi `booked + q ≤ sell_limit`, ngay trong `WHERE` của `UPDATE`.
- Index đi từ truy vấn; PostgreSQL **không tự index foreign key**.

**Đọc tiếp nếu:** bạn sắp vẽ ERD cho một hệ thống đặt chỗ, hoặc duyệt schema AI đề xuất.
:::

::::sheet
### Viết quan hệ bằng câu
Mỗi quan hệ thành câu có **bản số** (một hay nhiều) và đọc **cả hai chiều**. Chiều ngược là nơi lộ lỗi.

- "Một chuyến có nhiều booking": nghe đúng
- "Một booking thuộc một chuyến?": sai với vé khứ hồi
- Câu có chữ "tuỳ": cần bảng trung gian
- Chuyến bay có hai foreign key tới sân bay: đi và đến

### Dữ liệu tham chiếu
Sân bay, máy bay, ghế, chuyến: ít đổi, dễ cache. Natural key cho sân bay (mã IATA), **surrogate key** cho chuyến bay, CHECK cho invariant rẻ.

| Quyết định | Lý do |
| --- | --- |
| `airport_code char(3)` làm khoá | Ngắn, ổn định, ai cũng hiểu |
| `flight_id` identity | Số hiệu bay lặp mỗi ngày |
| Giờ bay `timestamptz` | Tuyến qua nhiều múi giờ |
| `CHECK (arrival_time > departure_time)` | Chặn bug nhập liệu, gần như miễn phí |

### Ghế trống: ghế hay counter
Quyết định trung tâm. **Mỗi ghế một dòng** cho chọn ghế, không bán trùng; **counter theo hạng** cho overbooking nhưng có một dòng nóng.

| | Mỗi ghế một dòng | Bộ đếm theo hạng |
| --- | --- | --- |
| Chọn ghế | Có sẵn | Phải xếp ở bước khác |
| Contention | Rải nhiều dòng | Dồn vào một dòng nóng |
| Overbooking | Không làm được | Tự nhiên |

### Overbooking đúng
Hãng bán vượt số ghế vì luôn có khách không đến. Giới hạn là `floor(capacity × (1 + rate))`, cộng lượt mới **trước** khi so.

```sql
UPDATE flight_inventory
SET    booked = booked + :q
WHERE  flight_id = :flightId
  AND  fare_class = :fareClass
  AND  booked + :q <= sell_limit
RETURNING booked;
-- 0 dòng: hết chỗ để bán
```

### Index đi từ truy vấn
Bắt đầu từ truy vấn, không từ bảng. Cột **so bằng** trước, cột **khoảng** cuối; partial index cho ghế trống và ghế đang giữ.

```mermaid
flowchart TD
  Q["Tìm chuyến theo tuyến, ngày"] --> I["(departure_airport, arrival_airport, departure_time)"]
  S["Đếm ghế trống"] --> P["Partial WHERE status = 'AVAILABLE'"]
  H["Job trả ghế hết hạn"] --> J["Partial (held_until) WHERE status = 'HELD'"]
```

### Ghi nhớ
- Đọc mỗi quan hệ cả hai chiều trước khi vẽ.
- Lưu thời điểm tuyệt đối, múi giờ IANA ở bảng sân bay.
- Hãng thật kết hợp: bán theo counter, sơ đồ ghế cho chọn ghế.
- `sell_limit` là cột sinh, `CHECK (booked <= sell_limit)` là lưới cuối.
### Điểm phỏng vấn
- Hành khách sao không là một cột? → Một cột không chứa danh sách, vi phạm 1NF.
- Ghế theo dòng hay counter? → Cần chọn ghế thì dòng, cần overbook thì đếm.
- Review `booked < total × rate`? → So trước khi cộng lượt, đoàn khách bán vượt.
### Lỗi thường gặp
- Giờ bay `timestamp without time zone` theo giờ địa phương.
- Quên PostgreSQL không tự index foreign key: xoá dòng cha quét bảng con.
- Chốt booking 1–N với chuyến, vỡ khi có vé khứ hồi.
::::

## 1. Vấn đề

Chuyến 100 ghế, overbook 10%. Bản v1 nhận đặt khi `booked_seats < total_seats * overbook_rate`. Đã bán 109, một đoàn 3 khách lọt qua: **bán 112 vé** cho giới hạn 110.

## 2. Ý chính

~400 chuyến/ngày × ~180 ghế là ~26 triệu dòng ghế mỗi năm. Tải ghi không lớn, nhưng cao điểm nó **dồn vào vài dòng** của một chuyến.

Viết quan hệ thành câu trước khi vẽ. "Một chuyến có nhiều booking" nghe đúng; đọc ngược "một booking thuộc một chuyến" thì sai với vé khứ hồi. Câu phải dùng chữ "tuỳ" là dấu hiệu cần bảng trung gian (`booking_direction`).

| Chỗ hay sai | Sửa |
| --- | --- |
| Cột lặp `departure_flight_id`, `return_flight_id` + `type` | bảng `booking_direction`, mỗi chiều một dòng |
| Cột `passengers` chứa danh sách | bảng `booking_passenger` (1NF) |
| Booking tham chiếu bảng giá hiện tại | **chụp lại** giá vào booking lúc mua |
| Giờ bay theo giờ địa phương | `timestamptz`; Hà Nội → Tokyo lưu sai ra 7 giờ bay thay vì 5 |

### 2.1 Ghế trống: mỗi ghế một dòng hay counter?

| Tiêu chí | Mỗi ghế một dòng | Counter mỗi chuyến, mỗi hạng |
| --- | --- | --- |
| Chọn ghế cụ thể | có sẵn | phải xếp ghế ở bước khác |
| Contention cao điểm | rải ra ~180 dòng | dồn vào **một dòng nóng** |
| Overbooking | không: primary key cấm bán 12A hai lần | tự nhiên: `sell_limit > capacity` |
| Dùng khi | chọn ghế lúc đặt, không overbook | bán theo hạng, có overbook |

Hãng thật **kết hợp**: bán theo bộ đếm, sơ đồ ghế cho chọn ghế trả phí và check-in.

### 2.2 Công thức overbooking đúng

```text
sell_limit = floor(capacity × (1 + overbook_rate))
chấp nhận q ghế  ⇔  booked + q ≤ sell_limit
```

Công thức v1 sai cả hai cách đọc: rate 0,1 thì chỉ bán 10 ghế; rate 1,1 thì so **trước** khi cộng, đoàn khách lọt qua.

## 3. Trong Java

```java
@Modifying
@Query(value = """
    UPDATE flight_inventory
    SET    booked = booked + :q
    WHERE  flight_id = :flightId AND fare_class = :fareClass
      AND  booked + :q <= sell_limit
    """, nativeQuery = true)
int reserve(long flightId, String fareClass, int q);

// sell_limit là cột sinh: GENERATED ALWAYS AS (floor(capacity * (1 + overbook_rate))) STORED
// CHECK (booked <= sell_limit) là lưới cuối
// reserve(flight, "Y", 3) với booked = 109, sell_limit = 110 -> 0 dòng: từ chối
```

Ngôn ngữ khác: câu `UPDATE` giống hệt.

::::deep[Index cho các truy vấn chính]
| Truy vấn | Index |
| --- | --- |
| Tìm chuyến theo tuyến, ngày | `flight (departure_airport, arrival_airport, departure_time)`: so bằng trước, khoảng cuối |
| Đếm ghế trống theo hạng, tự xếp ghế | partial `(flight_id, fare_class, seat_code) WHERE status = 'AVAILABLE'` |
| Job trả ghế hết hạn | partial `(held_until) WHERE status = 'HELD'` |
| Booking của user, mới nhất trước | `booking (user_id, created_at DESC)` |

Partial index nhỏ và nhanh, nhưng mỗi lần đổi trạng thái, dòng phải vào hoặc ra khỏi index nên mất HOT update; với đặt vé, cái giá này nhỏ. Foreign key nào được dùng trong truy vấn hoặc khi xoá thì tự tạo index cho nó.
::::

## 4. Làm việc với AI

**Giao cho AI:** DDL từ danh sách câu quan hệ, dữ liệu mẫu, `EXPLAIN` cho các truy vấn chính.

**Tự kiểm trong code AI viết:**

- [ ] Mỗi quan hệ đọc đúng cả hai chiều; không có cột lặp kiểu `flight_1_id`, `flight_2_id`.
- [ ] Giờ bay là `timestamptz`; sân bay có `time_zone` IANA.
- [ ] Overbooking kiểm trong `WHERE` của `UPDATE`, với `booked + q`.
- [ ] Có CHECK: sân bay đi ≠ đến, hạ cánh sau cất cánh, `booked <= sell_limit`.

## 5. Bài tập

### Bài 1: Nối chuyến

Khách đi Hà Nội → Đà Nẵng → Phú Quốc trên hai chuyến, một vé hành trình. AI đề xuất thêm cột `connecting_flight_id` vào `booking_direction`. Viết câu quan hệ hai chiều và chỉ ra thiết kế đúng.

::::deep[Lời giải Bài 1]
- "Một chiều bay gồm một hoặc nhiều **chặng** (segment)"; "một chặng thuộc đúng một chiều bay": 1–N.
- "Một chặng dùng đúng một chuyến"; "một chuyến là chặng của nhiều booking": N–1.

Cột `connecting_flight_id` hỏng ngay với hành trình ba chặng. Thêm bảng `booking_segment (bd_id, seq_no, flight_id)`, chuyển giữ ghế và phiếu chặng (coupon) sang mức segment.
::::

### Bài 2: Đoàn 3 khách

168 ghế phổ thông, overbook 5%, đã bán 175. Đoàn 3 khách đặt. Công thức v1 (hệ số 1,05) và công thức đúng trả gì?

::::deep[Lời giải Bài 2]
`sell_limit = floor(168 × 1,05) = 176`. V1 kiểm `175 < 176,4`: đúng, bán thành 178, vượt 2 ghế. Công thức đúng kiểm `175 + 3 ≤ 176`: sai, từ chối; câu `UPDATE` trả 0 dòng. Bán một phần cho đoàn là quyết định sản phẩm (thường là không).
::::

## Tóm tắt

- Viết quan hệ thành câu, đọc cả hai chiều trước khi vẽ.
- Giờ bay lưu thời điểm tuyệt đối, múi giờ ở bảng sân bay.
- Mỗi ghế một dòng hay counter: hãng thật kết hợp cả hai.
- Overbooking: `booked + q ≤ floor(capacity × (1 + rate))` trong `WHERE` của `UPDATE`.
- PostgreSQL không tự index foreign key.

Đọc thêm: [Giữ ghế khi đặt đồng thời](/posts/dat-ve-may-bay-giu-ghe-dong-thoi).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| cardinality | /ˌkɑːr.dɪˈnæl.ə.ti/ | bản số của quan hệ | "I write each relationship as a sentence with its cardinality in both directions." |
| seat inventory | /siːt ˈɪn.vən.tɔːr.i/ | tồn kho ghế | "Seat inventory is the only table under real contention." |
| overbooking | /ˌoʊ.vərˈbʊk.ɪŋ/ | bán vượt số ghế | "Overbooking only makes sense with a counter, not with seat-level rows." |
| no-show | /ˈnoʊ ʃoʊ/ | khách không đến | "The overbooking rate comes from no-show statistics per route." |
| partial index | /ˈpɑːr.ʃəl ˈɪn.deks/ | index một phần | "A partial index on available seats stays small as the flight fills up." |
| natural key | /ˈnætʃ.ər.əl kiː/ | khoá tự nhiên | "The IATA code is a stable natural key, so it can be the primary key." |
| surrogate key | /ˈsɝː.ə.ɡət kiː/ | khoá thay thế | "Flights use a surrogate key plus a unique constraint on flight number and departure time." |
| generated column | /ˈdʒen.ə.reɪ.tɪd ˈkɑː.ləm/ | cột sinh | "The sell limit is a generated column, so the formula lives in one place." |
