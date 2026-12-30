---
title: "Phân tích yêu cầu và thiết kế dữ liệu qua ví dụ đặt phòng khách sạn"
description: "Đề chỉ có một câu: người dùng tìm khách sạn rồi đặt phòng. Đi từ câu đó tới những câu cần hỏi, kịch bản kiểm chứng được, vài con số, rồi mới tới bảng dữ liệu, và vì sao một cột available_rooms là không đủ."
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
Trước khi mở IDE, viết ra những chỗ đề bài chưa nói và tự chốt câu trả lời. Mỗi yêu cầu nên thành một kịch bản hoặc một con số đo được, vì chỉ những thứ đó mới kiểm tra được. Với đặt phòng, số phòng trống phải lưu theo từng đêm, và database phải là nơi chặn cuối cùng.
:::

::::sheet
### Các bước phân tích yêu cầu trước khi thiết kế
Đề bài chỉ có một câu về đặt phòng. Bạn liệt kê câu hỏi mở, viết đặc tả kiểm chứng được, rồi mới thiết kế dữ liệu.

```mermaid
flowchart TD
  A["Câu hỏi mở"] --> B["Phạm vi: trong và ngoài"]
  B --> C["BDD Given/When/Then"]
  C --> D["NFR có số đo"]
  D --> E["Thiết kế dữ liệu"]
```

### Câu hỏi làm rõ yêu cầu và phạm vi
Mỗi câu trả lời có thể làm đổi schema. Câu hay bị bỏ qua nhất là hai người cùng đặt căn phòng cuối thì xử lý thế nào.

- Giá có đổi theo ngày không, có thuế phí không
- Giữ phòng bao lâu, có cho huỷ và hoàn tiền không
- Có bao nhiêu khách sạn, bao nhiêu req/s, múi giờ nào
- Ghi rõ phần ngoài phạm vi để tránh scope creep

### Tiêu chí chấp nhận BDD và yêu cầu phi chức năng (NFR)
Tiêu chí chấp nhận viết theo **Given / When / Then** thì chuyển thẳng được thành test. Mỗi **NFR** cần có ngưỡng, mức tải và cách đo.

| Yêu cầu | Kiểm chứng |
| --- | --- |
| Tìm kiếm p95 < 300 ms ở 50 req/s | Load test |
| Không bao giờ overbooking | Test đồng thời + constraint |
| Idempotent theo key trong 24h | Integration test |
| Sẵn sàng 99,9% (~43 phút/tháng) | Uptime monitor |

### Bảng room_inventory lưu phòng trống theo từng đêm
Một cột `available_rooms` không cho biết còn phòng từ ngày A đến ngày B hay không. Vì vậy bạn lưu một dòng cho mỗi loại phòng mỗi đêm, kèm giá đêm đó.

```sql
CREATE TABLE room_inventory (
  room_type_id BIGINT, stay_date DATE,
  total_rooms INT, booked_rooms INT,
  price DECIMAL(12,2),
  PRIMARY KEY (room_type_id, stay_date),
  CHECK (booked_rooms
         BETWEEN 0 AND total_rooms));
```

### Lỗi thiết kế bảng booking và cách sửa
Bảng booking cần có trạng thái ngay từ đầu và lưu lại giá lúc đặt, gọi là **price snapshot**.

| Vấn đề | Sửa |
| --- | --- |
| Thiếu trạng thái booking | `PENDING → CONFIRMED → ...` |
| Ảnh, tiện ích là chuỗi | Bảng riêng hoặc JSON |
| Người chưa ở vẫn viết review | Review có `booking_id` unique |
| Tiền dùng `DOUBLE` | `DECIMAL` |

### Ghi nhớ
- Hỏi trước, ghi lại giả định, rồi mới thiết kế.
- Booking và coupon là quan hệ N–M, cần bảng nối `booking_coupon`.
- `CHECK` là lớp bảo vệ cuối, MySQL từ 8.0.16 mới thực thi.
- Luật không được vỡ đặt ở database, luật hay đổi đặt trong code.
### Điểm phỏng vấn
- Vì sao booking lưu giá? → Để khách sạn đổi giá thì booking cũ không đổi theo.
- Vì sao lưu phòng trống theo đêm? → Mỗi đêm số phòng trống khác nhau.
- Viết lại "hệ thống phải nhanh" thế nào? → Nêu ngưỡng p95, mức tải và cách đo.
### Lỗi thường gặp
- Viết NFR kiểu "phải nhanh, ổn định" nên không test được.
- Lưu tiền bằng `FLOAT/DOUBLE` nên bị sai số làm tròn.
- Hiển thị giá hiện tại của phòng cho đơn đã đặt.
::::

Đề pet project gói trong một câu: "người dùng tìm khách sạn theo địa điểm, số người, ngày ở, xem chi tiết rồi đặt phòng". Tối đó bạn tạo bảng loại phòng với cột `available_rooms`, mỗi lần đặt thì trừ một. Một tuần sau, khách đặt tháng 12 làm phòng tháng 1 cũng hết, và hai người cùng đặt được căn phòng cuối. Sửa thì phải đổi bảng, kéo theo gần hết code.

## Câu hỏi làm rõ yêu cầu đặt phòng và phạm vi bản đầu

**Tìm những chỗ đề bài chưa nói, tự chốt câu trả lời và ghi cả những thứ quyết định không làm.**

| Chữ trong đề | Câu cần hỏi |
| --- | --- |
| "Địa điểm" | Tên thành phố hay bán kính quanh toạ độ? |
| Giá | Cuối tuần có khác không? |
| "Đặt phòng" | Giữ phòng bao lâu khi khách chưa trả tiền? |
| "Đặt phòng" | Hai người cùng bấm đặt căn cuối thì sao? Câu này hay bị bỏ qua nhất |

Đi làm thì hỏi người ra yêu cầu. Pet project thì tự chốt, ví dụ bản đầu không thanh toán thật, không huỷ, không nhiều loại tiền. Nhờ vậy bản đầu đủ nhỏ để làm xong.

## Viết tiêu chí chấp nhận theo BDD Given/When/Then

**Viết yêu cầu thành kịch bản có điều kiện, hành động và kết quả thì mới biết đã làm xong hay chưa.**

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

Kiểu viết này gọi là BDD. Mỗi kịch bản chuyển thẳng thành một test, và lúc viết bạn thấy ra trường hợp chưa nghĩ tới.

Bản đầu chỉ cần kịch bản cho đường chạy bình thường, vài ca lỗi và chỗ hai người tranh nhau.

## Viết yêu cầu phi chức năng có ngưỡng, mức tải và cách đo

**"Phải nhanh" thì không ai kiểm tra được. Yêu cầu phi chức năng cần đủ ngưỡng, mức tải và cách đo.**

| Phần | Ví dụ cho tìm kiếm |
| --- | --- |
| Ngưỡng | 95% lượt tìm trả lời dưới 300 ms |
| Mức tải | 50 request mỗi giây |
| Cách đo | k6 với 10.000 khách sạn |

Con số đầu tiên có thể là đoán. Đo ra 900 ms thì bạn biết mình cần thêm index, còn chữ "nhanh" không cho gì để đối chiếu.

## Thiết kế bảng room_inventory lưu phòng trống theo từng đêm

**Mỗi đêm có số phòng trống khác nhau, nên lưu một dòng cho mỗi loại phòng mỗi đêm và để database chặn đặt quá.**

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

| Luật | Đặt ở đâu |
| --- | --- |
| Không đặt quá số phòng | `CHECK`, chặn cả race condition lẫn câu UPDATE chạy tay |
| Gửi lại không tạo booking thứ hai | `UNIQUE (user_id, idempotency_key)` |
| Luật hay đổi như mã giảm giá | Code, sửa nhanh và báo lỗi rõ |

MySQL trước 8.0.16 nhận cú pháp `CHECK` nhưng bỏ qua, không báo gì. Hãy thử chèn một dòng sai để kiểm.

Bảng booking cần thêm ba điều:

- Lưu giá lúc đặt, để khách sạn tăng giá thì đơn cũ không đổi theo.
- Tiền dùng `DECIMAL`, vì `DOUBLE` cộng vài lần là lệch.
- Có trạng thái từ đầu: đang giữ chỗ, đã xác nhận, hết hạn, đã huỷ.

[Phần 2](https://steelreed.com/posts/pet-project-api-va-trien-khai/) viết câu lệnh trừ phòng sao cho hai người không cùng thắng.

## Bài tập

### Bài 1: Thiết kế database cho ứng dụng nhắn tin

Người dùng nhắn riêng hai người, hoặc lập phòng nhiều người. AI đề xuất hai bảng: `direct_message(sender, receiver, …)` và `group_message(group_id, …)`. Bạn thiết kế thế nào?

::::deep[Lời giải Bài 1]
Hai bảng tin nhắn nghĩa là mỗi tính năng về sau, từ tìm kiếm tới xoá tin, phải viết hai lần. Coi nhắn riêng cũng là một phòng, chỉ có hai người. Khi đó còn ba bảng: `conversation`, `conversation_member(conversation_id, user_id, last_read_message_id)` và `message(conversation_id, sender_id, content, created_at)`.

Hai người cùng lúc bấm "nhắn tin" cho nhau có thể tạo ra hai phòng. Chặn bằng một cột `direct_key` ghép hai id theo thứ tự nhỏ trước lớn sau, và đặt unique.

Tin đã đọc thì chỉ cần nhớ tin cuối cùng mỗi người đã xem, đó là `last_read_message_id`. Lưu từng tin từng người thì phòng 100 người mỗi tin sinh 100 dòng.

Tải tin cũ bằng `WHERE conversation_id = :c AND id < :beforeId ORDER BY id DESC LIMIT 50`. Dùng `OFFSET` thì càng cuộn lên càng chậm.
::::

### Bài 2: Viết lại yêu cầu phi chức năng để kiểm được

AI viết: "Hệ thống phải nhanh, ổn định, bảo mật và dễ mở rộng". Viết lại thành những yêu cầu kiểm được cho trang đặt phòng.

::::deep[Lời giải Bài 2]
Nhanh: 95% lượt tìm dưới 300 ms ở 50 request mỗi giây với 10.000 khách sạn, đo bằng k6.

Ổn định: chạy được 99,9% thời gian mỗi tháng, tức được phép ngừng khoảng 43 phút, theo dõi từ bên ngoài. Với pet project trên một máy thì 99% là mức thực tế hơn.

Bảo mật: chỉ chủ đơn và admin xem được đơn, có test đăng nhập bằng người khác và mong nhận lỗi.

"Dễ mở rộng" thì bỏ, hoặc đổi thành "thêm một instance thì chịu được gấp đôi tải". Và còn thiếu yêu cầu quan trọng nhất: không đêm nào số phòng đã đặt vượt tổng số phòng, kiểm bằng test nhiều luồng cùng đặt.
::::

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
