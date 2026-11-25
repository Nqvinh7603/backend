---
title: "Phân tích yêu cầu và thiết kế dữ liệu qua ví dụ đặt phòng khách sạn"
description: "Dùng ví dụ mẫu đặt phòng khách sạn để biến đề bài mơ hồ thành đặc tả kiểm chứng được (câu hỏi mở, phạm vi, BDD, NFR có số đo), rồi thiết kế entity, review thiết kế, ERD và DDL, nhìn từ góc độ senior, rồi áp dụng cho pet project E-Learning."
date: 2026-11-17
area: system-design
level: mid
kind: practice
series: backend-fundamentals
tags: [requirements-analysis, bdd, non-functional-requirements, erd, schema-design]
---

> Cụm bài **Thực hành backend**: **1. Yêu cầu và thiết kế dữ liệu** · [2. API và chống overbooking](/posts/pet-project-api-va-trien-khai) · [3. Ôn tập phỏng vấn](/posts/pet-project-thuc-hanh-phan-2) · [4. Đệ quy và sắp xếp](/posts/bai-tap-de-quy-va-sap-xep) · [5. Bài tập SQL](/posts/bai-tap-sql-join-group-by) · [6. SQL trên database E-Learning](/posts/bai-tap-sql-e-learning)

Đề mẫu: "người dùng tìm khách sạn theo địa điểm, số người và ngày ở; xem chi tiết khách sạn cùng các loại phòng; rồi đặt phòng" (một Booking.com thu nhỏ). Bài này biến đề đó thành đặc tả và thiết kế dữ liệu; API, chống overbooking và test ở [phần 2](/posts/pet-project-api-va-trien-khai).

> **Lưu ý:** pet project chính là **nền tảng khoá học online (E-Learning)** (bài tập "Hello course online project"). Ví dụ khách sạn dạy *phương pháp*; mục 3 áp dụng cho E-Learning.

:::summary
- Quy trình: câu hỏi mở → phạm vi (cả "ngoài phạm vi") → BDD → NFR có số đo → thiết kế.
- NFR cần số, tải và cách đo: "p95 < 300 ms ở 50 req/s", không phải "phải nhanh".
- Tồn kho theo **loại phòng × từng đêm** (`room_inventory`), không phải cột `available_rooms`.
- Lưới an toàn cuối: `CHECK` (MySQL 8.0.16+) và unique idempotency key trong DB.
- Booking lưu **ảnh chụp giá**; tiền dùng `DECIMAL`, không dùng `FLOAT/DOUBLE`.
- Bẫy E-Learning: trạng thái đăng ký và tiến độ bài phải cập nhật trong một transaction.

**Hình dung:** đặc tả là bản vẽ trước khi xây nhà: hỏi ở mấy người, ngân sách bao nhiêu rồi mới đổ móng.
:::

::::sheet
### Từ đề mơ hồ tới đặc tả
Đề chỉ vài dòng: tìm khách sạn, xem chi tiết, đặt phòng. Chưa mở IDE vội: đi từ **câu hỏi mở** tới đặc tả kiểm chứng được, rồi mới thiết kế.

```mermaid
flowchart TD
  A["Câu hỏi mở"] --> B["Phạm vi: trong và ngoài"]
  B --> C["BDD Given/When/Then"]
  C --> D["NFR có số đo"]
  D --> E["Thiết kế dữ liệu"]
```

### Hỏi gì và chốt phạm vi
Mỗi câu hỏi làm đổi schema hoặc luồng. Câu quan trọng nhất hay bị bỏ qua: **"hai người cùng đặt căn phòng cuối cùng thì sao?"**

- Giá có đổi theo ngày không, tiền tệ, thuế phí
- Giữ phòng bao lâu, huỷ và hoàn tiền
- Bao nhiêu khách sạn, bao nhiêu req/s, múi giờ
- Ghi rõ "ngoài phạm vi" để chặn scope creep

### BDD và NFR đo được
Tiêu chí chấp nhận viết **Given / When / Then** để chuyển thẳng thành test. NFR cần **số, điều kiện tải và cách đo**.

| Yêu cầu | Kiểm chứng |
| --- | --- |
| Tìm kiếm p95 < 300 ms ở 50 req/s | Load test |
| Không bao giờ overbooking | Test đồng thời + constraint |
| Idempotent theo key trong 24h | Integration test |
| Sẵn sàng 99,9% (~43 phút/tháng) | Uptime monitor |

### Tồn kho theo từng đêm
Một cột `available_rooms` không trả lời được "còn phòng từ ngày A đến B?". Lưu **loại phòng × từng đêm**, kèm giá theo đêm.

```sql
CREATE TABLE room_inventory (
  room_type_id BIGINT, stay_date DATE,
  total_rooms INT, booked_rooms INT,
  price DECIMAL(12,2),
  PRIMARY KEY (room_type_id, stay_date),
  CHECK (booked_rooms
         BETWEEN 0 AND total_rooms));
```

### Review thiết kế
Năm thay đổi trước khi lên production, quan trọng nhất là tồn kho theo đêm. Booking lưu **ảnh chụp giá** lúc đặt.

| Vấn đề | Sửa |
| --- | --- |
| Thiếu trạng thái booking | `PENDING → CONFIRMED → ...` |
| Ảnh, tiện ích là chuỗi | Bảng riêng hoặc JSON |
| Review "ảo" | `booking_id` unique |
| Tiền dùng `DOUBLE` | `DECIMAL` |

### Ghi nhớ
- Hỏi trước, ghi giả định, rồi mới thiết kế.
- Booking N–M Coupon qua bảng nối `booking_coupon`.
- `CHECK` là lưới an toàn cuối, MySQL 8.0.16+ mới thực thi.
- E-Learning: cùng phương pháp, cùng thứ tự các bước.
### Điểm phỏng vấn
- Vì sao booking lưu giá? → Khách sạn đổi giá thì booking cũ không đổi.
- Vì sao tồn kho theo đêm? → Mỗi đêm số phòng trống khác nhau.
- "Hệ thống phải nhanh" thành gì? → p95 có ngưỡng, tải cụ thể, cách đo.
### Lỗi thường gặp
- NFR kiểu "phải nhanh, ổn định": không review hay test được.
- Tiền dùng `FLOAT/DOUBLE`, sai số làm tròn.
- E-Learning: cập nhật tiến độ bài và lượt đăng ký ở hai transaction.
::::

## 1. Phân tích yêu cầu: biến câu chữ mơ hồ thành đặc tả

**Ý chính:** chưa mở IDE vội; liệt kê chỗ chưa rõ, chốt phạm vi, viết BDD và gắn số cho NFR để yêu cầu review được và thành test.

### 1.1 Bức tranh tổng thể

```mermaid
flowchart LR
  Web[Web frontend] --> API[Backend<br/>Spring Boot]
  Mobile[Mobile app] --> API
  API --> DB[(MySQL)]
```

Ba chức năng: **tìm khách sạn** (địa điểm, số người mỗi phòng, ngày check-in/check-out), **xem một khách sạn** kèm loại phòng, **đặt phòng**.

### 1.2 Câu hỏi mở

Hỏi product owner/BA chỗ chưa rõ (tìm kiếm, giá, đặt phòng, quy mô, múi giờ); pet project thì tự quyết và **ghi lại giả định**. Câu quan trọng nhất hay bị bỏ qua: **"Hai người cùng đặt căn phòng cuối cùng thì sao?"**

### 1.3 Phạm vi

| Phạm vi | Gồm |
| --- | --- |
| Trong | Tìm kiếm, xem chi tiết, đặt phòng, coupon, đánh giá, admin đơn giản |
| Ngoài (giai đoạn 1) | Thanh toán thật, huỷ/hoàn tiền, đa tiền tệ, tìm theo bản đồ, gợi ý cá nhân hoá |

Danh sách "ngoài phạm vi" chặn scope creep.

::::deep[Bảng câu hỏi mở và giả định mình chọn cho pet project]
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

Câu "căn phòng cuối cùng" định hình toàn bộ thiết kế dữ liệu ở phần sau. Danh sách "ngoài phạm vi" ngăn scope creep (yêu cầu cứ phình thêm) và là thứ để chỉ vào khi ai đó hỏi "sao chưa có X?".
::::

### 1.4 Tiêu chí chấp nhận (BDD)

Tiêu chí chấp nhận dạng Given / When / Then (BDD) **kiểm chứng được** và chuyển thẳng thành test; mỗi story phủ happy path, edge case và lỗi. **Story 3 — Đặt phòng** quan trọng nhất vì có tranh chấp đồng thời và gửi lại request:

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

::::deep[Story 1 (tìm khách sạn) và Story 2 (xem chi tiết) dạng Gherkin]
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
::::

### 1.5 NFR đo được

"Phải nhanh và ổn định" vô nghĩa khi review: mỗi NFR (yêu cầu về chất lượng) cần con số và cách đo.

| Yêu cầu | Kiểm chứng |
| --- | --- |
| Tìm kiếm p95 < 300 ms ở 50 req/s, 10.000 khách sạn | Load test (k6/Gatling) |
| **Không bao giờ overbooking** | Test đồng thời + constraint trong DB |
| Idempotent theo `Idempotency-Key` trong 24h | Integration test |
| Sẵn sàng 99,9% mỗi tháng (~43 phút downtime) | Uptime monitor |

p95: 95% request nhanh hơn ngưỡng. Idempotent: gửi lại nhiều lần vẫn chỉ một kết quả.

::::deep[Bảng NFR đầy đủ]
| Loại | Yêu cầu | Cách kiểm chứng |
| --- | --- | --- |
| Hiệu năng | API tìm kiếm p95 < 300 ms ở 50 req/s với 10.000 khách sạn | Load test (k6/Gatling) trên dữ liệu seed |
| Hiệu năng | API đặt phòng p95 < 500 ms | Load test |
| Đúng đắn | **Không bao giờ overbooking**: tổng phòng đã đặt mỗi đêm ≤ tổng phòng | Test đồng thời + constraint trong DB |
| Đúng đắn | Đặt phòng idempotent theo `Idempotency-Key` trong 24h | Integration test |
| Sẵn sàng | 99,9% mỗi tháng (~43 phút downtime) | Uptime monitor |
| Bảo mật | Chỉ chủ booking (hoặc admin) xem được booking; không log thông tin liên hệ dạng rõ | Test phân quyền, review log |
| Dữ liệu | Giá trong booking là ảnh chụp tại thời điểm đặt, không đổi khi khách sạn đổi giá | Unit + integration test |
| Vận hành | Mọi request có trace id; có metric số booking thành công/thất bại | Dashboard |

NFR là yêu cầu về chất lượng: tốc độ, độ tin cậy, bảo mật… BDD là mô tả hành vi bằng kịch bản cụ thể.
::::

## 2. Thiết kế dữ liệu

**Ý chính:** rút danh từ trong yêu cầu thành entity, rồi review chỗ sẽ vỡ trên production: tồn kho và giá theo đêm, booking có trạng thái và ảnh chụp giá.

### 2.1 Thực thể và quan hệ

Bảy entity, Booking là trung tâm nối user với loại phòng:

| Quan hệ | Ghi chú |
| --- | --- |
| Hotel 1–1 Location | Địa chỉ |
| Hotel 1–N RoomType | `sleeps` = số người tối đa mỗi phòng |
| User 1–N Booking | Lưu giá mỗi đêm và các thành phần giá lúc đặt |
| Booking N–M Coupon | Qua bảng nối `booking_coupon` |
| Hotel 1–N Review, User 1–N Review | Điểm, nội dung |

Đúng sẵn: booking **lưu giá** thay vì join giá hiện tại; **liên hệ tách khỏi user** để đặt hộ.

::::deep[Thuộc tính từng entity]
- **Hotel** — tên, mô tả, tiện ích, hạng sao/điểm, ảnh, trạng thái; cột `version` và cột audit (`created_at/by`, `updated_at/by`).
- **Location** — địa chỉ: đường, thành phố, tỉnh, quốc gia, mã bưu điện, địa điểm lân cận.
- **RoomType** — loại phòng: tên, mô tả, ảnh, tiện ích, số người tối đa (`sleeps`), giá.
- **User** — tên, email, số điện thoại, quốc gia.
- **Booking** — ai đặt, khách sạn, loại phòng, ngày đến/đi, số đêm, số phòng, giá mỗi đêm lúc đặt, giá gốc, phí, tổng giảm giá, giá cuối, phương thức thanh toán, thông tin liên hệ.
- **Coupon** — loại (theo % hoặc số tiền cố định), giá trị, điều kiện, số lượng.
- **Review** — người viết, khách sạn, loại phòng, điểm, nội dung.
- Booking lưu giá thay vì join sang giá hiện tại của RoomType.
::::

### 2.2 Review thiết kế: 5 chỗ sẽ vỡ khi lên production

| # | Vấn đề | Sửa |
| --- | --- | --- |
| 1 | Một cột `available_rooms` trên RoomType | **`room_inventory`**: loại phòng × đêm, tổng phòng, đã đặt, **giá đêm đó** |
| 2 | Thiếu trạng thái booking | `PENDING → CONFIRMED → CHECKED_IN → COMPLETED`, hoặc `CANCELLED`/`EXPIRED` |
| 3 | Ảnh, tiện ích là cột text | `hotel_image`, `amenity` + bảng nối, hoặc `JSON` |
| 4 | Review "ảo" | `booking_id` unique |
| 5 | Tiền dùng `FLOAT/DOUBLE` | `DECIMAL`; `coupon_type` + `discount_value` |

:::pitfall[Một cột available_rooms không trả lời được "còn phòng từ ngày A đến ngày B"]{level=mid}
Số phòng trống khác nhau từng đêm; một con số thì booking tháng 12 sẽ "ăn" phòng tháng 1. `room_inventory` giải quyết luôn chuyện giá đổi theo thời gian.
:::

::::deep[Lý do của các thay đổi 2–5]
- **(2)** Không có `status` thì không làm được hết hạn giữ phòng, huỷ phòng, hay "chỉ người đã ở mới được review".
- **(3)** Chuỗi phân cách bằng dấu phẩy vi phạm 1NF (mỗi ô chỉ chứa một giá trị) và không truy vấn được ("khách sạn có hồ bơi"). Cột `JSON` của MySQL chỉ là phương án chấp nhận được nếu thật sự chỉ đọc/ghi nguyên khối.
- **(4)** `booking_id` unique: mỗi lần ở chỉ review một lần, chặn review "ảo".
- **(5)** Tránh hai cột "tỉ lệ" và "số tiền" mà cột này có nghĩa thì cột kia bỏ trống.
::::

### 2.3 ERD

ERD sau 5 thay đổi: thêm `ROOM_INVENTORY`, `HOTEL_IMAGE`, `BOOKING_COUPON`; Review trỏ tới Booking.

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

Giá khác nhau từng đêm nên booking bỏ cột "giá mỗi đêm"; cần chi tiết thì thêm `booking_night(booking_id, stay_date, price)`.

### 2.4 DDL

DDL (Flyway `V1__init.sql`, rút gọn) đẩy quy tắc xuống DB: khoá chính `(room_type_id, stay_date)`, `CHECK` chống overbooking, unique `(user_id, idempotency_key)` chống đặt trùng.

::::deep[DDL đầy đủ: hotel, location, room_type, room_inventory, booking]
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
::::

:::pitfall[MySQL chỉ thực thi CHECK constraint từ 8.0.16]{level=mid}
`chk_no_overbooking` là **lưới an toàn cuối**: code có bug, DB vẫn từ chối số phòng âm hoặc vượt tổng. Bản trước 8.0.16 chấp nhận cú pháp rồi bỏ qua. Index, khoá, chuẩn hoá: [Database](/posts/database).
:::

## 3. Áp dụng cho pet project E-Learning

**Ý chính:** cùng phương pháp; dễ sai nhất là giữ trạng thái lượt đăng ký khớp tiến độ từng bài.

Schema xuất phát: học viên, giáo viên, admin tách bảng; khoá → chương → bài; lượt đăng ký có rating/review; tiến độ bài START/PROCESSING/DONE. Xem [truy vấn](/posts/bai-tap-sql-e-learning), [endpoint](/posts/thiet-ke-rest-api-spring-boot), [ERD từng bước](/posts/database-erd-join-group-by).

Câu hỏi mở chính: mấy giảng viên một khoá, "hoàn thành bài" là gì, khi nào đổi trạng thái đăng ký, ai được chấm điểm.

::::deep[Bảng câu hỏi mở và giả định cho E-Learning]
| Chủ đề | Câu hỏi | Giả định cho pet project |
| --- | --- | --- |
| Giáo viên | Một khoá có thể có nhiều giảng viên không? (sơ đồ khái niệm vẽ N–M, schema vật lý lại là 1–N) | 1–N: mỗi khoá một giáo viên |
| Tài khoản | Một người vừa học vừa dạy được không? | Không, giữ ba bảng như schema xuất phát; ghi lại là nợ thiết kế |
| "Hoàn thành bài" | Video xem bao nhiêu phần trăm thì tính DONE? PDF mở ra là xong? | Học viên tự bấm "Hoàn thành"; video phải xem tới ít nhất 90% |
| Trạng thái đăng ký | Khi nào chuyển START → PROCESSING → DONE? | Bài đầu tiên được mở → PROCESSING; mọi bài ACTIVE đều DONE → DONE |
| Đánh giá | Được chấm điểm khi chưa học xong không? Sửa được không? | Phải đăng ký mới được chấm; mỗi lượt đăng ký một đánh giá 1–5, sửa được |
| Nội dung thay đổi | Giáo viên thêm hoặc ẩn bài thì tiến độ % thay đổi thế nào? | Tính trên các bài đang ACTIVE; khoá đã DONE không bị kéo về |
| Tài khoản bị khoá | Học viên INACTIVE còn xem được khoá đã đăng ký không? | Không đăng nhập được; dữ liệu học giữ nguyên |
::::

**BDD cho luồng chính:**

```gherkin
Scenario: Học viên đăng ký khoá học
  Given học viên "an" đang ACTIVE và khoá "Java Core" đang ACTIVE
  When "an" gọi POST /api/v1/courses/12/enrollments
  Then response 201 và lượt đăng ký có status START

Scenario: Đăng ký trùng
  Given "an" đã đăng ký khoá 12
  When "an" gọi lại POST /api/v1/courses/12/enrollments
  Then response 409 và không có lượt đăng ký thứ hai

Scenario: Hoàn thành bài cuối cùng thì khoá chuyển sang DONE
  Given khoá 12 có 3 bài ACTIVE và "an" đã DONE 2 bài
  When "an" gọi PUT /api/v1/me/courses/12/lessons/7/progress với {"status": "DONE"}
  Then tiến độ bài 7 là DONE và lượt đăng ký khoá 12 chuyển sang DONE

Scenario: Không đánh dấu được bài của khoá khác
  Given bài 99 thuộc khoá 15 mà "an" chưa đăng ký
  When "an" gọi PUT /api/v1/me/courses/12/lessons/99/progress
  Then response 404 và không có bản ghi tiến độ nào được tạo
```

**NFR:** "khoá học của tôi" p95 < 300 ms với 50 lượt đăng ký mỗi học viên; cập nhật tiến độ p95 < 150 ms và idempotent.

:::pitfall[Trạng thái DONE của lượt đăng ký phải được suy ra nhất quán từ tiến độ từng bài]{level=mid}
`user_course.status` và `user_course_lesson.status` là hai nguồn cho một sự thật; cập nhật lệch nhau sẽ ra khoá DONE còn bài chưa xong, hoặc ngược lại.

- Cập nhật cả hai trong **cùng một transaction**.
- Viết rõ quy tắc chuyển trạng thái, kể cả khi thêm bài vào khoá đã DONE.
- Chạy truy vấn đối soát định kỳ.
:::

## Bài tập

### Bài 1 — Thiết kế database cho ứng dụng nhắn tin

**Đề:** Thiết kế database cho một ứng dụng chat, trong đó người dùng có thể nhắn tin trực tiếp 1–1 với nhau hoặc tạo phòng chat nhiều người.

**Mẹo:** **coi chat 1–1 cũng là một cuộc hội thoại**, chỉ là có đúng hai thành viên. Như vậy chỉ cần một bảng tin nhắn.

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

::::deep[Lời giải: DDL, truy vấn tin nhắn và chưa đọc, giải thích các quyết định]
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
::::

## Ghi nhớ

- [ ] 5 câu hỏi mở cho đề "đặt phòng", và câu nào định hình thiết kế dữ liệu.
- [ ] NFR có số, tải, cách kiểm chứng; vì sao p95 chứ không phải trung bình.
- [ ] Vì sao tồn kho lưu theo loại phòng × đêm.
- [ ] Vì sao booking lưu ảnh chụp giá, tiền dùng `DECIMAL`.
- [ ] Constraint làm lưới an toàn: `CHECK` chống overbooking, unique idempotency key, unique `direct_key`.
- [ ] Giữ trạng thái đăng ký E-Learning khớp tiến độ từng bài.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| requirement | /rɪˈkwaɪərmənt/ | yêu cầu | "Before writing code, I list the open questions in the requirements." |
| acceptance criteria | /əkˈseptəns kraɪˈtɪriə/ | tiêu chí chấp nhận | "I write acceptance criteria in Given-When-Then form so they become tests." |
| assumption | /əˈsʌmpʃn/ | giả định | "I documented that assumption and asked the product owner to confirm it." |
| out of scope | /aʊt əv skoʊp/ | ngoài phạm vi | "Refunds are out of scope for the first release." |
| non-functional requirement | /ˌnɑːn ˈfʌŋkʃənl rɪˈkwaɪərmənt/ | yêu cầu phi chức năng | "Our key non-functional requirement is zero overbooking." |
| junction table | /ˈdʒʌŋkʃn ˈteɪbl/ | bảng nối | "We model the many-to-many relationship with a junction table." |
| inventory | /ˈɪnvəntɔːri/ | tồn kho (số phòng trống) | "Inventory is stored per room type per night." |
| snapshot | /ˈsnæpʃɑːt/ | ảnh chụp dữ liệu | "The booking stores a price snapshot taken at checkout." |
| throughput | /ˈθruːpʊt/ | thông lượng | "The search API must sustain a throughput of 50 requests per second." |
| trade-off | /ˈtreɪd ɔːf/ | đánh đổi | "Optimistic locking avoids holding locks, but the trade-off is retries under contention." |
| schema migration | /ˈskiː.mə maɪˈɡreɪ.ʃən/ | thay đổi cấu trúc DB có phiên bản | "Every schema change goes through a versioned Flyway migration." |
| percentile | /pərˈsen.taɪl/ | phân vị (p95, p99) | "We set the target on the 95th percentile, because averages hide the slow tail." |

