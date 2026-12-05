---
title: "Phân tích yêu cầu và thiết kế dữ liệu qua ví dụ đặt phòng khách sạn"
description: "Dùng ví dụ mẫu đặt phòng khách sạn để biến đề bài mơ hồ thành đặc tả kiểm chứng được (câu hỏi mở, phạm vi, BDD, NFR có số đo), rồi thiết kế entity, review thiết kế, ERD và DDL, nhìn từ góc độ senior, rồi áp dụng cho pet project E-Learning."
date: 2026-11-17
area: system-design
level: mid
access: pro
kind: practice
series: backend-fundamentals
tags: [requirements-analysis, bdd, non-functional-requirements, erd, schema-design]
---

> Cụm bài **Thực hành backend**: **1. Yêu cầu và thiết kế dữ liệu** · [2. API và chống overbooking](/posts/pet-project-api-va-trien-khai) · [3. Ôn tập phỏng vấn](/posts/pet-project-thuc-hanh-phan-2) · [4. Đệ quy và sắp xếp](/posts/bai-tap-de-quy-va-sap-xep) · [5. Bài tập SQL](/posts/bai-tap-sql-join-group-by) · [6. SQL trên database E-Learning](/posts/bai-tap-sql-e-learning)

:::summary
```mermaid
flowchart LR
  Q["Câu hỏi mở"] --> P["Phạm vi + ngoài phạm vi"]
  P --> B["BDD"]
  B --> N["NFR có số đo"]
  N --> D["Entity, review, DDL"]
```

- Quy trình: câu hỏi mở → phạm vi (cả "ngoài phạm vi") → BDD → NFR có số đo → thiết kế.
- NFR cần số, tải và cách đo: "p95 < 300 ms ở 50 req/s", không phải "phải nhanh".
- Tồn kho theo **loại phòng × từng đêm** (`room_inventory`), không phải cột `available_rooms`.
- Lưới an toàn cuối: `CHECK` (MySQL 8.0.16+) và unique idempotency key trong DB.
- Booking lưu **ảnh chụp giá**; tiền dùng `DECIMAL`, không dùng `FLOAT/DOUBLE`.

**Đọc tiếp nếu:** bạn sắp bắt đầu pet project và chỉ có một câu đề bài mơ hồ.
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

## 1. Vấn đề

Đề: "người dùng tìm khách sạn theo địa điểm, số người, ngày ở; xem chi tiết; rồi đặt phòng". Dev mở IDE ngay, thêm cột `available_rooms` vào loại phòng. Tuần sau, booking tháng 12 "ăn" mất phòng tháng 1, và hai người cùng đặt được căn phòng cuối cùng.

## 2. Ý chính

Đặc tả như bản vẽ trước khi xây nhà. Pet project thì tự quyết và **ghi lại giả định**.

| Bước | Làm gì | Ví dụ |
| --- | --- | --- |
| **Câu hỏi mở** | liệt kê chỗ chưa rõ | "địa điểm" là thành phố hay toạ độ? giá có đổi theo ngày? **hai người cùng đặt phòng cuối thì sao?** |
| **Phạm vi** | ghi cả "ngoài phạm vi" để chặn scope creep | ngoài: thanh toán thật, huỷ/hoàn tiền, đa tiền tệ |
| **BDD** | Given / When / Then, phủ happy path, edge case, lỗi | xem mục 3 |
| **NFR có số** | con số + tải + cách đo | tìm kiếm p95 < 300 ms ở 50 req/s; không bao giờ overbooking |
| **Thiết kế** | danh từ thành entity, rồi review chỗ sẽ vỡ | 5 chỗ ở bảng dưới |

### 2.1 Năm chỗ thiết kế đầu tiên sẽ vỡ

| # | Thiết kế đầu | Sửa |
| --- | --- | --- |
| 1 | Một cột `available_rooms` | **`room_inventory`**: loại phòng × đêm, tổng phòng, đã đặt, giá đêm đó |
| 2 | Booking không có trạng thái | `PENDING → CONFIRMED → COMPLETED`, hoặc `CANCELLED`/`EXPIRED` |
| 3 | Ảnh, tiện ích là chuỗi phân cách dấu phẩy | bảng `hotel_image`, `amenity` + bảng nối |
| 4 | Review không gắn lần ở | `booking_id` unique: chặn review "ảo" |
| 5 | Tiền dùng `FLOAT/DOUBLE` | `DECIMAL`; booking lưu giá lúc đặt, không join giá hiện tại |

| Cách giữ quy tắc | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Constraint trong DB (`CHECK`, `UNIQUE`, FK) | bất biến không được phá: không overbooking, không đặt trùng | quy tắc nghiệp vụ hay đổi (coupon, khuyến mãi) |
| Kiểm tra trong code | thông báo lỗi thân thiện, quy tắc phức tạp | làm lưới an toàn duy nhất |

## 3. Áp dụng

```gherkin
Scenario: Hai người tranh căn phòng cuối cùng
  Given Deluxe còn đúng 1 phòng đêm 2026-12-02
  When hai request đặt 1 phòng đến đồng thời
  Then đúng một request nhận 201, request còn lại nhận 409

Scenario: Gửi lại cùng một request
  Given tôi đã đặt thành công với Idempotency-Key "abc"
  When tôi gửi lại đúng request đó với cùng key
  Then tôi nhận lại booking cũ, không có booking thứ hai
```

```sql
CREATE TABLE room_inventory (
  room_type_id BIGINT NOT NULL,
  stay_date    DATE   NOT NULL,
  total_rooms  INT    NOT NULL,
  booked_rooms INT    NOT NULL DEFAULT 0,
  price        DECIMAL(12,2) NOT NULL,                        -- giá theo từng đêm
  PRIMARY KEY (room_type_id, stay_date),
  CONSTRAINT chk_no_overbooking CHECK (booked_rooms BETWEEN 0 AND total_rooms)  -- MySQL 8.0.16+
);
-- booking: ... status VARCHAR(20), final_price DECIMAL(12,2), idempotency_key VARCHAR(64),
--          CONSTRAINT uk_booking_idem UNIQUE (user_id, idempotency_key)
```

Trước 8.0.16, MySQL chấp nhận cú pháp `CHECK` rồi bỏ qua. Mỗi scenario BDD thành một test; NFR "không overbooking" thành test đồng thời cộng constraint.

::::deep[Áp dụng cho E-Learning]
- **Câu hỏi mở**: mấy giảng viên một khoá; "hoàn thành bài" là gì (video xem 90%? học viên tự bấm?); khi nào lượt đăng ký chuyển START → PROCESSING → DONE; chấm điểm khi chưa học xong được không.
- **BDD**: đăng ký khoá; đăng ký trùng (409); hoàn thành bài cuối thì khoá DONE; không đánh dấu được bài của khoá khác.
- **NFR**: "khoá học của tôi" p95 < 300 ms với 50 lượt đăng ký mỗi học viên; cập nhật tiến độ p95 < 150 ms và idempotent.
- **Bẫy**: `user_course.status` và `user_course_lesson.status` là hai nguồn cho một sự thật. Cập nhật cả hai trong **cùng một transaction**, viết rõ quy tắc khi thêm bài vào khoá đã DONE, chạy truy vấn đối soát định kỳ.
::::

## 4. Làm việc với AI

**Giao cho AI:** liệt kê câu hỏi mở từ đề bài, viết nháp BDD, sinh ERD và DDL từ danh sách entity.

**Tự kiểm:**

- [ ] Có danh sách "ngoài phạm vi" và giả định đã ghi lại.
- [ ] Mỗi NFR có con số, tải và cách đo.
- [ ] Có scenario cho tranh chấp đồng thời và gửi lại request.
- [ ] Tồn kho theo đêm, không một cột tổng; tiền là `DECIMAL`.
- [ ] Bất biến quan trọng có constraint trong DB, không chỉ trong code.

## 5. Bài tập

### Bài 1: Thiết kế database cho ứng dụng nhắn tin

Người dùng nhắn 1–1 hoặc tạo phòng chat nhiều người. AI đề xuất hai bảng tin nhắn: `direct_message(sender, receiver, …)` và `group_message(group_id, …)`. Bạn thiết kế thế nào?

::::deep[Lời giải Bài 1]
- **Coi chat 1–1 cũng là một cuộc hội thoại** có đúng hai thành viên: một bảng `conversation`, một `conversation_member(conversation_id, user_id, last_read_message_id)`, một `message(conversation_id, sender_id, content, created_at, deleted_at)`. Hai bảng tin nhắn là gấp đôi query và code.
- Cột `direct_key` = "id nhỏ:id lớn" + unique: hai người chỉ có **một** cuộc chat 1–1, kể cả khi cùng bấm "nhắn tin".
- `last_read_message_id` thay cho bảng "đã đọc từng tin": một dòng mỗi người mỗi phòng thay vì mỗi người mỗi tin.
- Tải tin cũ bằng keyset: `WHERE conversation_id = :c AND id < :beforeId ORDER BY id DESC LIMIT 50`, không `OFFSET`.
- Hàng tỉ tin: partition/shard theo `conversation_id`.
::::

### Bài 2: Duyệt NFR do AI viết

AI viết NFR: "Hệ thống phải nhanh, ổn định, bảo mật và dễ mở rộng". Viết lại thành 4 NFR kiểm chứng được cho đặt phòng khách sạn.

::::deep[Lời giải Bài 2]
- **Nhanh**: tìm kiếm p95 < 300 ms ở 50 req/s với 10.000 khách sạn; kiểm bằng load test k6.
- **Ổn định**: availability 99,9% mỗi tháng (~43 phút downtime); uptime monitor.
- **Đúng đắn**: tổng phòng đã đặt mỗi đêm ≤ tổng phòng; test đồng thời + `CHECK`. Đặt idempotent theo `Idempotency-Key` trong 24 giờ.
- **Bảo mật**: chỉ chủ booking hoặc admin xem được booking; test phân quyền. "Dễ mở rộng" bỏ, hoặc đổi thành ngưỡng cụ thể ("chịu 5× tải hiện tại khi thêm instance").
::::

## Tóm tắt

- Câu hỏi mở → phạm vi → BDD → NFR có số → thiết kế.
- Câu hỏi hay bị bỏ qua nhất: hai người cùng đặt phòng cuối.
- Tồn kho theo loại phòng × đêm; booking lưu ảnh chụp giá.
- Tiền là `DECIMAL`; bất biến có `CHECK` và `UNIQUE` trong DB.
- Ghi lại giả định và danh sách ngoài phạm vi.

Đọc tiếp: [Phần 2: API và chống overbooking](/posts/pet-project-api-va-trien-khai).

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
