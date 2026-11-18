---
title: "Giải quyết vấn đề như senior: định nghĩa, causal diagram, 5 Whys và checklist"
description: "Vấn đề là khoảng cách giữa thực tế cảm nhận và kỳ vọng của một stakeholder; case study thang máy với causal diagram, quy trình bảy bước, checklist tư duy phản biện, 5 Whys, Seven-So-What, 80/20 và checklist order, duplication, relationship, direction, consistency cho hệ phân tán."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [problem-solving, root-cause-analysis, critical-thinking, five-whys, causal-diagram]
---

> Cụm bài **Giải quyết vấn đề và trade-off**: **1. Giải quyết vấn đề** · [2. Phân tích trade-off](/posts/phan-tich-trade-off-nhu-senior)

Junior được giao một ticket và làm cho nó chạy. Senior được giao một *tình huống* ("khách hàng than hệ thống chậm", "chi phí cloud tăng gấp đôi", "team kia muốn tách microservice") và phải tự tìm ra vấn đề thật là gì, của ai, đáng giải đến đâu. Phỏng vấn system design cũng chấm điều này đầu tiên: bạn có làm rõ vấn đề trước khi vẽ hộp không.

Bài này là phần 1 của cụm, về giải quyết vấn đề: định nghĩa vấn đề, case study thang máy với causal diagram, quy trình bảy bước, bộ công cụ (5 Whys, Seven-So-What, 80/20...) và một checklist ngắn cho kỹ sư backend. Phần 2, [Phân tích trade-off như senior](/posts/phan-tich-trade-off-nhu-senior), tiếp tục với việc chọn giữa các giải pháp tìm được. Không cần đọc trước bài nào.

## 1. Vấn đề là gì

Định nghĩa dùng xuyên suốt bài: **một vấn đề là khoảng cách giữa thực tế mà một stakeholder cảm nhận và thực tế mà họ kỳ vọng.**

Ba chữ quan trọng trong câu đó:

- **Stakeholder**: vấn đề luôn là vấn đề *của ai đó*. Cùng một hệ thống, với team vận hành là "alert kêu suốt đêm", với giám đốc tài chính là "hoá đơn AWS".
- **Cảm nhận**: không phải thực tế khách quan. Người dùng thấy app "chậm" có thể vì spinner quay 3 giây không có chữ gì, trong khi API chỉ mất 800 ms.
- **Kỳ vọng**: có thể hợp lý, có thể không. "Báo cáo phải realtime" đôi khi nghĩa là "trước 9 giờ sáng mỗi ngày".

Từ định nghĩa suy ra có **ba cách đóng khoảng cách**, không phải một:

1. **Đưa thực tế lại gần kỳ vọng**: làm hệ thống nhanh hơn, rẻ hơn, ổn định hơn. Đây là cách kỹ sư nghĩ đến đầu tiên và thường đắt nhất.
2. **Thay đổi cảm nhận về thực tế**: progress bar, trả kết quả từng phần, gửi email "đang xử lý", hiển thị dữ liệu cache với nhãn "cập nhật 2 phút trước".
3. **Điều chỉnh kỳ vọng**: thương lượng SLA, làm rõ "realtime" nghĩa là bao nhiêu giây, giải thích vì sao export 2 triệu dòng phải chạy nền.

```mermaid
flowchart LR
  P[Thực tế cảm nhận] -- khoảng cách = vấn đề --> E[Thực tế kỳ vọng]
  S1[1 · Thay đổi thực tế] -.-> P
  S2[2 · Thay đổi cảm nhận] -.-> P
  S3[3 · Điều chỉnh kỳ vọng] -.-> E
```

Cách 2 và 3 không phải "lừa" người dùng. Chúng thường là cách rẻ nhất và đúng nhất, vì nhiều khoảng cách nằm ở chỗ thông tin, không nằm ở chỗ hiệu năng.

## 2. Case study: thang máy giờ cao điểm

Một toà nhà văn phòng có rất nhiều nhân viên nhưng chỉ có hai thang máy. Giờ cao điểm buổi sáng, thang quá tải, nhiều người chấm công muộn và phàn nàn lên ban quản lý.

### 2.1 Vấn đề của ai?

Trước khi nghĩ giải pháp, liệt kê stakeholder: nhân viên (người đi thang), ban quản lý toà nhà (người nhận phàn nàn), chủ toà nhà (người trả tiền nếu phải lắp thêm thang), có thể cả công ty thuê văn phòng (người đặt giờ chấm công).

Khoá học minh hoạ bằng một tranh vui về chiếc nôi treo đồ chơi: bố mẹ (người mua) nhìn từ bên cạnh thấy các con thú rất đẹp, còn em bé (người dùng) nằm dưới chỉ thấy... đáy của chúng. **Người trả tiền (client) và người dùng (user) thường không phải một người**, và họ có kỳ vọng khác nhau.

:::pitfall[Người trả tiền và người dùng có kỳ vọng khác nhau]{level=mid}
Trong phần mềm B2B, client là người ký hợp đồng (giám đốc, phòng mua sắm), user là nhân viên dùng hằng ngày. Client cần báo cáo và kiểm soát; user cần thao tác nhanh, ít bước. Một tính năng làm hài lòng client (bắt nhập thêm 5 trường để báo cáo đẹp) có thể làm user ghét sản phẩm. Trước khi giải, hỏi: vấn đề này là của ai, ai đo thành công, ai trả tiền, ai chịu hậu quả. Nếu không trả lời được, bạn đang giải một vấn đề chưa được định nghĩa.
:::

### 2.2 Causal diagram

Thay vì nhảy ngay vào "lắp thêm thang", phân rã triệu chứng thành nguyên nhân bằng một sơ đồ nhân quả. Đọc từ trên xuống, mỗi nút là kết quả của các nút con (VÀ hoặc HOẶC):

```mermaid
flowchart TD
  F[Nhân viên bực bội] --> W[Chờ thang quá lâu]
  F --> N[Không có gì làm khi chờ]
  W --> T[Thang phục vụ chậm]
  W --> M[Quá nhiều người cùng lúc]
  T --> T1[Thang chạy chậm]
  T --> T2[Quá ít thang]
  T1 --> S1[Nâng cấp thang]
  T2 --> S2[Lắp thêm thang]
  M --> S3[Giãn khung giờ chấm công]
  N --> S4[Gương, TV tin tức ở sảnh]
```

"Bực bội" xảy ra khi *chờ lâu* **và** *không có gì làm*. "Chờ lâu" là do *thang phục vụ chậm* **và** *quá nhiều người cùng lúc*. "Thang phục vụ chậm" là do *chạy chậm* **hoặc** *quá ít*.

Bốn lá của cây cho bốn hướng giải với chi phí rất khác nhau:

| Hướng | Tác động vào | Chi phí | Thời gian |
| --- | --- | --- | --- |
| Nâng cấp thang | Capacity | Rất cao | Tháng |
| Lắp thêm thang | Capacity | Rất cao, có khi không làm được | Tháng đến năm |
| Giãn giờ chấm công (8:00–9:30) | Demand | Gần như 0 | Một tuần |
| Gương, TV ở sảnh | Perception | Thấp | Một ngày |

Bài học: **giải pháp rẻ nhất thường đến từ việc tác động vào demand hoặc perception, không phải capacity.** Và nó ánh xạ thẳng sang phần mềm:

- *Thêm thang* = scale out, mua máy to hơn.
- *Giãn giờ chấm công* = rate limiting, queue để san tải (load levelling), batch job chạy lệch giờ, jitter cho TTL cache để không hết hạn cùng lúc.
- *Gương ở sảnh* = progress indicator, skeleton UI, trả về `202 Accepted` kèm trạng thái job, optimistic UI.

:::tradeoff[Tăng capacity, giảm demand hay đổi perception]{level=senior}
Khi một hệ thống quá tải lúc cao điểm, có ba nhóm cách:
- **Tăng capacity** (thêm pod, thêm replica, máy to hơn): dễ giải thích, hiệu quả ngay, nhưng tốn tiền liên tục và chỉ dời giới hạn đi chứ không xoá nó.
- **Giảm hoặc san demand** (rate limit, queue, batch lệch giờ, cache, TTL jitter): rẻ, thường hiệu quả hơn nhiều với tải dạng gai nhọn, nhưng đổi lại độ trễ cao hơn hoặc trải nghiệm bị giới hạn cho một số request.
- **Đổi perception** (progress, `202 Accepted` + polling, hiển thị dữ liệu cũ có nhãn thời gian): gần như miễn phí, nhưng không giúp gì nếu người dùng thực sự cần kết quả ngay.
Chọn bằng cách hỏi: tải cao là liên tục hay chỉ vài phút mỗi ngày? Người dùng cần kết quả ngay hay chỉ cần biết hệ thống đang xử lý? Thường câu trả lời là kết hợp: san demand trước, đổi perception cho phần còn lại, chỉ tăng capacity khi đã đo và hai cách kia không đủ.
:::

## 3. Quy trình giải quyết vấn đề

Khung bảy bước dưới đây dựa trên quy trình năm bước kiểu McKinsey, cộng thêm hai bước cuối mà kỹ sư hay bỏ quên:

1. **Định nghĩa vấn đề**: viết thành một câu, có stakeholder, có con số. "p99 của API tìm kiếm là 4 s vào 9–10 giờ sáng, mục tiêu dưới 800 ms" tốt hơn "tìm kiếm chậm".
2. **Phân rã thành các issue**: dùng cây như causal diagram ở trên. Các nhánh nên MECE (không chồng lấn, không bỏ sót).
3. **Loại các issue không quan trọng**: 80/20, chỉ giữ những nhánh có khả năng đóng góp phần lớn.
4. **Phân tích issue và lập kế hoạch**: với mỗi nhánh còn lại, giả thuyết là gì, cần dữ liệu gì để xác nhận hay bác bỏ, ai làm, bao lâu.
5. **Thực hiện**: đo, thử nghiệm, làm PoC.
6. **Kiểm chứng bằng dữ liệu**: số liệu trước và sau, không phải "cảm giác nhanh hơn".
7. **Trình bày và chia sẻ**: viết lại cho người khác hiểu (một ADR, một postmortem, một tin nhắn top-down).

```mermaid
flowchart LR
  A[1 · Định nghĩa] --> B[2 · Phân rã]
  B --> C[3 · Loại issue phụ]
  C --> D[4 · Phân tích, kế hoạch]
  D --> E[5 · Thực hiện]
  E --> F[6 · Kiểm chứng bằng dữ liệu]
  F --> G[7 · Trình bày]
  F -- giả thuyết sai --> B
```

### 3.1 Checklist tư duy phản biện cho bước 1

Một problem statement tốt trả lời được:

- **Mục tiêu**: thành công trông như thế nào, đo bằng gì.
- **Phạm vi**: cái gì trong, cái gì ngoài.
- **Ràng buộc**: ngân sách, deadline, công nghệ bắt buộc, quy định.
- **Giả định**: những gì đang coi là đúng mà chưa kiểm tra.
- **Stakeholder** và **timeline**.
- **Câu hỏi thật**: người yêu cầu "thêm Redis" thật ra muốn gì? Thường là "trang chủ load dưới 1 giây".
- **Những nỗ lực trước đây**: ai đã thử gì, vì sao không thành.
- **Lăng kính mới**: nhìn từ phía người dùng, phía vận hành, phía chi phí.
- **Nguyên nhân gốc**: triệu chứng hay nguyên nhân?

Khoá học dùng hình Input → Processor → Output với các mũi tên nét đứt: **input ẩn** (config, giờ hệ thống, timezone của JVM, dữ liệu trong cache) và **output ẩn** (log, event phát ra, email, side effect lên hệ thống khác). Rất nhiều bug "không tái hiện được" nằm ở input ẩn; rất nhiều sự cố lan rộng nằm ở output ẩn.

### 3.2 Ba cái bẫy thường gặp

**Nhảy vào giải pháp quá sớm.** Bộ não có hai chế độ (theo Kahneman: System 1 nhanh, phản xạ; System 2 chậm, có chủ đích). Khoá học ví như boxing và cờ vua, hay như bóng đá: thoát pressing phải nhanh và theo phản xạ, nhưng khi đã có khoảng trống thì cần bình tĩnh chọn đường chuyền quyết định. Kỹ sư cần cả hai: xử lý sự cố lúc 2 giờ sáng cần phản xạ (rollback trước, hỏi sau), còn thiết kế lại hệ thống cần chậm.

:::pitfall[Nhảy vào giải pháp trước khi hiểu vấn đề]{level=mid}
Dấu hiệu: câu đầu tiên trong cuộc họp là tên một công nghệ ("dùng Kafka", "thêm Redis", "tách microservice"). Hậu quả: tối ưu một thứ không phải nút thắt, thêm một hệ thống mới phải vận hành, và vấn đề thật vẫn còn. Cách tránh: bắt buộc viết một câu problem statement có con số và stakeholder trước khi bàn giải pháp; với sự cố, phân biệt rõ "giảm thiệt hại ngay" (phản xạ nhanh, như rollback) với "sửa tận gốc" (chậm, có dữ liệu).
:::

**Giải sai vấn đề.** Ví dụ: hai tuần tối ưu query, p99 từ 400 ms xuống 120 ms, người dùng vẫn than vì thời gian thật nằm ở 6 MB JavaScript.

:::pitfall[Tối ưu đúng kỹ thuật cho sai vấn đề]{level=mid}
Một giải pháp có thể xuất sắc về kỹ thuật mà không đóng được khoảng cách nào cho stakeholder. Ví dụ: tối ưu query backend khi phần lớn thời gian chờ nằm ở frontend; cache endpoint ít người gọi; scale DB khi thủ phạm là batch chạy lúc 9 giờ. Cách tránh: đo từ góc nhìn người dùng (RUM, trace end-to-end) trước, xác định phần nào chiếm thời gian, và định nghĩa trước con số "xong" trong problem statement.
:::

**Không chịu mở rộng vấn đề.** Ai cũng có một "chiếc hộp" những thứ mình biết. Nếu chỉ tìm giải pháp trong hộp (team chỉ biết Java nên mọi vấn đề đều giải bằng thêm một service Java), bạn bỏ qua những đáp án đơn giản hơn nằm ngoài: một index, một cấu hình CDN, một thay đổi quy trình nghiệp vụ, hoặc đơn giản là không làm.

## 4. Bộ công cụ

| Công cụ | Dùng để | Câu hỏi mẫu |
| --- | --- | --- |
| 5 Whys | Tìm nguyên nhân gốc hoặc mục tiêu thật | "Vì sao?" lặp lại đến khi chạm thứ sửa được ở mức hệ thống |
| Cartesian doubt | Nghi ngờ giả định | "Điều này chắc chắn đúng không? Bằng chứng ở đâu?" |
| Socratic questions | Mở rộng hiểu biết, sửa giả định | "Nếu điều đó đúng thì điều gì khác cũng phải đúng?" |
| 80/20 (Pareto) | Bỏ các issue không quan trọng | "20% nguyên nhân nào gây 80% thời gian chờ?" |
| Seven-So-What | Đánh giá hệ quả của giải pháp | "Làm vậy thì sao? Rồi sao nữa?" lặp vài lần |

### 4.1 Ví dụ 5 Whys trên một sự cố backend

Khách hàng bị trừ tiền hai lần.

1. Vì sao? Có hai bản ghi payment cho cùng một đơn.
2. Vì sao có hai bản ghi? Client gửi lại request sau khi timeout 10 giây.
3. Vì sao request đầu timeout? Gọi sang cổng thanh toán mất 12 giây lúc cổng chậm.
4. Vì sao request thứ hai tạo payment mới? API không có idempotency key, bảng payment không có unique constraint theo order.
5. Vì sao không có? Thiết kế ban đầu giả định "client không bao giờ retry".

Nguyên nhân gốc là **giả định sai** ở bước thiết kế, không phải "cổng thanh toán chậm". Sửa: Idempotency-Key + unique constraint (xem [Idempotency trong hệ thống phân tán](/posts/idempotency-trong-he-thong-phan-tan)), và cập nhật checklist thiết kế để mọi API ghi đều phải trả lời câu hỏi "retry thì sao?".

:::pitfall[5 Whys dừng lại ở "lỗi do người"]{level=senior}
Nếu chuỗi "vì sao" kết thúc bằng "vì dev A quên kiểm tra", bạn chưa đến gốc. Hỏi tiếp: vì sao hệ thống cho phép quên mà không ai phát hiện? Thiếu test, thiếu constraint ở DB, thiếu checklist review, thiếu alert? Nguyên nhân gốc tốt là thứ sửa được ở mức hệ thống hoặc quy trình, để lần sau người khác cũng không thể mắc lại. Ngoài ra, một sự cố thường có nhiều nhánh nguyên nhân; 5 Whys theo một đường thẳng dễ bỏ sót nhánh khác, nên kết hợp với causal diagram.
:::

### 4.2 Seven-So-What trên một giải pháp

Đề xuất: "Thêm cache Redis cho API chi tiết sản phẩm."

- So what? Đọc nhanh hơn, DB nhẹ hơn.
- So what? Dữ liệu có thể cũ đến hết TTL. Giá sai trong vài phút có chấp nhận được không?
- So what? Nếu không, phải invalidate khi cập nhật, và phải xử lý race giữa đọc và ghi (xem [Cache-aside và invalidation](/posts/cache-aside-va-invalidation)).
- So what? Thêm một hệ thống cần vận hành, monitoring, và kịch bản khi Redis chết (xem [Các sự cố cache](/posts/su-co-cache-avalanche-breakdown-penetration)).
- So what? Khi Redis chết, toàn bộ tải đổ về DB đúng lúc cao điểm...

Sau vài vòng, bạn có một danh sách hệ quả để đưa vào cột "harmful effects" khi chấm điểm phương án bằng công thức ideality (xem [phần 2](/posts/phan-tich-trade-off-nhu-senior)).

### 4.3 Các framework khác và vài thói quen

- **Systems engineering**, **PDSA** (Plan–Do–Study–Act, vòng lặp cải tiến liên tục), **TRIZ** (lý thuyết giải quyết vấn đề sáng tạo, [phần 2](/posts/phan-tich-trade-off-nhu-senior) dùng một số ý của nó). Không framework nào thay được luyện tập.
- **Giao tiếp top-down** (pyramid principle): kết luận trước, lý do và dữ liệu sau. Người nghe nắm ý ngay; người nói buộc phải hiểu chính xác vấn đề và cắt phần thừa.
- **First-principles thinking**: lập luận từ sự thật cơ bản (một ổ SSD làm được bao nhiêu IOPS, một round-trip mạng mất bao lâu) thay vì bắt chước "công ty X làm vậy".
- Giữ tò mò và quan sát: nhiều giải pháp hay đến từ cách hệ thống khác (kể cả thang máy) giải cùng một dạng vấn đề.

:::til[Hai câu "của Einstein" trong slide gần như chắc chắn không phải của Einstein]
Câu "nếu có một giờ để giải một vấn đề, tôi dành 55 phút suy nghĩ về vấn đề và 5 phút về giải pháp" và câu "điên rồ là làm một việc lặp đi lặp lại mà mong kết quả khác đi" thường được gán cho Einstein, nhưng không có nguồn gốc nào đáng tin trong các bài viết hay thư từ của ông. Ý của chúng vẫn đúng. Bài học phụ cho tư duy phản biện: kiểm tra nguồn trước khi trích dẫn, kể cả trong một slide về tư duy phản biện.
:::

## 5. Checklist cho kỹ sư backend

Khoá học tóm lại bằng một checklist ngắn để "luôn để mắt tới". Năm mục kỹ thuật đặc biệt hữu ích khi review một thiết kế phân tán:

| Mục | Câu hỏi | Ví dụ lỗi |
| --- | --- | --- |
| **Order** | Thứ tự có được đảm bảo không? Cần đảm bảo trong phạm vi nào? | Event `OrderCancelled` đến trước `OrderCreated` ở consumer vì khác partition |
| **Duplication** | Nếu một message, request, job chạy hai lần thì sao? | Retry tạo hai payment; Kafka at-least-once xử lý trùng |
| **Relationship** | Dữ liệu liên quan nhau thế nào, ai sở hữu, xoá một bên thì bên kia ra sao? | Xoá user nhưng còn booking trỏ tới; hai service cùng ghi một bảng |
| **Direction** | Ai gọi ai, phụ thuộc đi theo chiều nào? Có vòng không? | Service A gọi B, B lại gọi A để lấy dữ liệu, tạo vòng timeout |
| **Consistency** | Sync hay async? Chấp nhận dữ liệu lệch bao lâu? | Đọc từ replica ngay sau khi ghi vào primary, người dùng không thấy thay đổi của chính mình |

Ba mục về tư duy:

- **Misconception**: hiểu sai khái niệm (ví dụ nghĩ `@Transactional` bao luôn cả việc gửi message Kafka).
- **Assumption**: giả định không ai kiểm tra ("client không retry", "giờ server là giờ Việt Nam").
- **Expectation**: kỳ vọng không được nói ra ("realtime", "không mất dữ liệu").

Mẹo: dán năm câu hỏi này vào template design doc hoặc PR description để bắt lỗi thiết kế ở giai đoạn rẻ nhất.

## Bài tập

### Bài 1: Causal diagram cho "API chậm lúc 9 giờ sáng"

*Đề (diễn giải):* Đội hỗ trợ báo người dùng than "app chậm" vào khoảng 8:45–9:30 mỗi sáng. Hãy vẽ causal diagram như case thang máy và đề xuất ít nhất một giải pháp cho mỗi nhóm capacity, demand, perception.

*Lời giải gợi ý:*

```mermaid
flowchart TD
  U[Người dùng thấy app chậm] --> L[Thời gian chờ dài]
  U --> I[Không biết app đang làm gì]
  L --> C[Server xử lý chậm]
  L --> D[Nhiều request cùng lúc]
  C --> C1[Thiếu index, query nặng]
  C --> C2[Ít pod, pool kết nối nhỏ]
  D --> D1[Mọi người đăng nhập cùng giờ]
  D --> D2[Batch báo cáo chạy 9:00]
  I --> I1[Spinner trống, không có tiến độ]
```

- Capacity: thêm index sau khi xem `EXPLAIN ANALYZE`, autoscale theo lịch trước 8:45, tăng pool kết nối nếu đo thấy chờ pool.
- Demand: dời batch báo cáo sang 2 giờ sáng (thường là thủ phạm lớn nhất và rẻ nhất), cache dashboard trang chủ 60 giây, rate limit endpoint export.
- Perception: skeleton UI, tải phần trên trước, export trả `202 Accepted` + trạng thái.

Kiểm chứng: so p95/p99 theo giờ trước và sau, mỗi lần một thay đổi.

### Bài 2: Viết problem statement

*Đề (diễn giải):* Sếp nói "báo cáo doanh thu chậm quá, em xem dùng Elasticsearch được không". Viết problem statement theo checklist ở mục 3.1 trước khi bàn công nghệ.

*Lời giải gợi ý:*

- Stakeholder: kế toán (user, xem hằng ngày), giám đốc tài chính (client, xem cuối tháng).
- Thực tế và kỳ vọng: báo cáo tháng mất 45 giây; mục tiêu dưới 5 giây vào 3 ngày cuối tháng; số liệu chậm tối đa 1 giờ là chấp nhận được (cần xác nhận).
- Phạm vi: chỉ báo cáo doanh thu. Ràng buộc: không thêm hệ thống mới trong quý này, dữ liệu trên PostgreSQL 16.
- Giả định cần kiểm tra: chậm do query (chưa đo), không phải do bước xuất Excel.
- Câu hỏi thật: "dùng Elasticsearch" là phương án; mục tiêu là "báo cáo tháng dưới 5 giây". Hướng rẻ trước: bảng tổng hợp theo ngày (materialized view hoặc bảng summary cập nhật mỗi giờ), vì kỳ vọng "chậm tối đa 1 giờ" cho phép điều đó.

### Bài 3: 5 Whys cho một sự cố

*Đề (diễn giải):* Một job gửi email nhắc lịch gửi trùng cho khách ba lần trong một đêm. Thực hiện 5 Whys, đến nguyên nhân gốc sửa được ở mức hệ thống.

*Lời giải gợi ý:* Vì sao gửi ba lần? Ba pod đều chạy job. Vì sao? `@Scheduled` chạy trên mọi instance, và tuần trước HPA scale từ 1 lên 3 pod. Vì sao không ai phát hiện? Môi trường test chỉ có 1 pod. Vì sao job không chống trùng? Thiết kế giả định "chỉ có một instance". Nguyên nhân gốc: giả định số instance không được ghi lại và không được kiểm tra. Sửa: khoá phân tán cho job (ShedLock dùng bảng DB) **và** đánh dấu đã gửi theo `(reminder_id)` với unique constraint để mọi lần chạy lặp đều vô hại; thêm mục "chạy trên N instance thì sao?" vào checklist review (mục Duplication). Xem thêm [Cron job](/posts/cron-job).

## Câu hỏi phỏng vấn

### Junior

:::interview[Bạn định nghĩa một "vấn đề" thế nào trước khi giải nó?]{level=junior}
Vấn đề là khoảng cách giữa thực tế mà một stakeholder cảm nhận và thực tế họ kỳ vọng. Vì vậy trước khi giải, cần biết vấn đề của ai, thực tế hiện tại đo được là bao nhiêu, kỳ vọng là bao nhiêu. Định nghĩa này cũng cho thấy có ba cách đóng khoảng cách: thay đổi thực tế, thay đổi cảm nhận, hoặc điều chỉnh kỳ vọng.
:::

:::interview[5 Whys là gì và dùng khi nào?]{level=junior}
Là kỹ thuật hỏi "vì sao" lặp lại nhiều lần (khoảng năm, không cứng nhắc) để đi từ triệu chứng đến nguyên nhân gốc, hoặc từ yêu cầu bề mặt đến mục tiêu thật. Dùng trong postmortem, khi phân tích bug, và khi nhận yêu cầu dạng giải pháp ("thêm Redis") để tìm ra mục tiêu ("trang chủ dưới 1 giây"). Nên dừng ở nguyên nhân sửa được ở mức hệ thống, không dừng ở "lỗi do người".
:::

### Mid

:::interview[Hệ thống quá tải mỗi sáng 9 giờ. Bạn tiếp cận thế nào?]{level=mid}
Đầu tiên đo: endpoint nào, thời gian nằm ở đâu (DB, pool, CPU, dịch vụ ngoài), có job nào chạy cùng giờ không. Rồi xét ba nhóm giải pháp: giảm hoặc san demand (dời batch, cache, rate limit, queue), đổi perception (progress, `202 Accepted`), tăng capacity (index, autoscale theo lịch). Thường làm các cách rẻ trước, mỗi lần một thay đổi và so sánh số liệu trước/sau. Giống bài thang máy: giãn giờ chấm công rẻ hơn nhiều so với lắp thêm thang.
:::

:::interview[Causal diagram bổ sung gì cho 5 Whys?]{level=mid}
5 Whys đi theo một đường thẳng nên dễ bỏ sót khi một kết quả có nhiều nguyên nhân cùng lúc. Causal diagram là một cây: mỗi nút là kết quả của các nút con nối bằng VÀ hoặc HOẶC, nên thấy được mọi nhánh và chỗ nào có thể cắt. Ví dụ "người dùng bực bội" = chờ lâu VÀ không có gì làm khi chờ; cắt một trong hai nhánh là đủ giảm bực bội. Các lá của cây là danh sách giải pháp ứng viên, có thể so chi phí với nhau.
:::

:::interview[Sếp yêu cầu "thêm Redis cho hệ thống". Bạn phản hồi thế nào?]{level=mid}
Coi đó là một phương án, không phải vấn đề. Hỏi để tìm mục tiêu thật: chậm ở đâu, đo bằng gì, mục tiêu là bao nhiêu, chấp nhận dữ liệu cũ đến mức nào. Sau đó đo để biết nút thắt (thiếu index? N+1? dịch vụ ngoài?). Nếu cache đúng là phương án tốt, vẫn liệt kê hệ quả (invalidation, vận hành Redis, kịch bản Redis chết). Trả lời theo kiểu top-down: "Em đề xuất X để đạt mục tiêu Y, Redis là một lựa chọn nhưng trước tiên cần đo Z."
:::

:::interview[Khi review một thiết kế dùng message queue, bạn kiểm tra những gì?]{level=mid}
Dùng checklist order, duplication, relationship, direction, consistency. Thứ tự: có cần thứ tự không, trong phạm vi nào (theo key/partition). Trùng lặp: at-least-once nên consumer phải idempotent. Quan hệ: ai sở hữu dữ liệu, event mang đủ thông tin chưa. Hướng: ai phụ thuộc ai, có vòng không. Consistency: phần nào async, chấp nhận lệch bao lâu, publish có nằm trong transaction không (outbox). Thêm: retry, dead-letter queue, monitoring lag.
:::

### Senior

:::interview[Bạn trình bày một đề xuất kỹ thuật cho người không chuyên thế nào?]{level=senior}
Top-down theo pyramid principle: câu đầu là kết luận hoặc đề xuất, rồi hai ba lý do chính kèm số liệu, cuối cùng là chi phí và rủi ro. Ví dụ: "Đề xuất dời batch báo cáo sang 2 giờ sáng. Lý do: nó chiếm 60% IOPS lúc 9 giờ, đúng giờ người dùng than chậm. Chi phí: báo cáo cập nhật trễ 7 tiếng, kế toán đã đồng ý." Muốn nói được như vậy, người trình bày phải hiểu chính xác vấn đề và cắt phần thừa, nên đây cũng là bài kiểm tra cho chính mình.
:::

:::interview[Khi sự cố đang diễn ra, làm sao vừa nhanh vừa không "nhảy vào giải pháp"?]{level=senior}
Tách hai giai đoạn. Giảm thiệt hại ngay là việc của phản xạ: rollback bản deploy gần nhất, tắt feature flag, chuyển traffic, scale tạm; những hành động này rẻ và đảo ngược được. Sửa tận gốc là việc của suy nghĩ chậm, sau khi hệ thống ổn định: thu thập dữ liệu, causal diagram, 5 Whys, rồi postmortem không đổ lỗi. Cái bẫy là làm ngược lại: cố tìm nguyên nhân gốc khi người dùng vẫn đang lỗi, hoặc dừng ở bản vá tạm mà không bao giờ làm phần chậm.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| stakeholder | /ˈsteɪk.hoʊl.dər/ | bên liên quan | "Before proposing anything, I'd ask which stakeholder owns this problem." |
| problem statement | /ˈprɑː.bləm ˈsteɪt.mənt/ | phát biểu vấn đề | "Let me write a one-line problem statement with a number in it." |
| root cause | /ruːt kɔːz/ | nguyên nhân gốc | "The root cause was a wrong assumption, not the slow gateway." |
| causal diagram | /ˈkɔː.zəl ˈdaɪ.ə.ɡræm/ | sơ đồ nhân quả | "I drew a causal diagram to separate capacity from demand." |
| assumption | /əˈsʌmp.ʃən/ | giả định | "One assumption I want to validate is that clients never retry." |
| constraint | /kənˈstreɪnt/ | ràng buộc | "The hard constraint is that we can't add new infrastructure this quarter." |
| load levelling | /loʊd ˈlev.əl.ɪŋ/ | san tải | "A queue gives us load levelling during the morning peak." |
| first principles | /fɜːrst ˈprɪn.sə.pəlz/ | nguyên lý cơ bản | "From first principles, one disk can't serve that many random reads." |
| top-down communication | /tɑːp daʊn kəˌmjuː.nɪˈkeɪ.ʃən/ | giao tiếp đi từ kết luận | "In top-down communication, I state the recommendation first." |
| symptom | /ˈsɪmp.təm/ | triệu chứng | "High CPU is a symptom; the root cause is a missing index." |
| bottleneck | /ˈbɑː.t̬əl.nek/ | nút thắt cổ chai | "We measured end to end to find the real bottleneck." |
| mitigate | /ˈmɪt̬.ə.ɡeɪt/ | giảm thiểu | "First we mitigate by rolling back, then we look for the root cause." |
| blameless postmortem | /ˈbleɪm.ləs ˌpoʊstˈmɔːr.t̬əm/ | postmortem không đổ lỗi | "In a blameless postmortem, we ask why the system allowed the mistake." |

---

Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
