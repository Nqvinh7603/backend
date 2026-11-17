---
title: "Pet project đặt phòng khách sạn: từ yêu cầu mơ hồ đến kế hoạch triển khai Spring Boot"
description: "Phân tích yêu cầu, thiết kế entity, ERD, danh sách API và kế hoạch triển khai Spring Boot cho một hệ thống đặt phòng khách sạn, nhìn từ góc độ senior."
date: 2026-11-17
area: system-design
level: mid
kind: practice
series: backend-fundamentals
tags: [requirements-analysis, erd, overbooking, idempotency-key, conditional-update, testcontainers]
---

Học xong Java, database, REST API, ORM... thì bước tiếp theo là ghép chúng lại thành một sản phẩm. Phần thực hành của khoá chọn một bài toán quen thuộc: **hệ thống đặt phòng khách sạn** (kiểu Booking.com, Agoda thu nhỏ). Đề bài chỉ vài dòng: "người dùng tìm khách sạn theo địa điểm, số người và ngày ở; xem chi tiết khách sạn cùng các loại phòng; rồi đặt phòng".

Đọc thì đơn giản, nhưng đây chính là dạng yêu cầu mơ hồ mà junior hay lao vào code ngay, còn senior thì dừng lại hỏi. Bài này đi theo đúng quy trình: **phân tích yêu cầu → thiết kế (entity, ERD, API) → kế hoạch triển khai bằng Spring Boot → chiến lược test**. Phần chữa bài tập Java/SQL và ôn tập phỏng vấn của buổi thực hành mình tách sang [phần 2](/posts/pet-project-thuc-hanh-phan-2).

## 1. Phân tích yêu cầu: biến câu chữ mơ hồ thành đặc tả

### 1.1 Bức tranh tổng thể

Hệ thống có hai loại client (web và mobile app) cùng gọi một backend, backend lưu dữ liệu vào MySQL.

```mermaid
flowchart LR
  Web[Web frontend] --> API[Backend<br/>Spring Boot]
  Mobile[Mobile app] --> API
  API --> DB[(MySQL)]
```

Ba chức năng cốt lõi được giao:

1. **Tìm khách sạn** theo địa điểm, số người ở mỗi phòng, ngày check-in và check-out.
2. **Xem thông tin một khách sạn**, kèm danh sách loại phòng.
3. **Đặt phòng.**

### 1.2 Senior làm gì với một yêu cầu như vậy?

Việc đầu tiên không phải mở IDE mà là **liệt kê những gì chưa rõ** và đi hỏi (product owner, BA, hoặc tự quyết và ghi lại giả định nếu là pet project). Những câu hỏi mình sẽ đặt:

| Chủ đề | Câu hỏi | Giả định mình chọn cho pet project |
| --- | --- | --- |
| Tìm kiếm | "Địa điểm" là thành phố, quận, hay toạ độ + bán kính? | Thành phố (khớp chính xác, không phân biệt hoa thường). Bán kính để giai đoạn sau. |
| Tìm kiếm | "Số người" là cho mỗi phòng hay cả đoàn? Đặt nhiều phòng được không? | `sleeps` = số người tối đa mỗi phòng; một booking có thể đặt nhiều phòng cùng loại. |
| Tìm kiếm | Kết quả sắp xếp theo gì? Có phân trang không? | Mặc định theo giá thấp nhất tăng dần; phân trang 20 kết quả/trang. |
| Giá | Giá có thay đổi theo ngày (cuối tuần, mùa cao điểm) không? | Có — giá lưu theo từng đêm. |
| Giá | Tiền tệ? Thuế, phí? | Một tiền tệ (VND); phí dịch vụ cố định theo %; coupon giảm theo % hoặc số tiền. |
| Đặt phòng | Có thanh toán online không? Giữ phòng bao lâu nếu chưa trả tiền? | Giai đoạn 1: thanh toán tại khách sạn hoặc giả lập; booking `PENDING` hết hạn sau 15 phút nếu chưa xác nhận. |
| Đặt phòng | Khách có cần đăng nhập không? | Cần đăng nhập; thông tin liên hệ có thể khác chủ tài khoản (đặt hộ). |
| Đặt phòng | Huỷ phòng? Hoàn tiền? | Huỷ miễn phí trước ngày check-in 24h — để giai đoạn 2. |
| Quy mô | Bao nhiêu khách sạn, bao nhiêu lượt tìm/giây? | 10.000 khách sạn, 50 req/s tìm kiếm lúc cao điểm, 5 booking/s. |
| Ngày giờ | Ngày check-in theo múi giờ nào? | Ngày theo múi giờ của khách sạn, kiểu `LocalDate`, định dạng ISO `yyyy-MM-dd`. |

Câu hỏi quan trọng nhất và hay bị bỏ qua: **"Hai người cùng đặt căn phòng cuối cùng thì sao?"** Câu trả lời định hình toàn bộ thiết kế dữ liệu ở phần sau.

### 1.3 Phạm vi (scope)

- **Trong phạm vi:** tìm kiếm, xem chi tiết, đặt phòng, áp coupon, đánh giá khách sạn, quản lý dữ liệu khách sạn (admin, dạng đơn giản).
- **Ngoài phạm vi giai đoạn 1:** thanh toán thật, huỷ/hoàn tiền, đa tiền tệ, tìm theo bản đồ, gợi ý cá nhân hoá.

Ghi rõ "ngoài phạm vi" quan trọng không kém "trong phạm vi": nó ngăn scope creep và là thứ để chỉ vào khi ai đó hỏi "sao chưa có X?".

### 1.4 User story và tiêu chí chấp nhận (BDD)

Viết tiêu chí chấp nhận dạng Given / When / Then giúp yêu cầu **kiểm chứng được** — và về sau chuyển thẳng thành test.

**Story 1 — Tìm khách sạn.** *Là khách, tôi muốn tìm khách sạn còn phòng ở một thành phố trong khoảng ngày cụ thể, để chọn nơi ở.*

```gherkin
Scenario: Tìm thấy khách sạn còn phòng
  Given khách sạn "Lotus" ở Hanoi có loại phòng Deluxe (sleeps = 2) còn 3 phòng mỗi đêm từ 2026-12-01 đến 2026-12-03
  When tôi gọi GET /api/v1/hotels?city=hanoi&sleeps=2&checkin=2026-12-01&checkout=2026-12-03
  Then response 200 chứa "Lotus" với giá thấp nhất mỗi đêm của các loại phòng phù hợp

Scenario: Một đêm hết phòng thì không hiện
  Given Deluxe của "Lotus" đã kín phòng đêm 2026-12-02
  When tôi tìm từ 2026-12-01 đến 2026-12-03
  Then "Lotus" không xuất hiện (trừ khi còn loại phòng khác phù hợp)

Scenario: Ngày không hợp lệ
  When tôi tìm với checkout <= checkin, hoặc checkin trong quá khứ, hoặc ở quá 30 đêm
  Then response 400 với mô tả lỗi theo từng trường
```

**Story 2 — Xem chi tiết khách sạn.**

```gherkin
Scenario: Khách sạn tồn tại
  When tôi gọi GET /api/v1/hotels/42
  Then response 200 có tên, mô tả, tiện ích, ảnh, địa chỉ, điểm đánh giá và danh sách loại phòng

Scenario: Khách sạn không tồn tại hoặc đã ngừng hoạt động
  When tôi gọi GET /api/v1/hotels/999
  Then response 404
```

**Story 3 — Đặt phòng.**

```gherkin
Scenario: Đặt thành công
  Given Deluxe còn ít nhất 2 phòng mỗi đêm từ 2026-12-01 đến 2026-12-03
  When tôi POST /api/v1/bookings đặt 2 phòng Deluxe cho 2 đêm đó
  Then response 201 có booking id, trạng thái PENDING và tổng tiền đã tính phí, giảm giá
  And số phòng còn trống mỗi đêm giảm đi 2

Scenario: Không đủ phòng
  Given Deluxe chỉ còn 1 phòng đêm 2026-12-02
  When tôi đặt 2 phòng
  Then response 409 và không đêm nào bị trừ phòng

Scenario: Hai người tranh căn phòng cuối cùng
  Given Deluxe còn đúng 1 phòng
  When hai request đặt 1 phòng đến đồng thời
  Then đúng một request nhận 201, request còn lại nhận 409

Scenario: Gửi lại cùng một request (mạng chập chờn)
  Given tôi đã đặt thành công với Idempotency-Key "abc"
  When tôi gửi lại đúng request đó với cùng key
  Then tôi nhận lại booking cũ, không có booking thứ hai

Scenario: Coupon hết lượt hoặc không đủ điều kiện
  When tôi đặt với coupon đã hết số lượng
  Then response 422 và booking không được tạo
```

### 1.5 Yêu cầu phi chức năng (NFR) — phải đo được

"Hệ thống phải nhanh và ổn định" là câu vô nghĩa khi review. Mỗi NFR cần một con số và cách đo:

| Loại | Yêu cầu | Cách kiểm chứng |
| --- | --- | --- |
| Hiệu năng | API tìm kiếm p95 < 300 ms ở 50 req/s với 10.000 khách sạn | Load test (k6/Gatling) trên dữ liệu seed |
| Hiệu năng | API đặt phòng p95 < 500 ms | Load test |
| Đúng đắn | **Không bao giờ overbooking** — tổng phòng đã đặt mỗi đêm ≤ tổng phòng | Test đồng thời + constraint trong DB |
| Đúng đắn | Đặt phòng idempotent theo `Idempotency-Key` trong 24h | Integration test |
| Sẵn sàng | 99,9% mỗi tháng (~43 phút downtime) | Uptime monitor |
| Bảo mật | Chỉ chủ booking (hoặc admin) xem được booking; không log thông tin liên hệ dạng rõ | Test phân quyền, review log |
| Dữ liệu | Giá trong booking là ảnh chụp tại thời điểm đặt, không đổi khi khách sạn đổi giá | Unit + integration test |
| Vận hành | Mọi request có trace id; có metric số booking thành công/thất bại | Dashboard |

## 2. Thiết kế dữ liệu

### 2.1 Thực thể và quan hệ

Từ yêu cầu, rút ra các danh từ chính:

- **Hotel** — khách sạn: tên, mô tả, tiện ích, hạng sao/điểm, ảnh, trạng thái.
- **Location** — địa chỉ của khách sạn: đường, thành phố, tỉnh, quốc gia, mã bưu điện, địa điểm lân cận. Quan hệ **1–1** với Hotel.
- **RoomType** — loại phòng của một khách sạn: tên, mô tả, ảnh, tiện ích, số người tối đa (`sleeps`), giá. **Hotel 1–N RoomType.**
- **User** — người dùng: tên, email, số điện thoại, quốc gia.
- **Booking** — một lần đặt: ai đặt, khách sạn nào, loại phòng nào, ngày đến/đi, số đêm, số phòng, giá mỗi đêm tại thời điểm đặt, giá gốc, phí, tổng giảm giá, giá cuối, phương thức thanh toán, thông tin liên hệ. **User 1–N Booking.**
- **Coupon** — mã giảm giá: loại (theo % hoặc số tiền cố định), giá trị, điều kiện, số lượng. **Booking N–M Coupon** qua bảng nối `booking_coupon`.
- **Review** — đánh giá: người viết, khách sạn, loại phòng, điểm, nội dung. **Hotel 1–N Review**, **User 1–N Review.**

Thiết kế gốc trong khoá đã có vài quyết định rất đúng mà mình muốn nhấn mạnh: **booking lưu lại giá mỗi đêm và các thành phần giá** (không join sang giá hiện tại của RoomType), **thông tin liên hệ tách khỏi user** (đặt hộ người khác), có cột `version` và cột audit (`created_at/by`, `updated_at/by`) trên Hotel.

### 2.2 Review thiết kế: chỗ nào sẽ vỡ khi lên production?

Đây là phần một senior thêm vào. Mình đề xuất 5 thay đổi:

:::pitfall[Một cột available_rooms không trả lời được "còn phòng từ ngày A đến ngày B"]{level=mid}
**(1) Một cột `available_rooms` trên RoomType không trả lời được câu hỏi "còn phòng từ ngày A đến ngày B không".** Số phòng trống khác nhau theo từng đêm. Nếu chỉ có một con số, booking tháng 12 sẽ "ăn" phòng của tháng 1. Giải pháp: bảng **`room_inventory`** — mỗi dòng là *một loại phòng × một đêm*, có tổng số phòng, số đã đặt và **giá của đêm đó** (giải quyết luôn chuyện "giá thay đổi theo thời gian").
:::

**(2) Thiếu trạng thái booking.** Cần `status`: `PENDING → CONFIRMED → CHECKED_IN → COMPLETED`, hoặc `CANCELLED`/`EXPIRED`. Không có trạng thái thì không làm được hết hạn giữ phòng, huỷ phòng, hay "chỉ người đã ở mới được review".

:::tradeoff[Ảnh và tiện ích: cột text, bảng riêng hay cột JSON]{level=mid}
**(3) Ảnh và tiện ích không nên là một cột text.** Danh sách ảnh nhồi vào một cột (chuỗi phân cách bằng dấu phẩy) vi phạm 1NF, không truy vấn được ("khách sạn có hồ bơi"). Tách thành `hotel_image` và bảng tiện ích `amenity` + bảng nối. Nếu thực sự chỉ đọc/ghi nguyên khối, cột `JSON` của MySQL là phương án chấp nhận được.
:::

**(4) Review nên gắn với booking.** Thêm `booking_id` (unique) để mỗi lần ở chỉ review một lần và chặn review "ảo".

:::pitfall[Tiền phải dùng DECIMAL, không dùng FLOAT/DOUBLE]{level=junior}
**(5) Tiền dùng `DECIMAL`, không dùng `FLOAT/DOUBLE`.** Và tách rõ `coupon_type` + `discount_value` thay vì hai cột "tỉ lệ" và "số tiền" mà cột này có nghĩa thì cột kia bỏ trống.
:::

### 2.3 ERD

```mermaid
erDiagram
  HOTEL ||--|| LOCATION : "nằm ở"
  HOTEL ||--o{ ROOM_TYPE : "có"
  ROOM_TYPE ||--o{ ROOM_INVENTORY : "theo từng đêm"
  HOTEL ||--o{ HOTEL_IMAGE : "có"
  USER ||--o{ BOOKING : "đặt"
  HOTEL ||--o{ BOOKING : "nhận"
  ROOM_TYPE ||--o{ BOOKING : "được đặt"
  BOOKING ||--o{ BOOKING_COUPON : "áp dụng"
  COUPON ||--o{ BOOKING_COUPON : "được dùng"
  USER ||--o{ REVIEW : "viết"
  HOTEL ||--o{ REVIEW : "được đánh giá"
  BOOKING ||--o| REVIEW : "sinh ra"

  HOTEL {
    bigint id PK
    varchar name
    text description
    decimal rating
    varchar status
    int version
    datetime created_at
    varchar created_by
    datetime updated_at
    varchar updated_by
  }
  LOCATION {
    bigint hotel_id PK, FK
    varchar street
    varchar city
    varchar province
    varchar country
    varchar postal_code
    varchar nearby
  }
  ROOM_TYPE {
    bigint id PK
    bigint hotel_id FK
    varchar name
    int sleeps
    decimal base_price
  }
  ROOM_INVENTORY {
    bigint room_type_id PK, FK
    date stay_date PK
    int total_rooms
    int booked_rooms
    decimal price
  }
  USER {
    bigint id PK
    varchar name
    varchar email UK
    varchar phone
    varchar country
  }
  BOOKING {
    bigint id PK
    bigint user_id FK
    bigint hotel_id FK
    bigint room_type_id FK
    date checkin_date
    date checkout_date
    int nights
    int quantity
    decimal original_price
    decimal fee
    decimal discount_total
    decimal final_price
    varchar status
    varchar payment_method
    varchar contact_name
    varchar contact_phone
    varchar contact_email
    varchar idempotency_key UK
    datetime created_at
  }
  COUPON {
    bigint id PK
    varchar code UK
    varchar coupon_type
    decimal discount_value
    decimal min_order
    int remaining
    datetime valid_until
  }
  BOOKING_COUPON {
    bigint booking_id PK, FK
    bigint coupon_id PK, FK
    decimal discount_applied
  }
  REVIEW {
    bigint id PK
    bigint hotel_id FK
    bigint user_id FK
    bigint booking_id FK, UK
    tinyint rating
    text comment
    datetime created_at
  }
  HOTEL_IMAGE {
    bigint id PK
    bigint hotel_id FK
    varchar url
    int sort_order
  }
```

Ghi chú: booking không cần cột "giá mỗi đêm" riêng nữa vì giá có thể khác nhau từng đêm; nếu muốn hiển thị chi tiết, thêm bảng `booking_night(booking_id, stay_date, price)` làm ảnh chụp.

### 2.4 DDL (migration Flyway `V1__init.sql`, rút gọn)

```sql
CREATE TABLE hotel (
  id          BIGINT PRIMARY KEY AUTO_INCREMENT,
  name        VARCHAR(200) NOT NULL,
  description TEXT,
  rating      DECIMAL(2,1),
  status      VARCHAR(20)  NOT NULL DEFAULT 'ACTIVE',
  version     INT          NOT NULL DEFAULT 0,
  created_at  DATETIME(6)  NOT NULL,
  created_by  VARCHAR(100),
  updated_at  DATETIME(6),
  updated_by  VARCHAR(100)
);

CREATE TABLE location (
  hotel_id    BIGINT PRIMARY KEY,
  street      VARCHAR(255),
  city        VARCHAR(100) NOT NULL,
  province    VARCHAR(100),
  country     CHAR(2)      NOT NULL,
  postal_code VARCHAR(20),
  nearby      VARCHAR(500),
  CONSTRAINT fk_location_hotel FOREIGN KEY (hotel_id) REFERENCES hotel(id),
  INDEX idx_location_city (city)
);

CREATE TABLE room_type (
  id         BIGINT PRIMARY KEY AUTO_INCREMENT,
  hotel_id   BIGINT       NOT NULL,
  name       VARCHAR(100) NOT NULL,
  sleeps     INT          NOT NULL CHECK (sleeps > 0),
  base_price DECIMAL(12,2) NOT NULL,
  CONSTRAINT fk_room_type_hotel FOREIGN KEY (hotel_id) REFERENCES hotel(id),
  INDEX idx_room_type_hotel_sleeps (hotel_id, sleeps)
);

CREATE TABLE room_inventory (
  room_type_id BIGINT NOT NULL,
  stay_date    DATE   NOT NULL,
  total_rooms  INT    NOT NULL,
  booked_rooms INT    NOT NULL DEFAULT 0,
  price        DECIMAL(12,2) NOT NULL,
  PRIMARY KEY (room_type_id, stay_date),
  CONSTRAINT fk_inventory_room_type FOREIGN KEY (room_type_id) REFERENCES room_type(id),
  CONSTRAINT chk_no_overbooking CHECK (booked_rooms BETWEEN 0 AND total_rooms)
);

CREATE TABLE booking (
  id              BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id         BIGINT NOT NULL,
  hotel_id        BIGINT NOT NULL,
  room_type_id    BIGINT NOT NULL,
  checkin_date    DATE   NOT NULL,
  checkout_date   DATE   NOT NULL,
  nights          INT    NOT NULL,
  quantity        INT    NOT NULL CHECK (quantity > 0),
  original_price  DECIMAL(12,2) NOT NULL,
  fee             DECIMAL(12,2) NOT NULL,
  discount_total  DECIMAL(12,2) NOT NULL DEFAULT 0,
  final_price     DECIMAL(12,2) NOT NULL,
  status          VARCHAR(20)   NOT NULL,
  payment_method  VARCHAR(20)   NOT NULL,
  contact_name    VARCHAR(200)  NOT NULL,
  contact_phone   VARCHAR(30)   NOT NULL,
  contact_email   VARCHAR(200)  NOT NULL,
  idempotency_key VARCHAR(64)   NOT NULL,
  created_at      DATETIME(6)   NOT NULL,
  expires_at      DATETIME(6),
  CONSTRAINT uk_booking_idem UNIQUE (user_id, idempotency_key),
  CONSTRAINT chk_dates CHECK (checkout_date > checkin_date),
  INDEX idx_booking_user (user_id, created_at),
  INDEX idx_booking_status_expires (status, expires_at)
);
```

:::pitfall[MySQL chỉ thực thi CHECK constraint từ 8.0.16]{level=mid}
Constraint `chk_no_overbooking` là **lưới an toàn cuối cùng** (MySQL 8.0.16+ mới thực thi `CHECK`): kể cả code có bug, DB vẫn từ chối ghi số phòng âm hoặc vượt tổng. Xem thêm về index, khoá và chuẩn hoá ở bài [Database](/posts/database).
:::

## 3. Danh sách API

Quy ước chung (chi tiết ở bài [Web và REST API](/posts/web-va-rest-api)): prefix `/api/v1`, JSON, ngày theo ISO `yyyy-MM-dd`, lỗi trả về dạng **Problem Details (RFC 9457)**, danh sách có phân trang.

| # | Method | Path | Mô tả | Mã thành công | Lỗi chính |
| --- | --- | --- | --- | --- | --- |
| 1 | GET | `/api/v1/hotels?city=&sleeps=&checkin=&checkout=&rooms=&page=&size=&sort=` | Tìm khách sạn còn phòng | 200 | 400 |
| 2 | GET | `/api/v1/hotels/{hotelId}` | Chi tiết khách sạn + loại phòng | 200 | 404 |
| 3 | GET | `/api/v1/hotels/{hotelId}/room-types?checkin=&checkout=` | Loại phòng còn trống + giá theo ngày | 200 | 400, 404 |
| 4 | POST | `/api/v1/bookings` (header `Idempotency-Key`) | Tạo booking | 201 | 400, 409, 422 |
| 5 | GET | `/api/v1/bookings/{bookingId}` | Xem booking của mình | 200 | 403, 404 |
| 6 | GET | `/api/v1/users/me/bookings` | Lịch sử đặt phòng | 200 | 401 |
| 7 | POST | `/api/v1/bookings/{bookingId}/confirm` | Xác nhận (sau thanh toán) | 200 | 409 |
| 8 | GET | `/api/v1/hotels/{hotelId}/reviews` | Danh sách đánh giá | 200 | 404 |
| 9 | POST | `/api/v1/bookings/{bookingId}/review` | Viết đánh giá cho lần ở | 201 | 409 |

:::tradeoff[Tìm kiếm bằng GET với query param hay POST /search]{level=junior}
Vì sao tìm kiếm là `GET` với query param chứ không phải `POST /hotels/search`? Vì đây là thao tác **chỉ đọc, an toàn, idempotent** — dùng `GET` thì cache được (CDN, trình duyệt), bookmark/chia sẻ link được. Tham số được xây dần: `?city=hanoi` → thêm `&sleeps=2` → thêm `&checkin=...&checkout=...`, tất cả đều là bộ lọc nên thuộc về query string, còn `hotelId` định danh tài nguyên nên nằm trong path.
:::

Ví dụ request và response đặt phòng:

```http
POST /api/v1/bookings
Content-Type: application/json
Authorization: Bearer <token>
Idempotency-Key: 6f1c2e0a-9b7d-4c1e-8f3a-2d5b7c9e1a40

{
  "hotelId": 42,
  "roomTypeId": 7,
  "checkin": "2026-12-01",
  "checkout": "2026-12-03",
  "quantity": 2,
  "couponCodes": ["WINTER10"],
  "paymentMethod": "PAY_AT_HOTEL",
  "contact": { "name": "Nguyen Van A", "phone": "+84901234567", "email": "a@example.com" }
}
```

```http
HTTP/1.1 201 Created
Location: /api/v1/bookings/1001

{
  "id": 1001,
  "status": "PENDING",
  "nights": 2,
  "quantity": 2,
  "originalPrice": 4000000.00,
  "fee": 200000.00,
  "discountTotal": 400000.00,
  "finalPrice": 3800000.00,
  "expiresAt": "2026-11-17T10:15:00Z"
}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/problem+json

{
  "type": "https://api.example.com/problems/room-unavailable",
  "title": "Room unavailable",
  "status": 409,
  "detail": "Room type 7 has fewer than 2 rooms left on 2026-12-02"
}
```

## 4. Bài toán khó nhất: chống overbooking

:::pitfall[Check-then-act trên tồn kho gây overbooking]{level=mid}
Cách ngây thơ: đọc số phòng trống, nếu đủ thì ghi booking và trừ phòng.

```java
// SAI dưới tải đồng thời: check-then-act
int available = inventoryRepo.available(roomTypeId, date);
if (available >= qty) {
    inventoryRepo.setBooked(roomTypeId, date, booked + qty);   // hai thread cùng lọt qua if
}
```

Hai request đọc cùng lúc thấy "còn 1 phòng", cả hai cùng ghi — overbooking.
:::

:::tradeoff[Chống overbooking: update có điều kiện, khoá bi quan, khoá lạc quan hay Redis]{level=senior}
Các cách chống overbooking khi nhiều request cùng đặt một loại phòng:

| Cách | Ý tưởng | Ưu | Nhược |
| --- | --- | --- | --- |
| **Update có điều kiện (atomic)** | `UPDATE ... SET booked = booked + q WHERE ... AND total - booked >= q`, kiểm tra số dòng bị ảnh hưởng | Một câu SQL, không cần đọc trước, rất nhanh | Logic điều kiện nằm trong SQL |
| Khoá bi quan | `SELECT ... FOR UPDATE` rồi mới update | Dễ hiểu, kiểm tra phức tạp trong Java được | Giữ khoá lâu hơn, dễ deadlock nếu khoá không cùng thứ tự |
| Khoá lạc quan | Cột `version`, update `WHERE version = ?`, thất bại thì retry | Không giữ khoá | Tranh chấp cao (phòng hot, ngày lễ) → retry liên tục |
| Giữ chỗ trên Redis | Đặt "hold" có TTL trước, ghi DB sau | Chịu tải rất cao | Thêm hệ thống, phải đồng bộ hai nguồn dữ liệu |

Với quy mô pet project (và cả nhiều hệ thống thật), **update có điều kiện** là lựa chọn tốt nhất. Trong InnoDB, `UPDATE` đọc phiên bản mới nhất đã commit của dòng và giữ khoá ghi trên dòng đó đến hết transaction, nên request thứ hai sẽ chờ, rồi đánh giá lại điều kiện trên dữ liệu mới và không cập nhật được dòng nào.
:::

```sql
UPDATE room_inventory
SET    booked_rooms = booked_rooms + :qty
WHERE  room_type_id = :roomTypeId
  AND  stay_date >= :checkin AND stay_date < :checkout
  AND  total_rooms - booked_rooms >= :qty;
-- Thành công khi và chỉ khi số dòng bị ảnh hưởng == số đêm
```

```mermaid
sequenceDiagram
  participant C as Client
  participant API as BookingController
  participant S as BookingService
  participant DB as MySQL
  C->>API: POST /bookings (Idempotency-Key)
  API->>S: create(command)
  S->>DB: SELECT booking WHERE user_id AND idempotency_key
  alt đã tồn tại
    S-->>API: trả booking cũ
  else chưa có
    S->>DB: BEGIN
    S->>DB: UPDATE room_inventory ... AND total - booked >= qty
    alt số dòng != số đêm
      S->>DB: ROLLBACK
      S-->>API: RoomUnavailableException (409)
    else đủ phòng
      S->>DB: SELECT price theo đêm, tính tiền, áp coupon (UPDATE coupon SET remaining = remaining - 1 WHERE remaining > 0)
      S->>DB: INSERT booking (PENDING, expires_at = now + 15 phút)
      S->>DB: COMMIT
      S-->>API: Booking
    end
  end
  API-->>C: 201 Created
```

Booking `PENDING` quá hạn mà chưa xác nhận cần được trả phòng lại. Đó là việc của một job định kỳ (xem bài [Cron job](/posts/cron-job)): mỗi phút, lấy các booking `PENDING` có `expires_at < now()`, chuyển sang `EXPIRED` và cộng trả `booked_rooms` — cũng bằng câu update có điều kiện trên trạng thái (`WHERE status = 'PENDING'`) để không bị chạy hai lần khi có nhiều instance.

## 5. Kế hoạch triển khai bằng Spring Boot

### 5.1 Cấu trúc package: theo tính năng, bên trong chia layer

```text
com.example.booking
├── hotel
│   ├── api          HotelController, HotelSearchRequest, HotelSummaryResponse
│   ├── application  HotelQueryService
│   ├── domain       Hotel, Location, RoomType
│   └── infra        HotelRepository, HotelSearchRepository (native query)
├── inventory
│   ├── domain       RoomInventory, RoomInventoryId
│   └── infra        RoomInventoryRepository
├── booking
│   ├── api          BookingController, CreateBookingRequest, BookingResponse
│   ├── application  BookingService, PricingService, BookingExpiryJob
│   ├── domain       Booking, BookingStatus, Money rules
│   └── infra        BookingRepository
├── coupon ...
├── review ...
└── common           GlobalExceptionHandler, ProblemDetail mapping, auditing config
```

Đóng gói theo tính năng (package-by-feature) giúp một thay đổi về booking chỉ chạm vào thư mục `booking`. Bên trong vẫn giữ layer:

```mermaid
flowchart TB
  C[Controller<br/>HTTP, validate DTO, map status code] --> S[Service<br/>use case, transaction, quy tắc nghiệp vụ]
  S --> R[Repository<br/>Spring Data JPA, native query]
  R --> DB[(MySQL)]
```

Quy tắc phụ thuộc: controller → service → repository, **không đi ngược và không nhảy cóc**; entity JPA không bao giờ ra khỏi service (controller nhận và trả DTO). Có thể khoá quy tắc này bằng test kiến trúc **ArchUnit** thay vì chỉ dựa vào review:

```java
@AnalyzeClasses(packages = "com.example.booking")
class ArchitectureTest {
    @ArchTest
    static final ArchRule layers = layeredArchitecture().consideringAllDependencies()
            .layer("Api").definedBy("..api..")
            .layer("Application").definedBy("..application..")
            .layer("Infra").definedBy("..infra..")
            .whereLayer("Api").mayNotBeAccessedByAnyLayer()
            .whereLayer("Application").mayOnlyBeAccessedByLayers("Api")
            .whereLayer("Infra").mayOnlyBeAccessedByLayers("Application");
}
```

### 5.2 Controller và DTO

```java
public record CreateBookingRequest(
        @NotNull Long hotelId,
        @NotNull Long roomTypeId,
        @NotNull @FutureOrPresent LocalDate checkin,
        @NotNull LocalDate checkout,
        @Min(1) @Max(10) int quantity,
        List<@NotBlank String> couponCodes,
        @NotNull PaymentMethod paymentMethod,
        @NotNull @Valid Contact contact) {

    public record Contact(@NotBlank String name,
                          @NotBlank @Pattern(regexp = "^\\+?[0-9]{8,15}$") String phone,
                          @NotBlank @Email String email) {}

    @AssertTrue(message = "checkout must be after checkin and stay at most 30 nights")
    boolean isValidStay() {
        if (checkin == null || checkout == null) return true;   // để @NotNull báo lỗi
        long nights = ChronoUnit.DAYS.between(checkin, checkout);
        return nights >= 1 && nights <= 30;
    }
}

@RestController
@RequestMapping("/api/v1/bookings")
@RequiredArgsConstructor
class BookingController {
    private final BookingService bookingService;

    @PostMapping
    ResponseEntity<BookingResponse> create(@RequestHeader("Idempotency-Key") @Size(max = 64) String idemKey,
                                           @AuthenticationPrincipal AppUser user,
                                           @Valid @RequestBody CreateBookingRequest req) {
        BookingResponse body = bookingService.create(user.id(), idemKey, req);
        return ResponseEntity.created(URI.create("/api/v1/bookings/" + body.id())).body(body);
    }
}
```

### 5.3 Service: transaction và quy tắc nghiệp vụ

```java
@Service
@RequiredArgsConstructor
public class BookingService {
    private final BookingRepository bookings;
    private final RoomInventoryRepository inventory;
    private final PricingService pricing;
    private final CouponService coupons;
    private final Clock clock;   // inject Clock để test được thời gian

    @Transactional
    public BookingResponse create(long userId, String idemKey, CreateBookingRequest req) {
        Optional<Booking> existing = bookings.findByUserIdAndIdempotencyKey(userId, idemKey);
        if (existing.isPresent()) {
            return BookingResponse.from(existing.get());
        }

        int nights = (int) ChronoUnit.DAYS.between(req.checkin(), req.checkout());
        int updated = inventory.reserve(req.roomTypeId(), req.checkin(), req.checkout(), req.quantity());
        if (updated != nights) {
            // ném RuntimeException -> @Transactional rollback toàn bộ, kể cả các đêm đã trừ
            throw new RoomUnavailableException(req.roomTypeId(), req.checkin(), req.checkout());
        }

        List<BigDecimal> nightly = inventory.pricesFor(req.roomTypeId(), req.checkin(), req.checkout());
        PriceBreakdown price = pricing.calculate(nightly, req.quantity(), coupons.claim(req.couponCodes()));

        Booking booking = Booking.pending(userId, req, nights, price, idemKey,
                Instant.now(clock).plus(Duration.ofMinutes(15)));
        return BookingResponse.from(bookings.save(booking));
    }
}
```

```java
public interface RoomInventoryRepository extends JpaRepository<RoomInventory, RoomInventoryId> {

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
           update RoomInventory i
              set i.bookedRooms = i.bookedRooms + :qty
            where i.id.roomTypeId = :roomTypeId
              and i.id.stayDate >= :checkin and i.id.stayDate < :checkout
              and i.totalRooms - i.bookedRooms >= :qty
           """)
    int reserve(long roomTypeId, LocalDate checkin, LocalDate checkout, int qty);
}
```

Những điểm cần để ý:

:::pitfall[@Transactional không rollback với checked exception]{level=mid}
Ngoại lệ nghiệp vụ là `RuntimeException` nên `@Transactional` rollback mặc định. Nếu bạn dùng checked exception, Spring **không** rollback trừ khi khai báo `rollbackFor` — một bug kinh điển (xem bài [Exception trong Java](/posts/exception-trong-java)).
:::

:::pitfall[Hai request cùng Idempotency-Key đến đồng thời đều không thấy booking cũ]{level=senior}
Hai request cùng `Idempotency-Key` đến đồng thời đều có thể không thấy booking cũ; unique constraint `(user_id, idempotency_key)` sẽ làm request thứ hai lỗi `DataIntegrityViolationException` — bắt lỗi này và trả lại booking đã có.
:::

- `@Transactional` chỉ có tác dụng khi gọi qua proxy: gọi một method `@Transactional` từ chính class đó (`this.create(...)`) sẽ bỏ qua transaction.

:::pitfall[BigDecimal phải so sánh bằng compareTo, không dùng equals]{level=junior}
Tiền là `BigDecimal` với `RoundingMode` rõ ràng, so sánh bằng `compareTo` chứ không phải `equals` (`2.0` và `2.00` không `equals` nhau).
:::

### 5.4 Truy vấn tìm kiếm và vấn đề N+1

```sql
SELECT h.id, h.name, h.rating, l.city, MIN(avail.min_price) AS from_price
FROM hotel h
JOIN location  l  ON l.hotel_id = h.id
JOIN room_type rt ON rt.hotel_id = h.id AND rt.sleeps >= :sleeps
JOIN (
    SELECT room_type_id, MIN(price) AS min_price
    FROM   room_inventory
    WHERE  stay_date >= :checkin AND stay_date < :checkout
    GROUP  BY room_type_id
    HAVING COUNT(*) = :nights                       -- có dữ liệu cho đủ mọi đêm
       AND MIN(total_rooms - booked_rooms) >= :rooms -- đêm "kín" nhất vẫn đủ phòng
) avail ON avail.room_type_id = rt.id
WHERE l.city = :city AND h.status = 'ACTIVE'
GROUP BY h.id, h.name, h.rating, l.city
ORDER BY from_price
LIMIT :size OFFSET :offset;
```

:::pitfall[Duyệt quan hệ @OneToMany lazy trong danh sách gây N+1 query]{level=mid}
Ở API chi tiết khách sạn, nếu map `Hotel` với `@OneToMany List<RoomType>` lazy rồi duyệt từng khách sạn trong danh sách, Hibernate sẽ bắn 1 + N câu query. Dùng `@EntityGraph(attributePaths = {"location", "roomTypes"})` hoặc `join fetch` cho trang chi tiết, và **projection DTO** (như câu native trên) cho trang danh sách. Chi tiết ở bài [ORM và JPA](/posts/orm-va-jpa).
:::

### 5.5 Các mốc triển khai

| Mốc | Nội dung | Định nghĩa "xong" |
| --- | --- | --- |
| M0 | Khung dự án: Spring Boot 3, Java 21, Flyway, MySQL qua Docker Compose, CI chạy test | `./mvnw verify` xanh trên CI |
| M1 | Entity + migration + seed data (1.000 khách sạn giả) | `@DataJpaTest` với Testcontainers pass |
| M2 | API chi tiết khách sạn + xử lý lỗi chung | BDD Story 2 pass |
| M3 | API tìm kiếm + index + phân trang | BDD Story 1 pass, `EXPLAIN` không full scan |
| M4 | API đặt phòng + chống overbooking + idempotency | BDD Story 3 pass, kể cả test đồng thời |
| M5 | Coupon, review, job hết hạn booking | Test tương ứng pass |
| M6 | Bảo mật (JWT), observability (Actuator, Micrometer), load test | Đạt NFR ở mục 1.5 |

## 6. Chiến lược test

```mermaid
flowchart TB
  E2E[E2E / load test<br/>ít, chạy trước release] --> INT
  INT[Integration test<br/>Testcontainers MySQL, @SpringBootTest] --> SLICE
  SLICE[Slice test<br/>@WebMvcTest, @DataJpaTest] --> UNIT
  UNIT[Unit test<br/>PricingService, quy tắc domain — nhiều nhất, nhanh nhất]
```

| Loại | Test cái gì | Ví dụ |
| --- | --- | --- |
| Unit | Logic thuần, không Spring | Tính giá: nhiều đêm khác giá, coupon %, coupon số tiền, giảm giá không vượt quá tổng |
| `@WebMvcTest` | Mapping HTTP, validation, mã lỗi | checkout trước checkin → 400 với lỗi theo trường; thiếu `Idempotency-Key` → 400 |
| `@DataJpaTest` + Testcontainers | Query thật trên MySQL thật | `reserve` trả đúng số dòng; query tìm kiếm loại khách sạn hết phòng một đêm |
| Integration | Cả luồng | Đặt phòng → tồn kho giảm; gửi lại cùng key → cùng booking |
| Concurrency | Không overbooking | 20 thread tranh 1 phòng → đúng 1 thành công |

:::tradeoff[Test với H2 hay MySQL thật qua Testcontainers]{level=mid}
Dùng MySQL thật qua Testcontainers thay cho H2: H2 khác MySQL về cú pháp, `CHECK`, hành vi khoá — test pass trên H2 không chứng minh gì về production.
:::

```java
@SpringBootTest
@Testcontainers
class BookingConcurrencyIT {

    @Container @ServiceConnection
    static MySQLContainer<?> mysql = new MySQLContainer<>("mysql:8.4");

    @Autowired BookingService bookingService;
    @Autowired TestData testData;

    @Test
    void onlyOneBookingWinsTheLastRoom() throws Exception {
        long roomTypeId = testData.roomTypeWithRooms(1, LocalDate.of(2026, 12, 1), 2);
        int threads = 20;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<Boolean>> results = new ArrayList<>();

        for (int i = 0; i < threads; i++) {
            long userId = testData.newUser();
            results.add(pool.submit(() -> {
                start.await();
                try {
                    bookingService.create(userId, UUID.randomUUID().toString(),
                            testData.request(roomTypeId, 1));
                    return true;
                } catch (RoomUnavailableException e) {
                    return false;
                }
            }));
        }
        start.countDown();

        long success = 0;
        for (Future<Boolean> f : results) if (f.get()) success++;
        pool.shutdown();

        assertThat(success).isEqualTo(1);
        assertThat(testData.bookedRooms(roomTypeId)).allMatch(b -> b == 1);
    }
}
```

## Bài tập

### Bài 1 — Từ yêu cầu đến ba API (bài thực hành chính)

**Đề (diễn đạt lại):** Với hệ thống đặt phòng ở trên, xác định các thực thể và quan hệ, vẽ ERD, rồi thiết kế ba API: tìm khách sạn theo địa điểm/số người/ngày, xem chi tiết khách sạn kèm loại phòng, và đặt phòng.

**Lời giải:** chính là mục 1–5 của bài: thực thể ở 2.1, ERD ở 2.3, API ở mục 3 (tìm kiếm `GET /api/v1/hotels` với query param, chi tiết `GET /api/v1/hotels/{id}`, đặt phòng `POST /api/v1/bookings`). Phần "giá trị gia tăng" so với một lời giải tối thiểu là: bảng tồn kho theo đêm, trạng thái booking, idempotency key, và update có điều kiện để chống overbooking.

### Bài 2 — Thiết kế database cho ứng dụng nhắn tin

**Đề (diễn đạt lại):** Thiết kế database cho một ứng dụng chat, trong đó người dùng có thể nhắn tin trực tiếp 1–1 với nhau hoặc tạo phòng chat nhiều người.

**Lời giải:** Mẹo là **coi chat 1–1 cũng là một cuộc hội thoại**, chỉ là có đúng hai thành viên. Như vậy chỉ cần một bảng tin nhắn.

```mermaid
erDiagram
  USERS ||--o{ CONVERSATION_MEMBER : "tham gia"
  CONVERSATION ||--o{ CONVERSATION_MEMBER : "gồm"
  CONVERSATION ||--o{ MESSAGE : "chứa"
  USERS ||--o{ MESSAGE : "gửi"
  MESSAGE ||--o{ MESSAGE : "trả lời"
  USERS {
    bigint id PK
    varchar username UK
    varchar display_name
  }
  CONVERSATION {
    bigint id PK
    varchar type "DIRECT hoặc GROUP"
    varchar title "null nếu DIRECT"
    varchar direct_key UK "minUserId:maxUserId, chỉ DIRECT"
    bigint created_by FK
    datetime created_at
    bigint last_message_id
  }
  CONVERSATION_MEMBER {
    bigint conversation_id PK, FK
    bigint user_id PK, FK
    varchar role "OWNER, ADMIN, MEMBER"
    datetime joined_at
    bigint last_read_message_id
    boolean muted
  }
  MESSAGE {
    bigint id PK
    bigint conversation_id FK
    bigint sender_id FK
    text content
    varchar content_type "TEXT, IMAGE, FILE"
    bigint reply_to_id FK
    datetime created_at
    datetime edited_at
    datetime deleted_at
  }
```

```sql
CREATE TABLE conversation (
  id              BIGINT PRIMARY KEY AUTO_INCREMENT,
  type            VARCHAR(10) NOT NULL,
  title           VARCHAR(200),
  direct_key      VARCHAR(50) UNIQUE,      -- ví dụ "12:57": chặn tạo 2 cuộc chat 1-1 trùng
  created_by      BIGINT NOT NULL,
  created_at      DATETIME(6) NOT NULL,
  last_message_id BIGINT
);

CREATE TABLE message (
  id              BIGINT PRIMARY KEY AUTO_INCREMENT,
  conversation_id BIGINT NOT NULL,
  sender_id       BIGINT NOT NULL,
  content         TEXT,
  content_type    VARCHAR(10) NOT NULL DEFAULT 'TEXT',
  reply_to_id     BIGINT,
  created_at      DATETIME(6) NOT NULL,
  edited_at       DATETIME(6),
  deleted_at      DATETIME(6),
  INDEX idx_message_conv_id (conversation_id, id)   -- tải tin nhắn mới nhất, phân trang bằng keyset
);

-- Tải 50 tin trước tin có id = :beforeId (keyset pagination, không dùng OFFSET)
SELECT id, sender_id, content, created_at
FROM message
WHERE conversation_id = :conv AND id < :beforeId AND deleted_at IS NULL
ORDER BY id DESC
LIMIT 50;

-- Số tin chưa đọc của user trong mỗi cuộc hội thoại
SELECT m.conversation_id, COUNT(*) AS unread
FROM conversation_member cm
JOIN message m ON m.conversation_id = cm.conversation_id
              AND m.id > COALESCE(cm.last_read_message_id, 0)
              AND m.sender_id <> cm.user_id
WHERE cm.user_id = :me
GROUP BY m.conversation_id;
```

Giải thích các quyết định:

:::til[Cột direct_key unique chặn trùng cuộc chat 1–1]{level=mid}
`direct_key` = "id nhỏ:id lớn" + unique giúp hai người luôn chỉ có **một** cuộc chat 1–1, kể cả khi cả hai bấm "nhắn tin" cùng lúc.
:::

:::tradeoff[Trạng thái đã đọc: last_read_message_id hay bảng đã đọc từng tin]{level=senior}
`last_read_message_id` trên bảng thành viên thay cho bảng "đã đọc từng tin" — rẻ hơn rất nhiều (một dòng mỗi người mỗi phòng thay vì mỗi người mỗi tin).
:::

- Xoá mềm (`deleted_at`) để hiển thị "tin nhắn đã bị thu hồi" và phục vụ kiểm duyệt.
- Ở quy mô lớn (hàng tỉ tin), bảng `message` thường được chia (partition/shard) theo `conversation_id` hoặc chuyển sang store dạng wide-column (Cassandra), vì truy cập luôn theo một cuộc hội thoại và theo thời gian.

### Bài 3 (tự đặt) — Mở rộng yêu cầu: huỷ phòng

**Đề:** Product muốn thêm "huỷ booking miễn phí nếu còn hơn 24 giờ trước check-in". Hãy viết BDD và chỉ ra những gì phải đổi.

**Lời giải:**

```gherkin
Scenario: Huỷ miễn phí
  Given booking CONFIRMED với check-in sau 3 ngày
  When chủ booking gọi POST /api/v1/bookings/1001/cancel
  Then trạng thái thành CANCELLED, số phòng mỗi đêm được trả lại, coupon được hoàn lượt

Scenario: Quá hạn huỷ miễn phí
  Given check-in sau 10 giờ
  When chủ booking huỷ
  Then response 422 "cancellation window closed"

Scenario: Huỷ hai lần
  Given booking đã CANCELLED
  When huỷ lại
  Then response 200 với cùng trạng thái (idempotent), số phòng không bị cộng thêm lần nữa
```

Những gì phải đổi: thêm chuyển trạng thái `CONFIRMED → CANCELLED` (và `PENDING → CANCELLED`); câu update trả phòng có điều kiện `WHERE status IN ('PENDING','CONFIRMED')` để chỉ trả một lần; "24 giờ trước check-in" phải tính theo **múi giờ của khách sạn** (cần thêm cột `time_zone` cho hotel) — một yêu cầu tưởng nhỏ lại kéo theo thay đổi schema, đúng kiểu thứ nên phát hiện ở bước spec chứ không phải lúc code.

## Câu hỏi phỏng vấn

### Junior

:::interview[Vì sao API tìm kiếm dùng GET với query param thay vì POST?]{level=junior}

Tìm kiếm chỉ đọc dữ liệu, không thay đổi trạng thái, nên là thao tác an toàn và idempotent — đúng ngữ nghĩa của GET. GET cache được, bookmark và chia sẻ được link. Các tiêu chí lọc nằm ở query string; định danh tài nguyên (như hotelId) nằm ở path. POST chỉ hợp lý khi bộ lọc quá phức tạp hoặc quá dài cho URL.
:::

:::interview[Vì sao booking phải lưu lại giá thay vì join sang giá hiện tại của loại phòng?]{level=junior}

Vì giá thay đổi theo thời gian. Booking là một giao dịch đã chốt: khách phải trả đúng số tiền lúc đặt, hoá đơn và đối soát cũng dựa vào số đó. Join sang giá hiện tại sẽ khiến booking cũ "đổi giá" khi khách sạn cập nhật bảng giá.
:::

:::interview[Quan hệ N–M giữa Booking và Coupon được biểu diễn thế nào trong database quan hệ?]{level=junior}

Bằng một bảng nối `booking_coupon(booking_id, coupon_id)` với khoá chính ghép từ hai cột, mỗi cột là khoá ngoại. Bảng nối có thể chứa thêm dữ liệu của chính quan hệ, ví dụ số tiền đã giảm cho booking đó.
:::

### Mid

:::interview[Controller, service, repository mỗi lớp chịu trách nhiệm gì? Vì sao không trả entity ra ngoài controller?]{level=mid}

Controller lo HTTP: nhận và validate DTO, gọi service, map kết quả/lỗi ra status code. Service chứa use case, quy tắc nghiệp vụ, ranh giới transaction. Repository lo truy cập dữ liệu. Trả entity ra ngoài làm lộ cấu trúc DB thành hợp đồng API (đổi cột là vỡ client), dễ dính lazy loading ngoài transaction, vòng lặp JSON ở quan hệ hai chiều và lộ trường nhạy cảm. DTO tách hợp đồng API khỏi mô hình dữ liệu.
:::

:::interview[Idempotency key là gì và triển khai thế nào cho API đặt phòng?]{level=mid}

Client sinh một key duy nhất (UUID) cho mỗi ý định đặt phòng và gửi trong header. Server lưu key cùng booking với unique constraint (user_id, key). Nếu nhận lại cùng key, server trả về kết quả cũ thay vì tạo booking mới. Nhờ vậy client có thể retry an toàn khi timeout. Cần xử lý cả trường hợp hai request cùng key đến đồng thời — unique constraint sẽ chặn request thứ hai, bắt lỗi đó và trả booking đã có.
:::

:::interview[Vì sao nên test với MySQL thật (Testcontainers) thay vì H2?]{level=mid}

H2 khác MySQL ở cú pháp, hàm ngày giờ, việc thực thi CHECK constraint, collation và hành vi khoá/isolation. Những thứ quan trọng nhất của hệ thống này (update có điều kiện, unique constraint, query tìm kiếm) chính là thứ H2 dễ cho kết quả khác. Testcontainers chạy đúng phiên bản MySQL như production nên test có giá trị thật.
:::

:::interview[Tại sao một @Transactional method lại không rollback khi có exception?]{level=mid}

Các lý do phổ biến: exception là checked exception (Spring mặc định chỉ rollback với RuntimeException và Error, cần `rollbackFor`); exception bị bắt và nuốt bên trong method; method được gọi nội bộ qua `this` nên không đi qua proxy; method không phải public (với proxy mặc định ở các bản Spring cũ); hoặc engine bảng không hỗ trợ transaction.
:::

### Senior

:::interview[Hai người cùng đặt căn phòng cuối cùng. Bạn thiết kế thế nào để không overbooking?]{level=senior}

Lưu tồn kho theo từng loại phòng × đêm. Trong một transaction, chạy một câu UPDATE có điều kiện `booked = booked + q WHERE ... AND total - booked >= q` cho cả khoảng ngày, rồi kiểm tra số dòng bị ảnh hưởng bằng số đêm; nếu không thì rollback và trả 409. InnoDB khoá dòng khi update và đánh giá lại điều kiện trên phiên bản mới nhất, nên request thứ hai sẽ thất bại. Thêm CHECK constraint `booked <= total` làm lưới an toàn. Các lựa chọn khác: SELECT FOR UPDATE, optimistic locking với version (tệ khi tranh chấp cao), hoặc giữ chỗ trên Redis khi tải rất lớn. Và bắt buộc có test đồng thời chứng minh điều đó.
:::

:::interview[Bạn biến một yêu cầu mơ hồ như "người dùng có thể đặt phòng" thành đặc tả như thế nào?]{level=senior}

Xác định actor và mục tiêu, liệt kê câu hỏi mở (thanh toán, giữ phòng bao lâu, huỷ, nhiều phòng, múi giờ, tranh chấp đồng thời), ghi rõ trong/ngoài phạm vi, viết tiêu chí chấp nhận dạng Given/When/Then gồm happy path, edge case và lỗi, rồi đặt NFR có số đo (p95 latency, tải, không overbooking, availability). Những câu không trả lời được ngay thì ghi thành giả định có chủ sở hữu để xác nhận sau. Kết quả là thứ review được và chuyển thẳng thành test.
:::

:::interview[Hệ thống chạy 3 instance. Làm sao để job trả phòng cho booking hết hạn không chạy trùng?]{level=senior}

Làm cho thao tác tự an toàn khi chạy trùng: câu update chuyển trạng thái có điều kiện `WHERE status = 'PENDING' AND expires_at < now()` và chỉ trả phòng cho những dòng thực sự đổi trạng thái (trong cùng transaction). Thêm một lớp nữa là khoá phân tán như ShedLock (bảng lock trong DB) để chỉ một instance chạy mỗi lượt, hoặc `SELECT ... FOR UPDATE SKIP LOCKED` để các instance chia nhau xử lý theo lô.
:::

:::interview[Lượng tìm kiếm tăng 100 lần. Bạn sẽ mở rộng thế nào?]{level=senior}

Đo trước: xem p95, `EXPLAIN` các query, tỉ lệ cache hit. Sau đó theo thứ tự chi phí: index phù hợp (city, sleeps, khoá chính tồn kho), read replica cho tìm kiếm (chấp nhận trễ vài giây vì kết quả tìm kiếm chỉ mang tính tham khảo — kiểm tra lại chắc chắn lúc đặt), cache kết quả theo bộ tham số với TTL ngắn, rồi chuyển tìm kiếm sang một search engine (Elasticsearch/OpenSearch) được đồng bộ qua sự kiện/CDC. Luồng đặt phòng vẫn đi vào DB chính để đảm bảo nhất quán.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| requirement | /rɪˈkwaɪərmənt/ | yêu cầu | "Before writing code, I list the open questions in the requirements." |
| acceptance criteria | /əkˈseptəns kraɪˈtɪriə/ | tiêu chí chấp nhận | "I write acceptance criteria in Given-When-Then form so they become tests." |
| assumption | /əˈsʌmpʃn/ | giả định | "I documented that assumption and asked the product owner to confirm it." |
| out of scope | /aʊt əv skoʊp/ | ngoài phạm vi | "Refunds are out of scope for the first release." |
| non-functional requirement | /ˌnɑːn ˈfʌŋkʃənl rɪˈkwaɪərmənt/ | yêu cầu phi chức năng | "Our key non-functional requirement is zero overbooking." |
| entity | /ˈentəti/ | thực thể | "Booking is the central entity; it references a user and a room type." |
| one-to-many | /wʌn tə ˈmeni/ | quan hệ một–nhiều | "A hotel has a one-to-many relationship with room types." |
| junction table | /ˈdʒʌŋkʃn ˈteɪbl/ | bảng nối | "We model the many-to-many relationship with a junction table." |
| inventory | /ˈɪnvəntɔːri/ | tồn kho (số phòng trống) | "Inventory is stored per room type per night." |
| overbooking | /ˌoʊvərˈbʊkɪŋ/ | đặt vượt số phòng | "A conditional update prevents overbooking under concurrent requests." |
| race condition | /reɪs kənˈdɪʃn/ | tranh chấp đồng thời | "Check-then-act logic creates a race condition." |
| idempotency key | /ˌaɪdemˈpoʊtənsi kiː/ | khoá chống xử lý trùng | "Clients send an idempotency key so retries don't create duplicate bookings." |
| snapshot | /ˈsnæpʃɑːt/ | ảnh chụp dữ liệu | "The booking stores a price snapshot taken at checkout." |
| layered architecture | /ˈleɪərd ˈɑːrkɪtektʃər/ | kiến trúc phân lớp | "We follow a layered architecture and enforce it with ArchUnit." |
| data transfer object (DTO) | /ˈdeɪtə ˈtrænsfɜːr ˈɑːbdʒekt/ | đối tượng truyền dữ liệu | "Controllers only expose DTOs, never JPA entities." |
| pagination | /ˌpædʒɪˈneɪʃn/ | phân trang | "For chat history we use keyset pagination instead of offsets." |
| throughput | /ˈθruːpʊt/ | thông lượng | "The search API must sustain a throughput of 50 requests per second." |
| test pyramid | /test ˈpɪrəmɪd/ | kim tự tháp test | "Most of our tests sit at the bottom of the test pyramid as fast unit tests." |
| trade-off | /ˈtreɪd ɔːf/ | đánh đổi | "Optimistic locking avoids holding locks, but the trade-off is retries under contention." |

---

*Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
