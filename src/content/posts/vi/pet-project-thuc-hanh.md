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

Bạn chọn pet project là trang đặt phòng khách sạn. Đề gói trong một câu: "người dùng tìm khách sạn theo địa điểm, số người, ngày ở, xem chi tiết rồi đặt phòng". Nghe đủ rõ, nên tối đó bạn mở IDE, tạo bảng loại phòng với cột `available_rooms`, mỗi lần đặt thì trừ một.

Một tuần sau, khách đặt phòng tháng 12 làm phòng tháng 1 cũng hết. Rồi hai người cùng đặt được căn phòng cuối. Sửa lỗi thứ nhất phải đổi bảng, đổi bảng là đổi gần hết code đã viết.

## Những câu nên hỏi trước

Cả hai lỗi đều nằm trong câu đề bài, ở chỗ nó không nói gì. Đọc lại và gạch chân từng chữ còn mơ hồ. "Địa điểm" là tên thành phố hay một bán kính quanh toạ độ? Giá cuối tuần có khác không? Giữ phòng bao lâu khi khách chưa trả tiền? Và câu hay bị bỏ qua nhất: hai người cùng bấm đặt căn cuối thì sao?

Đi làm thì hỏi người ra yêu cầu. Pet project không có ai để hỏi, nên bạn tự trả lời và ghi lại, kể cả những thứ quyết định không làm. Ví dụ bản đầu không thanh toán thật, không huỷ, không nhiều loại tiền. Danh sách "không làm" này cứu bạn khỏi việc ba tháng sau vẫn chưa xong bản đầu. Lúc phỏng vấn, nó cũng cho thấy bạn biết mình đã bỏ gì và vì sao.

## Viết câu trả lời thành kịch bản

"Không được đặt trùng" là một mong muốn. Để biết đã làm xong hay chưa, viết nó thành một chuyện cụ thể có đầu có cuối:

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

Kiểu viết Given, When, Then này gọi là BDD. Cái hay là mỗi kịch bản chuyển thẳng thành một test, và viết ra rồi mới lộ những ca mình chưa nghĩ. Kịch bản thứ hai thường chỉ xuất hiện khi có người hỏi: mạng chập, app gửi lại thì sao?

Đừng viết kịch bản cho mọi thứ. Đường chạy bình thường, vài ca lỗi, và chỗ hai người tranh nhau là đủ cho bản đầu.

## Chữ "nhanh" cần một con số

Còn những yêu cầu không phải chức năng, như "tìm kiếm phải nhanh". Câu đó không ai sai được mà cũng không ai kiểm được. Thêm vào ba thứ là nó dùng được: ngưỡng, mức tải, và cách đo. Ví dụ "95% lượt tìm trả lời dưới 300 ms khi có 50 request mỗi giây, đo bằng k6 với 10.000 khách sạn".

Con số đầu tiên có thể là đoán. Đoán rồi đo vẫn hơn, vì khi đo ra 900 ms bạn biết mình cần thêm index, còn với chữ "nhanh" thì cãi nhau tới tối.

## Một dòng cho mỗi đêm

Giờ mới tới bảng. Câu cần trả lời là "loại phòng này còn chỗ từ ngày 2 tới ngày 5 không?", mà mỗi đêm trong khoảng đó có số phòng trống khác nhau. Vậy lưu một dòng cho mỗi loại phòng mỗi đêm, tiện thể để giá của đêm đó ở đấy luôn:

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

Dòng `CHECK` là lưới cuối. Code có lỗi tranh nhau, hoặc có người chạy tay một câu UPDATE, database vẫn không cho số phòng đã đặt vượt tổng. MySQL trước 8.0.16 nhận cú pháp này rồi lặng lẽ bỏ qua, nên kiểm bằng cách thử chèn một dòng sai. `UNIQUE (user_id, idempotency_key)` làm việc tương tự cho kịch bản gửi lại.

Những luật không bao giờ được vỡ thì đặt ở database như vậy. Luật hay đổi như mã giảm giá thì để trong code, nơi bạn sửa nhanh và trả được câu báo lỗi tử tế.

Nhìn qua bảng đặt phòng thêm một lượt. Nó phải lưu giá lúc đặt, đừng đi lấy giá hiện tại, vì tuần sau khách sạn tăng giá thì đơn cũ không được đổi theo. Tiền dùng `DECIMAL`, vì `DOUBLE` cộng vài lần là lệch. Và nó cần trạng thái ngay từ đầu: đang giữ chỗ, đã xác nhận, hết hạn, đã huỷ.

[Phần 2](https://steelreed.com/posts/pet-project-api-va-trien-khai/) viết câu lệnh trừ phòng trên bảng này sao cho hai người không cùng thắng.

## Bài tập

### Bài 1: Database cho ứng dụng nhắn tin

Người dùng nhắn riêng hai người, hoặc lập phòng nhiều người. AI đề xuất hai bảng: `direct_message(sender, receiver, …)` và `group_message(group_id, …)`. Bạn thiết kế thế nào?

::::deep[Lời giải Bài 1]
Hai bảng tin nhắn nghĩa là mỗi tính năng về sau, từ tìm kiếm tới xoá tin, phải viết hai lần. Coi nhắn riêng cũng là một phòng, chỉ có hai người. Khi đó còn ba bảng: `conversation`, `conversation_member(conversation_id, user_id, last_read_message_id)` và `message(conversation_id, sender_id, content, created_at)`.

Hai người cùng lúc bấm "nhắn tin" cho nhau có thể tạo ra hai phòng. Chặn bằng một cột `direct_key` ghép hai id theo thứ tự nhỏ trước lớn sau, và đặt unique.

Tin đã đọc thì chỉ cần nhớ tin cuối cùng mỗi người đã xem, đó là `last_read_message_id`. Lưu từng tin từng người thì phòng 100 người mỗi tin sinh 100 dòng.

Tải tin cũ bằng `WHERE conversation_id = :c AND id < :beforeId ORDER BY id DESC LIMIT 50`. Dùng `OFFSET` thì càng cuộn lên càng chậm.
::::

### Bài 2: Viết lại yêu cầu của AI

AI viết: "Hệ thống phải nhanh, ổn định, bảo mật và dễ mở rộng". Viết lại thành những yêu cầu kiểm được cho trang đặt phòng.

::::deep[Lời giải Bài 2]
Nhanh: 95% lượt tìm dưới 300 ms ở 50 request mỗi giây với 10.000 khách sạn, đo bằng k6.

Ổn định: chạy được 99,9% thời gian mỗi tháng, tức được phép chết khoảng 43 phút, theo dõi từ bên ngoài. Với pet project trên một máy thì 99% là thật thà hơn.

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
