---
title: "Thiết kế database đặt vé máy bay: quan hệ, ghế trống và overbooking"
description: "Case study mô hình dữ liệu hãng bay phần 1: viết quan hệ bằng câu, ER, tiến hoá từ v1 lên v2, dữ liệu tham chiếu, bảng ghế trống theo từng ghế hay bộ đếm, công thức overbooking đúng và index cho các truy vấn chính."
date: 2026-11-18
area: database
level: senior
kind: practice
series: backend-advanced
tags: [data-modeling, er-diagram, seat-inventory, overbooking, composite-index]
---

> Cụm bài **Thiết kế database đặt vé máy bay**: **1. Chuyến bay, ghế và overbooking** · [2. Giữ ghế khi đặt đồng thời](/posts/dat-ve-may-bay-giu-ghe-dong-thoi) · [3. Booking, ledger và lịch sử](/posts/dat-ve-may-bay-booking-ledger-lich-su)

Bán vé máy bay là bài tập thiết kế dữ liệu rất tốt vì nó gom đủ thứ khó trong một miền nhỏ: dữ liệu tham chiếu (sân bay, máy bay, sơ đồ ghế), một tài nguyên có hạn bị tranh giành (ghế trên một chuyến), quy tắc kinh doanh lạ (bán vượt số ghế), hành trình khứ hồi, tiền, và yêu cầu kiểm toán. Khoá học đưa ra hai bản thiết kế: bản v1 vẽ trên draw.io và bản v2 tinh chỉnh lại. Bài này đi theo đúng con đường đó, nhưng giải thích **vì sao** mỗi quyết định được đưa ra, sửa vài chỗ sai trong ghi chú gốc, và chạy thử toàn bộ SQL trên PostgreSQL 16 (phần khác biệt của MySQL 8.4 cũng được chạy thử).

Phần 1 lo phần mô hình: cách viết quan hệ, ER, tiến hoá v1 → v2, dữ liệu tham chiếu, bảng ghế trống, overbooking và index. [Phần 2](/posts/dat-ve-may-bay-giu-ghe-dong-thoi) lo việc giữ ghế đúng khi nhiều người cùng đặt (conditional update, `SKIP LOCKED`, deadlock, hết hạn giữ chỗ). [Phần 3](/posts/dat-ve-may-bay-booking-ledger-lich-su) lo booking, vé, hành khách, tiền theo double-entry và lịch sử thay đổi. Quy trình chung (đi từ access pattern, table template, khoá ngoại, cột JSON) ở bài [Quy trình data modeling](/posts/quy-trinh-data-modeling-va-table-template).

Nên đọc trước: [chuẩn hoá](/posts/database-phan-2), [index và EXPLAIN](/posts/database-phan-3), [transaction và locking](/posts/transaction-isolation-locking).

## 1. Đề bài và các con số

Hệ thống cần: tìm chuyến theo tuyến và ngày, xem sơ đồ ghế, đặt một chiều hoặc khứ hồi cho nhiều hành khách, chọn ghế (hoặc để hệ thống tự xếp), thanh toán, xuất vé, huỷ và hoàn tiền.

Đặt vài con số để mọi trade-off phía sau có cơ sở (giả định cho một hãng nội địa cỡ vừa):

| Đại lượng | Giá trị giả định | Hệ quả thiết kế |
| --- | --- | --- |
| Số chuyến mỗi ngày | ~400 | 146.000 chuyến/năm, dữ liệu tham chiếu nhỏ |
| Ghế mỗi chuyến | ~180 (A321) | Bảng ghế theo chuyến: ~26 triệu dòng/năm |
| Tỉ lệ tìm/đặt (look-to-book) | 100:1 trở lên | Tìm kiếm là đường đọc nóng, nên cache; đặt vé là đường ghi cần đúng |
| Đặt vé lúc cao điểm | vài trăm người cùng nhắm một chuyến dịp Tết | Tranh chấp tập trung vào **một chuyến**, không phải toàn hệ thống |

Dòng cuối là điều quan trọng nhất: tổng tải ghi không lớn, nhưng tải **dồn vào cùng vài dòng**. Thiết kế bảng ghế trống phải tính đến điều đó.

## 2. Viết quan hệ bằng câu trước khi vẽ

Phương pháp trong khoá học rất đáng giữ: mỗi quan hệ viết thành một câu **chủ ngữ + động từ + tân ngữ + bản số**, và đọc **cả hai chiều**. Chỉ khi cả hai câu đều đúng thì mới vẽ đường nối.

| Câu chiều xuôi | Câu chiều ngược | Kết luận |
| --- | --- | --- |
| Một sân bay có nhiều chuyến **khởi hành** | Một chuyến có đúng một sân bay khởi hành | 1–N qua `departure_airport` |
| Một sân bay có nhiều chuyến **hạ cánh** | Một chuyến có đúng một sân bay hạ cánh | 1–N thứ hai qua `arrival_airport` |
| Một mẫu máy bay dùng cho nhiều chuyến | Một chuyến dùng một mẫu máy bay | 1–N |
| Một mẫu máy bay có nhiều ghế | Một ghế thuộc một mẫu máy bay | 1–N, khoá `(aircraft_code, seat_code)` |
| Một booking có nhiều hành khách | Một hành khách có thể nằm trong nhiều booking | N–N qua `booking_passenger` |
| Một booking có một hoặc hai chiều bay | Một chiều bay thuộc một booking | 1–N qua `booking_direction` |
| Một chiều bay có nhiều vé (mỗi khách một vé) | Một vé thuộc một chiều bay của một booking | 1–N |
| Một booking có nhiều giao dịch tiền (trả, hoàn) | Một giao dịch thuộc một booking | 1–N |

Hai điều rút ra từ cách viết này:

- **Một quan hệ dựa trên một cột.** Chuyến bay có hai quan hệ tới sân bay, nên có hai khoá ngoại, hai câu, hai đường trên sơ đồ. Gộp thành "chuyến bay liên quan đến sân bay" là mất thông tin.
- Đọc chiều ngược là chỗ phát hiện lỗi. Bản v1 viết "một chuyến có nhiều booking, một booking thuộc một chuyến", và câu ngược sai ngay khi có vé khứ hồi: một booking khứ hồi thuộc **hai** chuyến.

:::pitfall[Chỉ đọc quan hệ theo một chiều dễ ra sai bản số]{level=mid}
"Một chuyến có nhiều booking" nghe hợp lý nên dễ chốt quan hệ 1–N giữa flight và booking, với cột `flight_id` trên booking. Đọc chiều ngược, "một booking thuộc đúng một chuyến?", là thấy sai với vé khứ hồi hoặc hành trình nối chuyến. Hệ quả của việc chốt sớm là các cột lặp như `departure_flight_id`, `return_flight_id` và một cờ `type` để biết cột nào có nghĩa. Luôn viết cả hai câu "một A có bao nhiêu B" và "một B có bao nhiêu A" trước khi vẽ đường nối; câu nào phải dùng chữ "tuỳ" hoặc "thường thì" là dấu hiệu cần một bảng trung gian.
:::

## 3. ER mức khái niệm

```mermaid
erDiagram
    AIRPORT ||--o{ FLIGHT : "khởi hành"
    AIRPORT ||--o{ FLIGHT : "hạ cánh"
    AIRCRAFT ||--o{ FLIGHT : "bay"
    AIRCRAFT ||--|{ SEAT : "có sơ đồ ghế"
    FLIGHT ||--|{ SEAT_AVAILABILITY : "trạng thái từng ghế"
    FLIGHT ||--|{ FARE : "giá theo hạng"
    BOOKING ||--|{ BOOKING_DIRECTION : "gồm chiều đi/về"
    FLIGHT ||--o{ BOOKING_DIRECTION : "được đặt"
    BOOKING_DIRECTION ||--|{ BOOKING_LINE : "dòng tiền"
    BOOKING_DIRECTION ||--o{ TICKET : "xuất vé"
    PASSENGER ||--o{ TICKET : "đi"
    BOOKING ||--o{ BOOKING_PASSENGER : ""
    PASSENGER ||--o{ BOOKING_PASSENGER : ""
    BOOKING ||--o{ LEDGER_TRANSACTION : "thanh toán, hoàn"
    LEDGER_TRANSACTION ||--|{ ENTRY : "bút toán"
```

Phần trên (sân bay, máy bay, ghế, chuyến, giá, ghế trống) là nội dung bài này. Phần dưới (booking, chiều bay, dòng tiền, vé, ledger) là [phần 3](/posts/dat-ve-may-bay-booking-ledger-lich-su).

## 4. Từ v1 lên v2: cái gì đổi và vì sao

Bản v1 đúng hướng nhưng còn nhiều dấu vết của việc "nghĩ theo màn hình". Bản v2 sửa phần lớn những chỗ đó:

| Chỗ | v1 | v2 | Lý do |
| --- | --- | --- | --- |
| Chuyến trong booking | Cột `departure_flight_id`, `destination_flight_id` + `type` một chiều/khứ hồi | Bảng `booking_direction`, mỗi chiều một dòng | Bỏ nhóm cột lặp; mỗi chiều có tiền, vé, hoàn tiền riêng |
| Hành khách | Cột `passengers` trên booking | Bảng `booking_passenger` | Một cột không chứa được danh sách (vi phạm 1NF) |
| Giá | Bảng `pricing(flight_id, seat_class, price, date)` | Giá gắn với ghế trống hoặc hạng vé, và **chụp lại** vào dòng tiền khi đặt | Giá thay đổi theo thời gian; booking phải giữ giá lúc mua |
| Tên cột thời gian | `departure_date`, `destination_date` | `departure_time`, `arrival_time` | "destination" là nơi đến, không phải giờ đến; cần giờ, không chỉ ngày |
| Tiền | `transaction(amount, method, fee)` | `transaction` với tài khoản nợ/có + bảng `entry` | Ghi sổ kép, kiểm toán được |
| Thay đổi booking | Ghi đè | Cột `version` + bảng `booking_history` | Khoá lạc quan và lịch sử |

:::pitfall[Lưu giờ bay bằng kiểu không có múi giờ là sai khi tuyến bay qua nhiều múi]{level=mid}
Chuyến Hà Nội đi Tokyo cất cánh 08:00 giờ Hà Nội (UTC+7) và hạ cánh 15:00 giờ Tokyo (UTC+9). Lưu cả hai bằng `timestamp without time zone` (hoặc `DATETIME` của MySQL) theo giờ địa phương thì `arrival_time - departure_time` ra 7 giờ thay vì 5 giờ, và CHECK "hạ cánh sau cất cánh" có thể sai với chuyến bay về phía tây. Lưu thời điểm tuyệt đối (`timestamptz` của PostgreSQL, hoặc UTC trong cột `DATETIME` của MySQL), lưu múi giờ IANA trên bảng sân bay (`Asia/Ho_Chi_Minh`, `Asia/Tokyo`), và chỉ đổi sang giờ địa phương khi hiển thị.
:::

## 5. Dữ liệu tham chiếu: sân bay, máy bay, ghế, chuyến

```sql
CREATE TABLE airport (
  airport_code char(3) PRIMARY KEY,          -- mã IATA: HAN, SGN, DAD
  name         text NOT NULL,
  time_zone    text NOT NULL                 -- IANA, dùng khi hiển thị giờ địa phương
);

CREATE TABLE aircraft (
  aircraft_code text PRIMARY KEY,            -- mẫu/cấu hình khoang: 'A321'
  name          text NOT NULL,
  status        text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'RETIRED'))
);

CREATE TABLE seat (                          -- sơ đồ ghế theo mẫu máy bay
  aircraft_code text NOT NULL REFERENCES aircraft,
  seat_code     text NOT NULL,               -- '12A'
  fare_class    text NOT NULL CHECK (fare_class IN ('ECONOMY', 'BUSINESS')),
  position      text NOT NULL CHECK (position IN ('WINDOW', 'MIDDLE', 'AISLE')),
  PRIMARY KEY (aircraft_code, seat_code)
);

CREATE TABLE flight (
  flight_id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  flight_no         text        NOT NULL,    -- 'VN213'
  aircraft_code     text        NOT NULL REFERENCES aircraft,
  departure_airport char(3)     NOT NULL REFERENCES airport,
  arrival_airport   char(3)     NOT NULL REFERENCES airport,
  departure_time    timestamptz NOT NULL,
  arrival_time      timestamptz NOT NULL,
  status            text        NOT NULL DEFAULT 'SCHEDULED'
                    CHECK (status IN ('SCHEDULED', 'DELAYED', 'DEPARTED', 'ARRIVED', 'CANCELLED')),
  CHECK (departure_airport <> arrival_airport),
  CHECK (arrival_time > departure_time),
  UNIQUE (flight_no, departure_time)         -- cùng số hiệu bay mỗi ngày, khác giờ cất cánh
);

CREATE TABLE fare (                          -- giá hiện hành theo hạng
  flight_id    bigint  NOT NULL REFERENCES flight,
  fare_class   text    NOT NULL,
  price_amount bigint  NOT NULL CHECK (price_amount > 0),   -- VND, đơn vị nhỏ nhất
  currency     char(3) NOT NULL DEFAULT 'VND',
  PRIMARY KEY (flight_id, fare_class)
);
```

Vài quyết định đáng nói:

- **Khoá tự nhiên cho sân bay, khoá thay thế cho chuyến bay.** Mã IATA ngắn, ổn định, ai cũng hiểu, nên dùng luôn làm khoá chính. Chuyến bay không có khoá tự nhiên đơn giản (số hiệu bay lặp lại mỗi ngày), nên dùng `flight_id` tự tăng cộng ràng buộc `UNIQUE (flight_no, departure_time)` để chặn nhập trùng.
- **CHECK cho những bất biến rẻ.** Sân bay đi khác sân bay đến, hạ cánh sau cất cánh: hai dòng CHECK chặn được cả lớp bug nhập liệu mà không tốn gì lúc chạy.
- **Trạng thái là text có CHECK.** Dễ đọc khi debug và khi viết báo cáo. Bàn thêm về lưu enum dạng chuỗi, số hay mã ổn định ở [Enum trong database và API](/posts/enum-trong-database-va-api).

:::til[Sơ đồ ghế thuộc cấu hình khoang, không thuộc từng chiếc máy bay hay từng chuyến]{level=senior}
Hai chiếc A321 cùng cấu hình khoang có cùng sơ đồ ghế, nên bảng `seat` khoá theo `aircraft_code` là mẫu hoặc cấu hình, không phải số đăng ký của từng chiếc (như VN-A601). Hệ thống thật tách ba khái niệm: mẫu máy bay, cấu hình khoang (bao nhiêu ghế thương gia, phổ thông, dãy nào có lối thoát hiểm) và tàu bay cụ thể dùng cho vận hành. Khi hãng **đổi tàu** cho một chuyến (equipment swap) sang cấu hình ít ghế hơn, các ghế đã bán không còn tồn tại và phải xếp lại chỗ cho khách. Thiết kế cho phép đổi `aircraft_code` của chuyến và có quy trình chuyển ghế là khác biệt giữa bản demo và hệ thống chạy được.
:::

## 6. Ghế trống: mỗi ghế một dòng hay một bộ đếm

Đây là quyết định trung tâm của cả thiết kế, và cả hai bản v1 lẫn v2 đều để ngỏ hai lựa chọn.

**Phương án A, mỗi ghế mỗi chuyến một dòng:**

```sql
CREATE TABLE seat_availability (
  flight_id   bigint      NOT NULL REFERENCES flight,
  seat_code   text        NOT NULL,
  fare_class  text        NOT NULL,
  status      text        NOT NULL DEFAULT 'AVAILABLE'
              CHECK (status IN ('AVAILABLE', 'HELD', 'BOOKED', 'BLOCKED')),
  booking_id  bigint,                         -- khoá ngoại tới booking, thêm ở phần 3
  held_until  timestamptz,                    -- hạn giữ chỗ khi đang chờ thanh toán
  PRIMARY KEY (flight_id, seat_code),
  CHECK ((status IN ('HELD', 'BOOKED')) = (booking_id IS NOT NULL)),
  CHECK ((status = 'HELD') = (held_until IS NOT NULL))
);
-- sinh dòng khi mở bán chuyến: một dòng cho mỗi ghế trong sơ đồ của mẫu máy bay
INSERT INTO seat_availability (flight_id, seat_code, fare_class)
SELECT f.flight_id, s.seat_code, s.fare_class
FROM flight f JOIN seat s USING (aircraft_code)
WHERE f.flight_id = :newFlightId;
```

Hai CHECK cuối mã hoá bất biến của trạng thái: ghế đang giữ hoặc đã bán thì phải biết của booking nào; ghế đang giữ thì phải có hạn giữ. Không có chúng, một bug quên gán `booking_id` sẽ tạo ra ghế "đã bán cho không ai".

**Phương án B, mỗi chuyến mỗi hạng một bộ đếm:**

```sql
CREATE TABLE flight_inventory (
  flight_id     bigint       NOT NULL REFERENCES flight,
  fare_class    text         NOT NULL,
  capacity      int          NOT NULL CHECK (capacity > 0),
  overbook_rate numeric(4,3) NOT NULL DEFAULT 0 CHECK (overbook_rate BETWEEN 0 AND 0.2),
  sell_limit    int GENERATED ALWAYS AS (floor(capacity * (1 + overbook_rate))::int) STORED,
  booked        int          NOT NULL DEFAULT 0 CHECK (booked >= 0),
  PRIMARY KEY (flight_id, fare_class),
  CHECK (booked <= sell_limit)
);
```

:::tradeoff[Ghế trống theo từng ghế hay theo bộ đếm]{level=senior}
| Tiêu chí | Mỗi ghế một dòng | Một bộ đếm mỗi chuyến, mỗi hạng |
| --- | --- | --- |
| Chọn ghế cụ thể | Có sẵn: mỗi ghế có trạng thái riêng | Không, phải xếp ghế ở bước khác |
| Số dòng | ~180 mỗi chuyến, ~26 triệu/năm với 400 chuyến/ngày | 2–3 mỗi chuyến |
| Tranh chấp khi cao điểm | Rải ra nhiều dòng: hai người đặt hai ghế khác nhau không chặn nhau | Dồn vào **một dòng nóng**: mọi lượt đặt của chuyến xếp hàng trên cùng một khoá |
| Overbooking | Không làm được: không thể bán ghế 12A hai lần | Tự nhiên: chỉ là `sell_limit > capacity` |
| Đếm ghế còn | `count(*)` có index, rẻ nhưng không miễn phí | Đọc một dòng |
| Bất biến "không bán trùng ghế" | Khoá chính `(flight_id, seat_code)` tự bảo đảm | Không áp dụng |

Hãng bay thật thường **kết hợp cả hai**: bán theo bộ đếm theo hạng (cho phép overbooking và chịu tải tốt), còn sơ đồ ghế từng chiếc chỉ dùng cho việc chọn ghế trả phí và check-in. Nếu sản phẩm bắt buộc chọn ghế lúc đặt và không overbook, chọn mỗi ghế một dòng; nếu không cần chọn ghế lúc đặt, bộ đếm đơn giản hơn nhiều.
:::

Với bộ đếm, mọi lượt đặt của một chuyến tranh nhau **một dòng**; trần thông lượng của dòng nóng đó và cách giữ chỗ an toàn cho cả hai phương án là chủ đề của [phần 2](/posts/dat-ve-may-bay-giu-ghe-dong-thoi).

## 7. Overbooking: công thức đúng

Hãng bay bán vượt số ghế vì luôn có một tỉ lệ khách không đến (no-show). Ghi chú gốc của bản v1 viết: máy bay 100 ghế, overbook 10%, chấp nhận đặt nếu `booked_seats < total_seats * overbook_rate`. Công thức này sai theo cả hai cách đọc:

- Nếu `overbook_rate = 0.1`, điều kiện là `booked < 10`: chỉ bán được 10 ghế trên chuyến 100 ghế.
- Nếu hiểu `overbook_rate = 1.1`, điều kiện là `booked < 110`, nhưng nó kiểm tra số đã bán **trước** khi cộng lượt mới. Khi `booked = 109` và đoàn 3 khách đặt, điều kiện đúng và bán thành 112, vượt giới hạn 110.

Công thức đúng:

```text
sell_limit = floor(capacity × (1 + overbook_rate))
chấp nhận lượt đặt q ghế  ⇔  booked + q ≤ sell_limit
```

Đưa thẳng vào câu UPDATE, để kiểm tra và ghi là **một thao tác nguyên tử**:

```sql
UPDATE flight_inventory
SET    booked = booked + :q
WHERE  flight_id = :flightId AND fare_class = :fareClass
  AND  booked + :q <= sell_limit
RETURNING booked;
-- 0 dòng: hết chỗ để bán. 1 dòng: đã giữ q chỗ.
```

`sell_limit` là cột sinh (`GENERATED ALWAYS AS ... STORED`), nên không ai quên áp công thức ở một chỗ khác trong code; `CHECK (booked <= sell_limit)` là lưới an toàn cuối cùng nếu có câu UPDATE nào đó viết sai.

:::pitfall[Công thức overbooking trong ghi chú gốc cho bán sai số ghế]{level=mid}
Điều kiện `booked_seats < total_seats * overbook_rate` sai theo cả hai cách hiểu: với rate = 0,1 thì chuyến 100 ghế chỉ bán được 10 ghế; với rate = 1,1 thì nó kiểm tra số ghế đã bán trước khi cộng lượt mới, nên khi đã bán 109 mà một đoàn 3 khách đặt, điều kiện vẫn đúng và chuyến bị bán thành 112, vượt giới hạn 110. Công thức đúng là `sell_limit = floor(capacity × (1 + rate))` và chấp nhận lượt đặt `q` ghế khi `booked + q ≤ sell_limit`, đặt ngay trong `WHERE` của câu UPDATE để kiểm tra và ghi là một thao tác nguyên tử.
:::

Vài điểm mà người phỏng vấn senior thường hỏi tiếp:

- **Tỉ lệ không phải hằng số.** Nó được ước lượng từ thống kê no-show theo tuyến, giờ bay, mùa, và thường bằng 0 cho hạng thương gia. Lưu theo chuyến và hạng (như `flight_inventory.overbook_rate`) để bộ phận revenue management điều chỉnh được.
- **Overbooking chỉ có nghĩa với mô hình bộ đếm.** Với mỗi ghế một dòng, khoá chính `(flight_id, seat_code)` cấm bán một ghế hai lần; khách overbook chưa có ghế cho tới khi check-in.
- **Giảm tỉ lệ sau khi đã bán** có thể làm `sell_limit` nhỏ hơn `booked`, và câu `UPDATE ... SET overbook_rate = ...` sẽ bị CHECK từ chối. Đó là hành vi đúng (không âm thầm tạo trạng thái vô lý), nhưng cần quy trình: chỉ cho giảm tới mức `booked`, hoặc đóng bán chuyến.

## 8. Index cho các truy vấn chính

Phần bài tập index của khoá học yêu cầu thiết kế index cho schema này. Bắt đầu từ truy vấn, không phải từ bảng:

| Truy vấn | Index | Ghi chú |
| --- | --- | --- |
| Tìm chuyến theo tuyến và ngày | `flight (departure_airport, arrival_airport, departure_time)` | Cột so sánh bằng trước, cột khoảng sau cùng |
| Sơ đồ ghế của một chuyến | Khoá chính `(flight_id, seat_code)` | Có sẵn |
| Đếm ghế trống theo hạng | Partial `(flight_id, fare_class, seat_code) WHERE status = 'AVAILABLE'` | Index nhỏ, cho phép Index Only Scan |
| Tự xếp ghế (`SKIP LOCKED`, [phần 2](/posts/dat-ve-may-bay-giu-ghe-dong-thoi)) | Cùng partial index trên | Đã có thứ tự theo `seat_code` nên không cần Sort |
| Job trả ghế hết hạn | Partial `(held_until) WHERE status = 'HELD'` | Index chỉ chứa ghế đang giữ, rất nhỏ |
| Giá theo chuyến và hạng | Khoá chính của `fare` | Có sẵn |

Chạy thử trên dữ liệu 6.480 chuyến và 1,17 triệu dòng ghế:

```text
-- Tìm chuyến HAN → SGN trong một ngày
Nested Loop (actual rows=12)
  -> Bitmap Heap Scan on flight f (actual rows=12)
       -> Bitmap Index Scan on flight_route_time_idx
            Index Cond: departure_airport = 'HAN' AND arrival_airport = 'SGN'
                        AND departure_time >= ... AND departure_time < ...
  -> Index Scan using fare_pkey on fare fa (actual rows=1 loops=12)

-- Đếm ghế trống của một chuyến
GroupAggregate (actual rows=2)
  -> Index Only Scan using seat_avail_free_idx on seat_availability (actual rows=180)
       Index Cond: flight_id = 100
       Heap Fetches: 0
```

Kế hoạch tìm chuyến vẫn có một bước Sort theo `departure_time` vì planner chọn bitmap scan (bitmap không giữ thứ tự index); với 12 dòng thì không đáng bận tâm. Cách đọc từng dòng của plan có ở [bài EXPLAIN ANALYZE thực hành](/posts/explain-analyze-postgres-thuc-hanh).

:::pitfall[PostgreSQL không tự tạo index cho cột khoá ngoại]{level=mid}
MySQL InnoDB tự tạo index cho cột khoá ngoại nếu chưa có; PostgreSQL thì không. Hậu quả trên schema đặt vé: xoá hoặc cập nhật khoá của một dòng cha (một chuyến bay, một booking) làm PostgreSQL phải quét toàn bộ bảng con để kiểm tra ràng buộc, và các truy vấn JOIN theo khoá ngoại (vé của một booking, dòng tiền của một chiều bay) chạy Seq Scan. Với mỗi khoá ngoại, hỏi "có truy vấn hay thao tác xoá nào đi theo cột này không", nếu có thì tạo index; trên PostgreSQL có thể liệt kê khoá ngoại chưa có index bằng cách so `pg_constraint` với `pg_index`.
:::

:::tradeoff[Partial index theo trạng thái: nhỏ và nhanh, nhưng trả giá khi ghi]{level=senior}
Partial index `WHERE status = 'AVAILABLE'` chỉ chứa ghế còn trống, nên nhỏ dần khi chuyến đầy và rất hợp cho đếm ghế trống và tự xếp ghế. Cái giá: mỗi lần đổi trạng thái, dòng ra hoặc vào index, nên PostgreSQL không dùng được HOT update cho thay đổi đó và phải ghi thêm vào index, tạo thêm dead tuple cần VACUUM. Với tải đặt vé (mỗi ghế đổi trạng thái vài lần trong đời) cái giá này nhỏ. Với cột trạng thái đổi liên tục (hàng đợi công việc hàng nghìn lần mỗi giây) thì phải đo, và theo dõi `n_dead_tup` và tần suất autovacuum của bảng. MySQL không có partial index nên dùng index ghép bắt đầu bằng `(flight_id, status)`.
:::

Về kích thước dài hạn: bảng ghế theo chuyến tăng ~26 triệu dòng mỗi năm và gần như chỉ đọc sau khi chuyến bay cất cánh. Có thể partition theo tháng khởi hành (thêm cột `departure_date` vào bảng để làm khoá partition) và detach hoặc lưu trữ partition cũ, xem [JOIN và partition](/posts/join-algorithm-va-partition) và [xoá dữ liệu cũ an toàn](/posts/xoa-du-lieu-cu-an-toan).

## Bài tập

### Bài 1: Viết câu quan hệ cho chuyến nối chuyến

Đề: khách đi Hà Nội → Đà Nẵng → Phú Quốc trên hai chuyến bay, một vé hành trình. Viết các câu quan hệ (hai chiều) và chỉ ra bảng nào trong thiết kế cần đổi.

Lời giải:

- "Một chiều bay (direction) gồm một hoặc nhiều **chặng** (segment)"; "một chặng thuộc đúng một chiều bay". 1–N.
- "Một chặng dùng đúng một chuyến bay"; "một chuyến bay là chặng của nhiều booking". N–1.
- "Một vé có nhiều phiếu chặng (coupon), mỗi chặng một phiếu"; "một phiếu thuộc một vé".

Đổi thiết kế: `booking_direction.flight_id` không còn đủ; thêm bảng `booking_segment (bd_id, seq_no, flight_id)` và chuyển việc giữ ghế, xuất phiếu chặng sang mức segment. Đây cũng là lý do một cột `direction` 0/1 không mở rộng được cho hành trình nhiều thành phố (bàn ở [phần 3](/posts/dat-ve-may-bay-booking-ledger-lich-su)).

### Bài 2: Thiết kế index cho schema đặt vé

Đề (bài tập về nhà của phần index): cho năm truy vấn: (a) tìm chuyến theo tuyến, ngày; (b) ghế trống của chuyến theo hạng; (c) booking của một user, mới nhất trước; (d) danh sách hành khách của một chuyến; (e) booking chờ thanh toán đã quá hạn. Đề xuất index và giải thích.

Lời giải:

| Truy vấn | Index |
| --- | --- |
| (a) | `flight (departure_airport, arrival_airport, departure_time)`; so bằng trước, khoảng cuối |
| (b) | Partial `seat_availability (flight_id, fare_class, seat_code) WHERE status = 'AVAILABLE'` |
| (c) | `booking (user_id, created_at DESC)`; trả trang đầu không cần Sort |
| (d) | `ticket (flight_id)` hoặc dùng luôn index duy nhất `(flight_id, seat_code)` nếu mọi vé đều có ghế |
| (e) | Partial `booking (expires_at) WHERE status = 'PENDING_PAYMENT'` |

Thêm: index cho mọi khoá ngoại có truy vấn đi theo (PostgreSQL không tự tạo), và kiểm chứng bằng `EXPLAIN (ANALYZE, BUFFERS)` trên dữ liệu có kích thước thật, không phải bảng 10 dòng. Phần (c), (d), (e) dùng bảng ở [phần 3](/posts/dat-ve-may-bay-booking-ledger-lich-su).

### Bài 3: Đoàn khách và overbooking

Đề: chuyến có 168 ghế phổ thông, tỉ lệ overbook 5%, đã bán 175. Một đoàn 3 khách đặt. Hệ thống trả gì với công thức trong ghi chú gốc và với công thức đúng? Viết câu SQL.

Lời giải: `sell_limit = floor(168 × 1,05) = 176`. Công thức gốc hiểu theo hệ số 1,05 kiểm tra `175 < 176,4`, đúng, và bán thành 178, vượt 2 ghế. Công thức đúng kiểm tra `175 + 3 ≤ 176`, sai, từ chối. SQL là câu UPDATE ở mục 7 với `:q = 3`, trả 0 dòng. Nếu muốn bán một phần cho đoàn thì đó là quyết định sản phẩm (thường là không: đoàn muốn đi cùng nhau).

## Câu hỏi phỏng vấn

### Junior

:::interview[Vì sao chuyến bay có hai khoá ngoại tới bảng sân bay?]{level=junior}
Vì có hai quan hệ khác nhau: sân bay khởi hành và sân bay hạ cánh. Mỗi quan hệ dựa trên một cột, đọc được thành câu riêng ("một chuyến có đúng một sân bay khởi hành", "một chuyến có đúng một sân bay hạ cánh"). Thêm `CHECK (departure_airport <> arrival_airport)` để chặn dữ liệu vô lý.
:::

:::interview[Vì sao lưu hành khách của booking bằng bảng trung gian chứ không phải một cột?]{level=junior}
Quan hệ booking với hành khách là N–N: một booking nhiều khách, một khách đi nhiều booking. Một cột chứa danh sách vi phạm 1NF, không đặt được khoá ngoại, khó truy vấn "khách này đã đi những chuyến nào". Bảng `booking_passenger (booking_id, passenger_id)` với khoá chính ghép giải quyết cả ba.
:::

:::interview[Overbooking là gì và tính giới hạn bán thế nào?]{level=junior}
Bán nhiều vé hơn số ghế vì biết trước một tỉ lệ khách sẽ không đến. Giới hạn bán là `floor(capacity × (1 + rate))`, và một lượt đặt q ghế chỉ được nhận khi `booked + q ≤ sell_limit`. Phải cộng q của lượt mới vào trước khi so, không phải so số đã bán.
:::

### Mid

:::interview[Nên lưu ghế trống theo từng ghế hay theo bộ đếm?]{level=mid}
Từng ghế: chọn ghế được, tranh chấp rải ra nhiều dòng, khoá chính chống bán trùng ghế, nhưng nhiều dòng và không overbook được. Bộ đếm: đơn giản, overbook tự nhiên, nhưng mọi lượt đặt của chuyến tranh nhau một dòng nóng. Hãng bay hay kết hợp: bán theo bộ đếm theo hạng, chọn ghế và check-in theo sơ đồ ghế.
:::

:::interview[Vì sao lưu giờ cất cánh, hạ cánh bằng timestamptz thay vì giờ địa phương?]{level=mid}
Chuyến bay nối hai múi giờ. Lưu giờ địa phương không kèm múi thì phép trừ ra sai thời gian bay và CHECK "hạ cánh sau cất cánh" có thể sai với chuyến bay về phía tây. Lưu thời điểm tuyệt đối (`timestamptz`, hoặc UTC trong `DATETIME` của MySQL), lưu múi giờ IANA trên bảng sân bay, đổi sang giờ địa phương khi hiển thị.
:::

:::interview[Thiết kế index cho truy vấn tìm chuyến theo tuyến và ngày thế nào?]{level=mid}
`(departure_airport, arrival_airport, departure_time)`: hai cột so sánh bằng đứng trước, cột khoảng thời gian đứng cuối, vì sau cột khoảng thì các cột phía sau không còn dùng để thu hẹp được. Kiểm chứng bằng EXPLAIN ANALYZE trên dữ liệu thật; với kết quả vài chục dòng, Bitmap Index Scan rồi Sort nhỏ là bình thường.
:::

### Senior

:::interview[Ghi chú gốc nói chấp nhận đặt nếu booked < total × rate. Bạn review thế nào?]{level=senior}
Sai theo cả hai cách hiểu: rate 0,1 thì chỉ bán 10% số ghế; rate 1,1 thì so số đã bán trước khi cộng lượt mới, đoàn nhiều khách làm vượt giới hạn. Sửa thành `booked + q ≤ floor(capacity × (1 + rate))`, đặt trong WHERE của UPDATE cho nguyên tử, đưa giới hạn vào cột sinh và thêm `CHECK (booked <= sell_limit)` làm lưới an toàn. Bàn thêm: rate theo chuyến và hạng, hạng thương gia bằng 0, và quy trình khi giảm rate xuống dưới số đã bán.
:::

:::interview[Sân bay dùng khoá tự nhiên, chuyến bay dùng khoá thay thế. Vì sao không thống nhất một kiểu?]{level=senior}
Chọn theo tính chất dữ liệu, không theo quy ước cứng. Mã IATA ngắn, ổn định, có nghĩa với mọi người và hệ thống ngoài, nên làm khoá chính tốt và tránh JOIN chỉ để hiển thị mã. Chuyến bay không có khoá tự nhiên gọn (số hiệu lặp mỗi ngày, giờ cất cánh có thể đổi khi delay), nên dùng id tự tăng làm khoá và `UNIQUE (flight_no, departure_time)` để chặn trùng. Nếu một khoá tự nhiên có thể đổi (lịch bay đổi giờ) thì nó không nên là khoá chính được tham chiếu từ hàng triệu dòng.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| cardinality | /ˌkɑːr.dɪˈnæl.ə.ti/ | bản số của quan hệ | "I write each relationship as a sentence with its cardinality in both directions." |
| reference data | /ˈref.ər.əns ˈdeɪ.tə/ | dữ liệu tham chiếu | "Airports and aircraft are reference data; they change rarely and cache well." |
| seat inventory | /siːt ˈɪn.vən.tɔːr.i/ | tồn kho ghế | "Seat inventory is the only table under real contention." |
| overbooking | /ˌoʊ.vərˈbʊk.ɪŋ/ | bán vượt số ghế | "Overbooking only makes sense with a counter, not with seat-level rows." |
| no-show | /ˈnoʊ ʃoʊ/ | khách không đến | "The overbooking rate comes from no-show statistics per route." |
| partial index | /ˈpɑːr.ʃəl ˈɪn.deks/ | index một phần | "A partial index on available seats stays small as the flight fills up." |
| equipment swap | /ɪˈkwɪp.mənt swɑːp/ | đổi tàu bay | "An equipment swap can remove seats that were already sold." |
| natural key | /ˈnætʃ.ər.əl kiː/ | khoá tự nhiên | "The IATA code is a stable natural key, so it can be the primary key." |
| surrogate key | /ˈsɝː.ə.ɡət kiː/ | khoá thay thế | "Flights use a surrogate key plus a unique constraint on flight number and departure time." |
| generated column | /ˈdʒen.ə.reɪ.tɪd ˈkɑː.ləm/ | cột sinh | "The sell limit is a generated column, so the formula lives in one place." |

---

Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
