---
title: "Tài liệu kiến trúc phần 2: ADR, quality requirement, sổ rủi ro và ví dụ address component"
description: "Ghi quyết định bằng ADR có phương án bị loại và hệ quả, biến 'nhanh, ổn định' thành quality requirement đo được, sổ rủi ro và nợ kỹ thuật, và một solution design mẫu cho address component với schema PostgreSQL đã chạy thử và các lỗi cần review."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [adr, quality-requirements, technical-debt, solution-design, optimistic-locking]
---

> Cụm bài **Tài liệu kiến trúc**: [1. arc42, C4 và docs-as-code](/posts/tai-lieu-kien-truc-c4-arc42-adr) · **2. ADR, quality requirement và ví dụ address component**

[Phần 1](/posts/tai-lieu-kien-truc-c4-arc42-adr) đã dựng khung tài liệu (arc42), cách vẽ sơ đồ (C4), runtime và deployment view. Phần này lo ba thứ mà code không bao giờ tự nói: **vì sao** chọn thiết kế này (ADR), thiết kế phải **đạt bao nhiêu** (quality requirement), và team đang **chấp nhận rủi ro gì** (sổ rủi ro, nợ kỹ thuật). Cuối bài là một solution design mẫu cho address component, có schema chạy thử trên PostgreSQL 16 và các điểm cần sửa khi review.

## 1. ADR: ghi lại quyết định và lý do

Một **Architecture Decision Record** là một ghi chép ngắn cho **một** quyết định có ý nghĩa kiến trúc. Format gốc của Michael Nygard có năm phần: Title, Status, Context, Decision, Consequences. Template của khoá học gom các ADR vào một bảng: thứ tự, tiêu đề, quyết định **kèm trade-off**, hệ quả **tích cực và tiêu cực**, trạng thái, link chi tiết.

Ví dụ một ADR đầy đủ:

```markdown
# ADR-004: Lưu địa chỉ theo cột cấp hành chính chung, không theo trường riêng từng nước

Status: Accepted (2026-11-10)

## Context
Địa chỉ được nhập ở nhiều nước; mỗi nước có hệ cấp hành chính khác nhau
(tỉnh/huyện/xã, state/city, province/city/barangay). Bản cũ có cột riêng cho từng
nước, mỗi lần mở thị trường mới phải đổi schema và code ở 4 service.

## Decision
Dùng các cột admin_level1..3 (cấp 1 là lớn nhất) cộng country_code; ý nghĩa từng cấp
theo nước nằm ở master data. Không thêm admin_level4: chưa thị trường nào cần (YAGNI),
khi cần sẽ thêm cột nullable, là thay đổi tương thích.

## Alternatives
- Cột riêng từng nước: rõ nghĩa nhưng mỗi nước mới là một migration.
- Một cột JSONB tự do: linh hoạt nhất nhưng mất ràng buộc, khó index, khó validate.

## Consequences
+ Mở nước mới chỉ cần thêm master data, không đổi schema.
+ Một API, một bộ validate cho mọi nước.
- Tên cột không tự giải thích; người đọc phải tra bảng ánh xạ theo nước.
- Nước có hơn 3 cấp cần migration (đã chấp nhận, xem rủi ro R-03).
```

:::tradeoff[ADR trong repo hay trên wiki]{level=senior}
- **Trong repo** (`docs/adr/0004-admin-levels.md`, cùng PR với code): được review như code, có lịch sử git, nằm cạnh thứ nó giải thích; người đọc code thấy ngay. Nhược: người không kỹ thuật khó tìm; quyết định liên quan nhiều repo phải chọn một nơi đặt.
- **Trên wiki** (Confluence, Notion): dễ đọc, dễ bình luận cho product và business. Nhược: tách khỏi code, không ai biết còn đúng không, link chết khi đổi công cụ.
- Thực tế hay làm: ADR của một service ở trong repo của service đó; quyết định cấp công ty ở một repo `architecture` riêng, render ra site nội bộ để ai cũng đọc được.
:::

:::pitfall[Sửa nội dung ADR cũ làm mất dấu vết lý do]{level=mid}
ADR là bản ghi lịch sử: một khi đã `Accepted`, không sửa nội dung quyết định cho khớp hiện tại. Khi đổi ý, viết ADR mới, ghi `Supersedes ADR-004`, và đổi trạng thái ADR cũ thành `Superseded by ADR-011`. Sửa thẳng ADR cũ xoá mất câu trả lời cho câu hỏi "hồi đó vì sao làm vậy", tức là đúng thứ ADR sinh ra để giữ. Cũng đừng viết ADR không có mục Alternatives: không có phương án bị loại thì không có quyết định, chỉ có mô tả.
:::
Thêm một ADR mẫu ngắn, viết sau một cuộc tranh luận trong code review: bài tập 2 của bài [Code review: giải quyết bất đồng và hai buổi review mẫu](/posts/code-review-bat-dong-va-review-mau) ghi lại quyết định timeout 2 giây cho bước kiểm tra gian lận trên luồng thanh toán đồng bộ, có đủ bối cảnh bằng con số (p99 2 s, 200 worker thread), các phương án bị loại kèm lý do, và điều kiện xem lại.

## 2. Quality requirement: đo được, hoặc coi như không có

"Hệ thống phải nhanh và ổn định" không kiểm tra được, nên không dùng để quyết định gì được. Template của khoá học dùng bảng: **context, source, metric, expected, actual**. Ví dụ gốc: Payment | end users | TPS | 1500. Dòng đó vẫn thiếu nhiều thứ; một bản đo được:

| Context | Source | Metric | Expected | Actual | Cách đo |
| --- | --- | --- | --- | --- | --- |
| Tạo thanh toán, giờ cao điểm | End users qua mobile | Throughput duy trì 15 phút | ≥ 1.500 TPS | 1.720 TPS | Load test k6 trên staging cấu hình bằng prod |
| Tạo thanh toán, giờ cao điểm | End users | Latency | p99 ≤ 300 ms ở 1.500 TPS | p99 = 410 ms | Cùng test; histogram ở API gateway |
| Tạo thanh toán | End users | Tỉ lệ lỗi 5xx | ≤ 0,1% | 0,02% | Cùng test |
| Payment Service | Ops | Khả dụng hàng tháng | ≥ 99,95% (≈ 22 phút downtime/tháng) | 99,97% | SLO từ synthetic probe |
| Primary DB hỏng | Ops | RPO / RTO | RPO = 0, RTO ≤ 5 phút | Chưa diễn tập | Diễn tập failover hằng quý |

Cột **Actual** biến bảng từ "mong muốn" thành "kiểm tra": dòng latency đang trượt mục tiêu, và dòng failover chưa được chứng minh, cả hai nên chuyển thành rủi ro ở mục tiếp theo.

arc42 khuyên viết dưới dạng **quality scenario** sáu phần: *source* (ai), *stimulus* (làm gì), *environment* (trong điều kiện nào), *artifact* (tác động lên phần nào), *response* (hệ thống làm gì), *response measure* (đo thế nào). Ví dụ: "Khi một broker Kafka (artifact) chết (stimulus) trong giờ cao điểm (environment), việc tạo thanh toán (response) vẫn tiếp tục và không mất event nào đã được ack (measure: 0 event mất, p99 tăng không quá 2 lần trong 1 phút)."

:::pitfall[Yêu cầu chất lượng không có điều kiện đo thì không kiểm tra được]{level=senior}
"1.500 TPS" một mình chưa phải yêu cầu: 1.500 TPS của request nào (đọc hay ghi), payload cỡ nào, duy trì bao lâu, với latency bao nhiêu, dữ liệu trong DB lớn cỡ nào, trên hạ tầng nào? Một hệ thống đạt 1.500 TPS trong 10 giây với bảng rỗng và p99 = 5 giây vẫn "đạt" theo câu chữ. Một quality requirement tối thiểu phải có: loại tải, mức tải, thời gian duy trì, ngưỡng latency theo percentile (không dùng trung bình), tỉ lệ lỗi chấp nhận được, môi trường đo. Khi nhận yêu cầu mơ hồ ("nhanh", "chịu tải tốt"), hỏi lại cho tới khi có những con số đó.
:::
## 3. Sổ rủi ro và nợ kỹ thuật

Bảng theo template: **mô tả, priority, stakeholder bị ảnh hưởng, giải pháp, trạng thái**.

| ID | Rủi ro / nợ | Priority | Ảnh hưởng | Giải pháp | Trạng thái |
| --- | --- | --- | --- | --- | --- |
| R-01 | p99 tạo thanh toán 410 ms, vượt mục tiêu 300 ms | Cao | End users, Payment team | Bỏ một lời gọi đồng bộ sang fraud check, chuyển sang async | Đang làm |
| R-02 | Chưa diễn tập failover DB, RTO chưa được chứng minh | Cao | Ops, toàn bộ khách hàng | Diễn tập trên staging, rồi trên prod giờ thấp điểm | Đã lên lịch |
| R-03 | Nước có hơn 3 cấp hành chính cần migration | Thấp | Team mở thị trường | Thêm `admin_level4` nullable khi có nhu cầu | Chấp nhận |
| TD-01 | Gửi email trong transaction đặt chỗ | Trung bình | End users (email sai) | Chuyển sang transactional outbox | Backlog |

Hai thói quen làm bảng này có ích: mỗi dòng có **người chịu trách nhiệm** và **ngày xem lại**; "chấp nhận" là một trạng thái hợp lệ nhưng phải ghi ai chấp nhận và vì sao.
## 4. Ví dụ: solution design cho một address component

Phần này dựng lại theo mẫu một tài liệu solution design thực tế, đã bỏ mọi thông tin định danh, chỉ giữ cách làm.

**Vấn đề**: mỗi nước, mỗi kênh nhập địa chỉ một kiểu; dữ liệu không nhất quán, khó xác minh, và địa chỉ cần ở nhiều luồng (onboarding, cập nhật hồ sơ). **Mục tiêu**: một component địa chỉ chuẩn hoá, bản địa hoá được, là nguồn sự thật duy nhất, xác minh với master data địa giới. **Scope**: kênh mobile và web, luồng onboarding và cập nhật hồ sơ; *ngoài scope*: geocoding, địa chỉ giao hàng. **Giả định**: master data địa giới có sẵn và đúng; hạ tầng không cần thêm thành phần mới.

Tài liệu gốc có đủ các phần đã nói ở trên: context và container view (hiện tại và mục tiêu), sequence diagram cho hai cách thu thập (nhập tay, và trích từ giấy tờ chứng minh nơi cư trú), lấy địa chỉ, thiết kế DB, API contract và event contract.

Schema, viết lại cho PostgreSQL và đã chạy thử trên PostgreSQL 16:

```sql
CREATE TABLE address (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id       uuid         NOT NULL UNIQUE,         -- idempotency: retry không tạo bản thứ hai
  owner_type       text         NOT NULL,                -- CUSTOMER, MERCHANT...
  owner_id         bigint       NOT NULL,
  capture_method   text         NOT NULL CHECK (capture_method IN ('MANUAL', 'PROOF_OF_RESIDENCE')),
  verify_status    text         NOT NULL DEFAULT 'UNVERIFIED'
                                CHECK (verify_status IN ('UNVERIFIED', 'VERIFIED', 'FAILED')),
  channel          text         NOT NULL,                -- MOBILE, WEB, BACK_OFFICE
  country_code     char(2)      NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),   -- ISO 3166-1 alpha-2
  admin_level1     text,                                 -- tỉnh / state / province
  admin_level2     text,                                 -- quận, huyện / city
  admin_level3     text,                                 -- phường, xã / barangay
  address_line1    text         NOT NULL,                -- số nhà, toà nhà
  address_line2    text,                                 -- đường, thôn
  postal_code      text,
  latitude         numeric(9,6) CHECK (latitude BETWEEN -90 AND 90),
  longitude        numeric(9,6) CHECK (longitude BETWEEN -180 AND 180),
  verify_attempts  smallint     NOT NULL DEFAULT 0,
  failure_reason   text,
  version          int          NOT NULL DEFAULT 0,      -- optimistic locking
  created_at       timestamptz  NOT NULL DEFAULT now(),
  updated_at       timestamptz  NOT NULL DEFAULT now()
);
CREATE INDEX address_owner ON address (owner_type, owner_id);

-- Optimistic lock: chỉ cập nhật nếu chưa ai sửa trước
UPDATE address SET verify_status = 'VERIFIED', version = version + 1, updated_at = now()
WHERE id = 1 AND version = 0;   -- lần chạy thử: 1 dòng; câu thứ hai cùng version = 0: 0 dòng
```

Chạy thử: insert lại cùng `request_id` bị chặn bởi `address_request_id_key`; `country_code = 'vn'` bị check constraint từ chối; hai update cùng `version = 0` chỉ một câu thành công.

Những điểm đáng học từ thiết kế này:

- **Cột cấp hành chính chung** (`admin_level1..3`) thay vì tên riêng từng nước (ADR-004 ở mục 1), và quyết định *không* thêm cấp 4 được ghi lại cùng lý do.
- **`request_id` UNIQUE** để luồng thu thập địa chỉ an toàn khi client retry (xem [Idempotency phần 1](/posts/idempotency-trong-he-thong-phan-tan)).
- **`verify_status` và `capture_method`** là state rõ ràng, không phải cờ boolean; xem cách lưu enum ở bài [Enum trong database và API](/posts/enum-trong-database-va-api).
- **`version`** cho optimistic locking khi người dùng và job xác minh cùng sửa một địa chỉ.
- **`verify_attempts` và `failure_reason`** để vận hành trả lời được "vì sao địa chỉ này mãi chưa xác minh".

:::pitfall[Độ chính xác tọa độ quá mức là lãng phí, quá thấp là sai vị trí]{level=mid}
Bản thiết kế gốc khai báo latitude `DECIMAL(16,14)` và longitude `DECIMAL(17,14)`. 14 chữ số thập phân của độ tương ứng khoảng 1 nanomet, xa hơn mọi GPS điện thoại (sai số vài mét). Quy đổi nhanh: 4 chữ số thập phân ≈ 11 m, 5 ≈ 1,1 m, 6 ≈ 0,11 m. `NUMERIC(9,6)` (hoặc `(10,7)`) là đủ cho địa chỉ. Ngược lại, dùng `FLOAT` 4 byte chỉ còn khoảng 7 chữ số có nghĩa, ở kinh độ 105.xx sai số có thể vài mét. Nếu cần truy vấn "trong bán kính", dùng kiểu `geography(Point, 4326)` của PostGIS thay vì hai cột số. Cùng tinh thần: `country_code` theo ISO 3166-1 alpha-2 là đúng 2 ký tự, `VARCHAR(4)` trong bản gốc để lọt giá trị rác; và `DATETIME(3)` của MySQL không lưu múi giờ, trên PostgreSQL nên dùng `timestamptz`.
:::

:::tradeoff[Xác minh địa chỉ đồng bộ hay bất đồng bộ với master data]{level=senior}
- **Đồng bộ, fail-closed**: gọi master data trong request, lỗi hoặc timeout thì chặn bước onboarding. Dữ liệu luôn sạch, nhưng uptime của onboarding giờ phụ thuộc uptime của master data, và latency cộng thêm lời gọi đó.
- **Đồng bộ, fail-open**: thử gọi với timeout ngắn (ví dụ 800 ms), lỗi thì lưu `UNVERIFIED` và cho đi tiếp. Người dùng không bị chặn; đổi lại phải có job xác minh lại và quy tắc nghiệp vụ cho địa chỉ chưa xác minh (ví dụ chưa cho mở thẻ).
- **Bất đồng bộ**: lưu `UNVERIFIED`, xác minh bằng worker và phát event `AddressVerified`. Nhanh và cô lập lỗi tốt nhất, nhưng UI phải xử lý trạng thái "đang xác minh" và người dùng có thể phải quay lại sửa.
Đây là quyết định nghiệp vụ nhiều hơn kỹ thuật: hỏi product rủi ro của một địa chỉ sai là gì, rồi ghi lựa chọn vào một ADR.
:::

API và event contract ngắn gọn: `POST /address-service/v1/addresses` (header `Idempotency-Key` hoặc `request_id` trong body) trả địa chỉ cùng `verify_status`; `GET /address-service/v1/addresses?owner_type=&owner_id=`; event `AddressVerified` / `AddressVerificationFailed` trên Kafka với key = `owner_id` để giữ thứ tự theo chủ sở hữu, payload chứa `address_id`, `version` để consumer bỏ qua event cũ.
## Bài tập

### Bài 1: Viết ADR cho một quyết định trong pet project

Đề (diễn giải): chọn một quyết định đã làm trong project của bạn (ví dụ dùng UUID hay bigint làm khoá chính) và viết ADR đủ Context, Decision, Alternatives, Consequences.

Lời giải mẫu (rút gọn):

```markdown
# ADR-002: Khoá chính bigint identity nội bộ, UUIDv7 làm id công khai
Status: Accepted
## Context
Id lộ ra URL; id tăng dần cho phép đoán số lượng đơn và dò id của người khác.
UUIDv4 làm khoá chính gây ghi ngẫu nhiên vào B-tree, index phình.
## Decision
id bigint identity cho khoá chính và foreign key; cột public_id uuid (v7, sinh ở app) UNIQUE
dùng trong API.
## Alternatives
- Chỉ bigint: đơn giản nhất, nhưng lộ thông tin qua URL.
- Chỉ UUIDv4: không lộ, nhưng index lớn và insert phân mảnh.
- Chỉ UUIDv7: gần tuần tự nên insert tốt; vẫn 16 byte ở mọi foreign key.
## Consequences
+ API không lộ số lượng; join nội bộ trên khoá 8 byte.
- Hai định danh cho một bản ghi; mọi API phải tra theo public_id.
```
### Bài 2: Biến yêu cầu mơ hồ thành quality scenario

Đề: product nói "trang tìm homestay phải nhanh và chịu được lượng truy cập dịp Tết". Viết lại thành quality requirement đo được.

Lời giải: "Với 2.000 request tìm kiếm mỗi giây duy trì 30 phút (gấp 4 lần đỉnh năm ngoái), dữ liệu 200.000 homestay và 50 triệu dòng lịch trống, API `GET /homestays` có p95 ≤ 400 ms, p99 ≤ 800 ms, tỉ lệ 5xx ≤ 0,1%, đo bằng load test trên staging cấu hình như prod; khi DB đọc chậm, hệ thống trả kết quả cache không cũ quá 5 phút thay vì lỗi." Rồi hỏi lại product để chốt từng con số.
## Câu hỏi phỏng vấn

### Junior

:::interview[ADR là gì và gồm những phần nào?]{level=junior}
Architecture Decision Record là ghi chép ngắn cho một quyết định kiến trúc: tiêu đề, trạng thái, bối cảnh (vấn đề và ràng buộc), quyết định, các phương án đã cân nhắc, và hệ quả tích cực lẫn tiêu cực. Mục đích là giữ lại lý do để người sau hiểu vì sao hệ thống như vậy.
:::

:::interview[Sổ rủi ro và nợ kỹ thuật dùng để làm gì?]{level=junior}
Ghi lại những gì team biết là chưa ổn: rủi ro (chưa diễn tập failover, latency vượt mục tiêu) và nợ kỹ thuật (đường tắt đã đi), kèm mức ưu tiên, ai bị ảnh hưởng, cách xử lý, trạng thái, người chịu trách nhiệm và ngày xem lại. Nó biến "ai cũng biết nhưng không ai làm" thành việc có chủ, và "chấp nhận rủi ro" thành quyết định có người ký.
:::

### Mid

:::interview[Vì sao "hệ thống phải chịu 1.500 TPS" chưa phải yêu cầu tốt?]{level=mid}
Thiếu điều kiện: loại request, payload, thời gian duy trì, ngưỡng latency theo percentile, tỉ lệ lỗi, kích thước dữ liệu, môi trường đo. Không có chúng thì không kiểm tra được, và một hệ thống đạt 1.500 TPS trong 10 giây với p99 vài giây vẫn "đạt". Viết thành quality scenario có response measure cụ thể.
:::

:::interview[Đổi ý về một quyết định đã có ADR thì làm gì?]{level=mid}
Viết ADR mới ghi Supersedes ADR cũ, đổi trạng thái ADR cũ thành Superseded, không sửa nội dung ADR cũ. Như vậy lịch sử lập luận được giữ: ai đọc cũng biết hồi đó quyết định gì, vì sao, và vì sao sau đó đổi.
:::

### Senior

:::interview[Bạn trình bày một solution design cho reviewer theo thứ tự nào?]{level=senior}
Bắt đầu từ vấn đề, mục tiêu, scope và ngoài scope, ràng buộc; rồi quality requirement đo được, vì chúng quyết định kiến trúc. Sau đó context, container, các runtime view cho use case chính kèm nhánh lỗi, deployment; rồi các ADR với phương án bị loại và trade-off; cuối cùng rủi ro, nợ kỹ thuật và những câu hỏi còn mở mà mình cần reviewer quyết định. Reviewer nên dành thời gian cho yêu cầu và quyết định, không phải cho tên class.
:::

:::interview[Cho ví dụ một quality requirement làm thay đổi kiến trúc.]{level=senior}
"p99 tạo thanh toán ≤ 300 ms ở 1.500 TPS" trong khi lời gọi fraud check đồng bộ đã mất 200 ms ở p99: yêu cầu đó buộc chuyển fraud check sang bất đồng bộ (cho qua, kiểm tra sau, đảo giao dịch nếu cần) hoặc đặt ngân sách latency cho từng chặng. Tương tự, "RPO = 0" buộc dùng replica đồng bộ, đổi lại latency ghi tăng. Quality requirement là thứ chọn giữa các phương án, nên phải chốt trước khi thiết kế.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| architecture decision record | /ˈɑːr.kɪ.tek.tʃər dɪˈsɪʒ.ən ˈrek.ərd/ | bản ghi quyết định kiến trúc | "Every hard-to-reverse choice gets an architecture decision record." |
| supersede | /ˌsuː.pərˈsiːd/ | thay thế (bản cũ) | "ADR-011 supersedes ADR-004, which we keep for history." |
| quality scenario | /ˈkwɑː.lə.ti səˈner.i.oʊ/ | kịch bản chất lượng | "We wrote the requirement as a quality scenario with a measurable response." |
| response measure | /rɪˈspɑːns ˈmeʒ.ər/ | thước đo phản hồi | "The response measure is p99 under 300 milliseconds at 1,500 TPS." |
| technical debt | /ˈtek.nɪ.kəl det/ | nợ kỹ thuật | "We log technical debt with an owner and a review date." |
| YAGNI | /ˈjæɡ.ni/ | chưa cần thì chưa làm | "We dropped the fourth admin level on YAGNI grounds and recorded why." |
| constraint | /kənˈstreɪnt/ | ràng buộc | "Running on the existing PostgreSQL cluster was a hard constraint." |
| stakeholder | /ˈsteɪk.hoʊl.dər/ | bên liên quan | "We listed the stakeholders and what each of them needs from the document." |
| percentile | /pərˈsen.taɪl/ | phân vị | "We state latency as a percentile, because averages hide the slow tail." |
| optimistic locking | /ˌɑːp.təˈmɪs.tɪk ˈlɑː.kɪŋ/ | khoá lạc quan bằng version | "The version column gives us optimistic locking when the user and the verifier edit the same address." |

---

Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
