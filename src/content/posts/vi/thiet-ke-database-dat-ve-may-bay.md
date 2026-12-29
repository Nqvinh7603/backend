---
title: "Thiết kế database đặt vé máy bay: quan hệ, ghế trống và overbooking"
description: "Bảng booking đầu tiên chạy được cho tới khách đầu tiên mua vé khứ hồi. Đọc từng quan hệ theo cả hai chiều trước khi vẽ, chọn cách lưu ghế trống, và viết điều kiện bán vượt số ghế sao cho đoàn ba người không lọt qua."
date: 2026-11-18
area: database
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [data-modeling, er-diagram, seat-inventory, overbooking, composite-index]
---

> Cụm bài **Thiết kế database đặt vé máy bay**: **1. Chuyến bay, ghế và overbooking** · [2. Giữ ghế khi đặt đồng thời](/posts/dat-ve-may-bay-giu-ghe-dong-thoi) · [3. Booking, ledger và lịch sử](/posts/dat-ve-may-bay-booking-ledger-lich-su)

:::summary
Trước khi vẽ bảng, viết mỗi quan hệ thành một câu rồi đọc ngược lại, chỗ nào phải nói "còn tuỳ" thì cần thêm một bảng ở giữa. Ghế trống có thể lưu mỗi ghế một dòng hoặc một con số cho mỗi hạng, và chỉ cách thứ hai bán vượt được. Khi bán vượt, cộng số khách mới vào trước rồi mới so với giới hạn, ngay trong câu `UPDATE`.
:::

::::sheet
### Xác định bản số (cardinality) theo cả hai chiều
Viết mỗi quan hệ thành một câu có **bản số** (một hay nhiều) rồi đọc ngược lại, vì lỗi thường lộ ra ở chiều ngược.

- "Một chuyến có nhiều booking" là đúng
- "Một booking thuộc một chuyến" sai với vé khứ hồi
- Câu trả lời "còn tuỳ" cần bảng trung gian
- Chuyến bay có hai foreign key tới sân bay

### Chọn khoá chính cho bảng sân bay và chuyến bay
Sân bay ít thay đổi nên dùng mã IATA làm natural key. Chuyến bay cần **surrogate key** vì số hiệu lặp lại mỗi ngày.

| Quyết định | Lý do |
| --- | --- |
| `airport_code char(3)` làm khoá | Ngắn, ổn định, ai cũng hiểu |
| `flight_id` identity | Số hiệu bay lặp mỗi ngày |
| Giờ bay `timestamptz` | Tuyến qua nhiều múi giờ |
| `CHECK (arrival_time > departure_time)` | Chặn lỗi nhập liệu |

### Lưu từng ghế hay dùng bộ đếm theo hạng
Mỗi ghế một dòng thì khách chọn được chỗ và không ghế nào bán hai lần. Bộ đếm cho phép bán vượt, nhưng mọi lượt đặt cùng sửa một dòng.

| | Mỗi ghế một dòng | Bộ đếm theo hạng |
| --- | --- | --- |
| Chọn ghế | Có sẵn | Xếp chỗ ở bước sau |
| Contention | Chia ra nhiều dòng | Dồn vào một dòng (hot row) |
| Overbooking | Không làm được | Đặt giới hạn trên số ghế |

### Điều kiện overbooking trong câu UPDATE
Hãng bán vượt số ghế (**overbooking**) vì luôn có khách không đến. Giới hạn là `floor(capacity × (1 + rate))`, và phải cộng khách mới trước khi so.

```sql
UPDATE flight_inventory
SET    booked = booked + :q
WHERE  flight_id = :flightId
  AND  fare_class = :fareClass
  AND  booked + :q <= sell_limit
RETURNING booked;
-- 0 dòng: hết chỗ để bán
```

### Composite index và partial index cho đặt vé
Trong index, cột so bằng đứng trước, cột lấy theo khoảng đứng cuối. Ghế trống và ghế đang giữ dùng **partial index**.

```mermaid
flowchart TD
  Q["Tìm chuyến theo tuyến, ngày"] --> I["(departure_airport, arrival_airport, departure_time)"]
  S["Đếm ghế trống"] --> P["Partial WHERE status = 'AVAILABLE'"]
  H["Job trả ghế hết hạn"] --> J["Partial (held_until) WHERE status = 'HELD'"]
```

### Ghi nhớ
- Đọc mỗi quan hệ cả hai chiều trước khi vẽ.
- Lưu thời điểm tuyệt đối, để múi giờ IANA ở bảng sân bay.
- Hãng bay bán theo bộ đếm, dùng sơ đồ ghế khi chọn chỗ.
- `CHECK (booked <= sell_limit)` là lớp chặn cuối.
### Điểm phỏng vấn
- Sao hành khách không là một cột? → Một cột chứa danh sách là vi phạm 1NF.
- Lưu từng ghế hay bộ đếm? → Chọn ghế thì lưu từng ghế, bán vượt thì dùng bộ đếm.
- `booked < total × rate` sai ở đâu? → Nó so trước khi cộng, nên đoàn khách vượt giới hạn.
### Lỗi thường gặp
- Lưu giờ bay địa phương bằng `timestamp without time zone`.
- Quên index cho foreign key, nên xoá dòng cha phải quét bảng con.
- Gắn booking với đúng một chuyến, nên không lưu được vé khứ hồi.
::::

Bảng `booking` đầu tiên của trang bán vé có cột `flight_id`, `passengers` và `amount`. Nó chạy đúng cho tới khách đầu tiên mua vé khứ hồi. Team thêm cột `return_flight_id`. Tuần sau có khách muốn đổi riêng chiều về, rồi có đoàn 12 người mà cột `passengers` là một chuỗi tên nối bằng dấu phẩy.

Mấy chỗ này đều nhìn ra được từ trước, chỉ cần viết quan hệ thành câu.

## Đọc quan hệ giữa các bảng theo cả hai chiều

"Một chuyến bay có nhiều booking." Nghe đúng. Đọc ngược: "một booking thuộc một chuyến bay". Sai ngay với vé khứ hồi. Lỗi thường lộ ra ở chiều ngược, nên câu nào cũng phải đọc hai lần. Khi phải trả lời "còn tuỳ" thì giữa hai bảng cần một bảng nữa, ở đây là `booking_direction`, mỗi chiều bay một dòng. Hành khách cũng vậy, một booking có nhiều người, nên họ nằm ở bảng `booking_passenger`.

```mermaid
erDiagram
    AIRPORT ||--o{ FLIGHT : "khởi hành / hạ cánh"
    AIRCRAFT ||--o{ FLIGHT : "bay"
    AIRCRAFT ||--o{ SEAT : "có"
    FLIGHT ||--o{ SEAT_AVAILABILITY : "từng ghế"
    FLIGHT ||--o{ FLIGHT_INVENTORY : "bộ đếm theo hạng"
```

Giữa chuyến bay và sân bay có hai câu, "cất cánh từ" và "hạ cánh ở", nên `flight` có hai khoá ngoại. Sân bay dùng luôn mã IATA như `HAN` làm khoá chính, vì nó ngắn và gần như không đổi. Chuyến bay thì cần id riêng, vì số hiệu lặp lại mỗi ngày. Giá vé phải chép vào booking lúc mua, đừng trỏ sang bảng giá, kẻo tháng sau tăng giá là hoá đơn cũ đổi theo.

## Lưu giờ bay bằng timestamptz để không lệch múi giờ

Hà Nội đi Tokyo bay 5 tiếng. Lưu giờ địa phương ở hai đầu, không kèm múi giờ, rồi trừ cho nhau thì ra 7, vì giờ Tokyo sớm hơn giờ Hà Nội 2 tiếng. Lưu giờ bay bằng `timestamptz`, tức là một thời điểm chung cho cả thế giới, còn múi giờ như `Asia/Tokyo` để ở bảng sân bay và chỉ dùng khi hiển thị. Thêm `CHECK (arrival_time > departure_time)` để bắt lỗi nhập liệu.

## Lưu ghế trống theo từng dòng hay bằng bộ đếm

Đây là quyết định lớn nhất của cả schema. Khoảng 400 chuyến mỗi ngày, mỗi chuyến 180 ghế, là 26 triệu dòng một năm nếu mỗi ghế một dòng. Chừng đó PostgreSQL chịu được. Điều phải tính kỹ là lúc cao điểm, khi nhiều người cùng đặt một chuyến.

Lưu từng ghế thì khách chọn được 12A, và người mua rải ra 180 dòng nên ít chờ nhau. Khoá chính `(flight_id, seat_code)` không cho bán 12A hai lần, và cũng vì vậy mà không bán vượt được. Lưu một bộ đếm cho mỗi hạng, tức là một con số đã bán, thì bán vượt chỉ là đặt giới hạn cao hơn số ghế, đổi lại mọi lượt đặt đều sửa cùng một dòng.

Hãng bay thường dùng cả hai: bán theo bộ đếm, còn sơ đồ ghế dành cho lúc chọn chỗ trả thêm tiền hoặc check-in. Hệ thống nhỏ, không bán vượt, thì mình chỉ lưu từng ghế.

## Điều kiện overbooking sai khi một lượt đặt nhiều khách

Luôn có khách mua rồi không tới, nên chuyến 100 ghế được bán tới 110 vé. Bản đầu kiểm bằng `booked_seats < total_seats * overbook_rate`, với hệ số 1,1. Đã bán 109, một đoàn ba người đặt: 109 nhỏ hơn 110, cho qua, thành 112. Câu đó so trước khi cộng. Test với từng khách một thì không bao giờ thấy.

```text
sell_limit = floor(capacity × (1 + overbook_rate))
booked + q ≤ sell_limit
```

Giới hạn để database tự tính trong một cột, còn điều kiện nằm ngay trong câu ghi, để không request nào đổi được số vé giữa lúc kiểm và lúc ghi:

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

Trả về 0 là hết chỗ cho đoàn đó. Có nên bán cho họ một vé còn lại không thì phải hỏi bên kinh doanh, thường là không. Cách xử lý khi nhiều người đặt cùng lúc nằm ở [phần 2](https://steelreed.com/posts/dat-ve-may-bay-giu-ghe-dong-thoi/).

## Tạo index theo truy vấn tìm chuyến và đếm ghế trống

Câu chạy nhiều nhất là tìm chuyến theo tuyến và ngày, nên index là `(departure_airport, arrival_airport, departure_time)`: hai cột so bằng đứng trước, cột lấy theo khoảng đứng cuối. Đếm ghế trống thì dùng index chỉ chứa ghế trống, `WHERE status = 'AVAILABLE'`, chuyến càng đầy nó càng nhỏ. Job trả ghế hết hạn cũng có một index như vậy trên `held_until`.

PostgreSQL không tự tạo index cho khoá ngoại. Bảng con lớn mà quên thì mỗi lần xoá một dòng cha là quét cả bảng con.

## Bài tập

### Bài 1: Lưu vé nối chuyến có nhiều chặng bay

Khách bay Hà Nội, Đà Nẵng rồi Phú Quốc trên hai chuyến, chung một vé. AI đề nghị thêm cột `connecting_flight_id` vào `booking_direction`. Viết các câu quan hệ theo cả hai chiều, rồi nói xem bạn có nhận đề nghị này không.

::::deep[Lời giải Bài 1]
Một chiều bay gồm một hoặc nhiều chặng, một chặng thuộc đúng một chiều bay. Một chặng dùng một chuyến, một chuyến là chặng của nhiều booking.

Câu đầu có chữ "nhiều", mà cột `connecting_flight_id` chỉ chứa được một, nên hành trình ba chặng đầu tiên là hỏng. Đây lại đúng là lỗi `return_flight_id` ở đầu bài. Thêm bảng `booking_segment (bd_id, seq_no, flight_id)`, `seq_no` là thứ tự chặng, rồi chuyển việc giữ ghế xuống từng chặng, vì mỗi chuyến khách ngồi một ghế khác.
::::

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
