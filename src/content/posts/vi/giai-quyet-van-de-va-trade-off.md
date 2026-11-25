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

Junior nhận ticket và làm nó chạy; senior nhận một *tình huống* ("khách than hệ thống chậm", "chi phí cloud tăng gấp đôi") và tự tìm vấn đề thật là gì, của ai. Phỏng vấn system design chấm điều này đầu tiên; cách chọn giữa các giải pháp ở [Phân tích trade-off như senior](/posts/phan-tich-trade-off-nhu-senior).

:::summary
- Vấn đề = khoảng cách giữa thực tế **một stakeholder cảm nhận** và thực tế họ **kỳ vọng**.
- Ba cách đóng: đổi thực tế (thường đắt nhất), đổi cảm nhận, điều chỉnh kỳ vọng.
- Giải pháp rẻ nhất thường là san demand hoặc đổi perception, không phải thêm capacity.
- Problem statement: một câu có stakeholder và con số, không mở đầu bằng tên công nghệ.
- 5 Whys dừng ở thứ sửa được ở mức hệ thống, không dừng ở "lỗi do người".
- Review hệ phân tán: order, duplication, relationship, direction, consistency.

**Hình dung:** như bác sĩ: hỏi bệnh và chẩn đoán trước, kê thuốc sau; kê thuốc theo triệu chứng thì bệnh vẫn còn.
:::

::::sheet
### Vấn đề là gì
Vấn đề là **khoảng cách** giữa thực tế một **stakeholder** (người liên quan) cảm nhận và thực tế họ kỳ vọng. Nên có ba cách đóng khoảng cách, không phải một.

```mermaid
flowchart TD
  G["Khoảng cách: cảm nhận vs kỳ vọng"] --> A["Đổi thực tế (thường đắt nhất)"]
  G --> B["Đổi cảm nhận"]
  G --> C["Điều chỉnh kỳ vọng"]
```

### Case thang máy giờ cao điểm
Hai thang quá tải mỗi sáng. Phân rã bằng **causal diagram** (sơ đồ nhân quả) rồi so chi phí từng lá: san **demand** rẻ hơn hẳn tăng **capacity**.

| Hướng | Chi phí | Thời gian |
| --- | --- | --- |
| Lắp thêm thang (capacity) | Rất cao | Tháng đến năm |
| Giãn giờ chấm công (demand) | Gần như 0 | Một tuần |
| Gương, TV ở sảnh (perception) | Thấp | Một ngày |

### Bảy bước giải quyết
Bắt đầu bằng **problem statement**: một câu, có stakeholder, có con số, như "p99 4 s lúc 9–10 giờ, mục tiêu < 800 ms". Kết thúc bằng kiểm chứng bằng dữ liệu.

- Định nghĩa → phân rã (MECE) → bỏ nhánh phụ (80/20)
- Phân tích, kế hoạch → thực hiện, đo, làm PoC
- Kiểm chứng số trước/sau; giả thuyết sai thì phân rã lại
- Trình bày top-down: ADR, postmortem

### 5 Whys đến gốc sửa được
Hỏi "vì sao" lặp lại tới thứ **sửa được ở mức hệ thống**. Ví dụ khách bị trừ tiền hai lần:

```mermaid
flowchart TD
  A["Hai bản ghi payment"] --> B["Client retry sau timeout 10 s"]
  B --> C["Cổng thanh toán mất 12 s"]
  C --> D["Không idempotency key, không unique"]
  D --> E["Gốc: giả định client không retry"]
```

### Checklist review hệ phân tán
Review thiết kế dùng queue hay nhiều service bằng năm câu hỏi:

- **Order**: thứ tự có được đảm bảo?
- **Duplication**: chạy hai lần thì sao?
- **Relationship, direction**: ai sở hữu dữ liệu, ai gọi ai?
- **Consistency**: sync hay async, chấp nhận lệch bao lâu?

### Ghi nhớ
- Ba cách: đổi thực tế, đổi cảm nhận, điều chỉnh kỳ vọng.
- Problem statement luôn có stakeholder và con số.
- Đo từ góc người dùng trước khi tối ưu.
- Sự cố: giảm thiệt hại ngay, sửa tận gốc sau.
### Điểm phỏng vấn
- Hệ thống quá tải lúc 9 giờ? → Đo trước, thử san demand trước tăng capacity.
- Sếp bảo "thêm Redis"? → Coi là phương án; hỏi mục tiêu, đo nút thắt.
- Causal diagram thêm gì cho 5 Whys? → Thấy mọi nhánh khi nhiều nguyên nhân.
### Lỗi thường gặp
- Câu đầu tiên cuộc họp là tên công nghệ, không phải vấn đề.
- 5 Whys dừng ở "lỗi do người" thay vì lỗ hổng hệ thống.
- Tối ưu query backend khi thời gian thật nằm ở frontend.
::::

## 1. Vấn đề là gì

**Ý chính:** vấn đề là khoảng cách giữa cảm nhận và kỳ vọng của một người cụ thể, nên có ba cách đóng chứ không phải một.

Vấn đề luôn là *của ai đó*, và cảm nhận không phải thực tế khách quan: spinner trống quay 3 giây bị chê "chậm" dù API chỉ mất 800 ms.

| Cách đóng khoảng cách | Ví dụ |
| --- | --- |
| 1. Đưa thực tế lại gần kỳ vọng (thường đắt nhất) | Nhanh hơn, rẻ hơn, ổn định hơn |
| 2. Thay đổi cảm nhận | Progress bar, kết quả từng phần, cache có nhãn "cập nhật 2 phút trước" |
| 3. Điều chỉnh kỳ vọng | Thương lượng SLA, export 2 triệu dòng chạy nền |

```mermaid
flowchart LR
  P[Thực tế cảm nhận] -- khoảng cách = vấn đề --> E[Thực tế kỳ vọng]
  S1[1 · Thay đổi thực tế] -.-> P
  S2[2 · Thay đổi cảm nhận] -.-> P
  S3[3 · Điều chỉnh kỳ vọng] -.-> E
```

Cách 2 và 3 không phải "lừa" người dùng: nhiều khoảng cách nằm ở thông tin, không ở hiệu năng.

::::deep[Ba chữ trong định nghĩa và thêm ví dụ]
| Chữ quan trọng | Nghĩa | Ví dụ |
| --- | --- | --- |
| **Stakeholder** | Vấn đề luôn là *của ai đó* | Vận hành thấy "alert kêu suốt đêm", CFO thấy "hoá đơn AWS" |
| **Cảm nhận** | Không phải thực tế khách quan | Spinner trống quay 3 giây dù API chỉ mất 800 ms |
| **Kỳ vọng** | Có thể hợp lý hoặc không | "Realtime" đôi khi là "trước 9 giờ sáng" |

- Đổi cảm nhận: gửi email "đang xử lý".
- Điều chỉnh kỳ vọng: làm rõ "realtime" là mấy giây, giải thích vì sao export phải chạy nền.
- "Báo cáo phải realtime" đôi khi nghĩa là "trước 9 giờ sáng mỗi ngày"; CFO ở đây là giám đốc tài chính.
::::

## 2. Case study: thang máy giờ cao điểm

**Ý chính:** toà nhà hai thang, sáng nào cũng quá tải, nhiều người chấm công muộn; cách rẻ nhất không phải lắp thêm thang.

### 2.1 Vấn đề này của ai

Stakeholder: nhân viên (đi thang), ban quản lý (nhận phàn nàn), chủ toà nhà (trả tiền lắp thang), công ty thuê (đặt giờ chấm công).

:::pitfall[Người trả tiền và người dùng có kỳ vọng khác nhau]{level=mid}
B2B: client (giám đốc, phòng mua sắm) cần báo cáo; user cần thao tác nhanh. Hỏi: của ai, ai đo thành công, ai trả tiền, ai chịu hậu quả.
:::

::::deep[Người mua khác người dùng]
- Bức tranh vui: bố mẹ (người mua) nhìn ngang thấy đồ chơi treo nôi rất đẹp, em bé (người dùng) nằm dưới chỉ thấy... đáy của chúng.
- Bắt user nhập thêm 5 trường cho báo cáo đẹp có thể làm họ ghét sản phẩm.
- Không trả lời được bốn câu hỏi trên thì vấn đề chưa được định nghĩa.
::::

### 2.2 Causal diagram

**Causal diagram** (sơ đồ nhân quả) phân rã triệu chứng thành nguyên nhân nối bằng VÀ/HOẶC; các lá là giải pháp để so chi phí.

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

| Hướng | Tác động | Chi phí, thời gian | Trong phần mềm |
| --- | --- | --- | --- |
| Nâng cấp, lắp thêm thang | Capacity | Rất cao, tháng đến năm | Scale out, máy to hơn |
| Giãn giờ chấm công (8:00–9:30) | Demand | Gần như 0, một tuần | Rate limit, queue san tải, batch lệch giờ, TTL jitter |
| Gương, TV ở sảnh | Perception | Thấp, một ngày | Skeleton UI, `202 Accepted` kèm trạng thái job, optimistic UI |

Thứ tự hay dùng: san demand trước, đổi perception phần còn lại, tăng capacity khi đã đo và hai cách kia không đủ.

::::deep[Đọc sơ đồ và chọn hướng cho tải cao]
Đọc: "bực bội" = *chờ lâu* **VÀ** *không có gì làm*; "chờ lâu" = *phục vụ chậm* **VÀ** *quá đông*; "phục vụ chậm" = *chạy chậm* **HOẶC** *quá ít thang*.

:::tradeoff[Tăng capacity, giảm demand hay đổi perception]{level=senior}
| Hướng | Được | Mất |
| --- | --- | --- |
| **Tăng capacity** | Hiệu quả ngay | Tốn tiền liên tục, chỉ dời giới hạn |
| **San demand** | Rẻ, rất hợp tải gai nhọn | Độ trễ cao hơn, một số request bị giới hạn |
| **Đổi perception** | Gần như miễn phí | Vô dụng nếu người dùng cần kết quả ngay |

:::

- Lắp thêm thang có khi không làm được; nâng cấp thang mất vài tháng.
- Load levelling: dùng queue để san tải. Perception còn có progress indicator.
- TTL jitter: thêm thời gian ngẫu nhiên để các key không hết hạn cùng lúc.
- Capacity là pod, replica, máy to. Demand gồm rate limit, queue, batch lệch giờ, cache, TTL jitter. Perception gồm progress, `202 Accepted` + polling, dữ liệu cũ có nhãn thời gian.
- Câu cần hỏi: tải cao liên tục hay vài phút mỗi ngày? Người dùng cần kết quả ngay hay chỉ cần biết đang xử lý?
::::

## 3. Quy trình giải quyết vấn đề

**Ý chính:** bảy bước, từ định nghĩa có con số đến kiểm chứng bằng dữ liệu và trình bày.

| # | Bước | Làm gì |
| --- | --- | --- |
| 1 | Định nghĩa | "p99 của API tìm kiếm là 4 s vào 9–10 giờ sáng, mục tiêu dưới 800 ms", không phải "tìm kiếm chậm" |
| 2 | Phân rã | Cây như causal diagram, nhánh MECE |
| 3 | Loại issue phụ | 80/20 |
| 4 | Phân tích, kế hoạch | Giả thuyết, dữ liệu cần, ai làm, bao lâu |
| 5 | Thực hiện | Đo, thử, làm PoC |
| 6 | Kiểm chứng | Số trước/sau, không phải "cảm giác" |
| 7 | Trình bày | ADR, postmortem, top-down |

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

Trong phỏng vấn system design, bước 1 chính là làm rõ yêu cầu ([quy trình và yêu cầu](/posts/phong-van-system-design-quy-trinh-va-yeu-cau)).

::::deep[Nguồn quy trình và bước 1 khi phỏng vấn]
- Đây là quy trình năm bước kiểu McKinsey cộng hai bước cuối kỹ sư hay quên (kiểm chứng, trình bày).
- MECE: không chồng lấn, không bỏ sót.
- Khi phỏng vấn: chọn tối đa ba functional requirement và biến tính từ thành con số.
::::

### 3.1 Checklist tư duy phản biện cho bước 1

Trả lời được: mục tiêu, phạm vi, ràng buộc, giả định, stakeholder, timeline, nỗ lực trước đây, và **câu hỏi thật**: người đòi "thêm Redis" thường muốn "trang chủ load dưới 1 giây".

Bug "không tái hiện được" hay nằm ở **input ẩn** (config, giờ hệ thống, timezone của JVM, cache); sự cố lan rộng hay nằm ở **output ẩn** (log, event, email, side effect).

::::deep[Chi tiết từng mục checklist]
- **Mục tiêu**: thành công trông thế nào, đo bằng gì.
- **Phạm vi**: cái gì trong, cái gì ngoài.
- **Ràng buộc**: ngân sách, deadline, công nghệ bắt buộc, quy định.
- **Giả định**: những gì đang coi là đúng mà chưa kiểm tra.
- **Stakeholder** và **timeline**.
- **Nỗ lực trước đây**: ai đã thử gì, vì sao không thành.
- **Lăng kính mới**: nhìn từ phía người dùng, vận hành, chi phí.
- **Nguyên nhân gốc**: triệu chứng hay nguyên nhân?
- Output ẩn gồm cả side effect lên hệ thống khác.
- Vẽ input ẩn và output ẩn thành mũi tên nét đứt quanh Input → Processor → Output.
::::

### 3.2 Ba cái bẫy thường gặp

| Bẫy | Dấu hiệu | Cách tránh |
| --- | --- | --- |
| **Nhảy vào giải pháp sớm** | Câu đầu cuộc họp là tên công nghệ ("dùng Kafka", "tách microservice") | Viết problem statement trước |
| **Giải sai vấn đề** | Tối ưu query p99 từ 400 ms xuống 120 ms, người dùng vẫn than vì 6 MB JavaScript | Đo từ góc người dùng trước |
| **Không mở rộng vấn đề** | Team chỉ biết Java: mọi thứ thành "thêm một service Java" | Xét một index, cấu hình CDN, đổi quy trình, hoặc không làm gì |

::::deep[Boxing, cờ vua, bóng đá và các ví dụ tối ưu sai chỗ]
Theo Kahneman, não có System 1 (nhanh, phản xạ) và System 2 (chậm, có chủ đích). Sự cố lúc 2 giờ sáng cần phản xạ (rollback trước, hỏi sau); thiết kế lại hệ thống cần chậm. Ví dụ "giải sai vấn đề" ở trên mất hai tuần tối ưu; dấu hiệu nhảy sớm còn có "thêm Redis".

Có thể ví hai chế độ suy nghĩ như boxing và cờ vua, hay bóng đá: thoát pressing phải nhanh theo phản xạ, có khoảng trống rồi thì bình tĩnh chọn đường chuyền quyết định.

Nhảy vào giải pháp sớm dẫn tới: tối ưu thứ không phải nút thắt, thêm một hệ thống phải vận hành, vấn đề thật vẫn còn. Với sự cố, tách "giảm thiệt hại ngay" (phản xạ, như rollback) khỏi "sửa tận gốc" (chậm, có dữ liệu).

:::pitfall[Tối ưu đúng kỹ thuật cho sai vấn đề]{level=mid}
Giải pháp xuất sắc về kỹ thuật vẫn có thể không đóng khoảng cách nào cho stakeholder:

- tối ưu query backend khi phần lớn thời gian chờ ở frontend;
- cache endpoint ít người gọi;
- scale DB khi thủ phạm là batch chạy lúc 9 giờ.

Cách tránh: đo từ góc nhìn người dùng trước, bằng RUM (đo trên trình duyệt người dùng thật) và trace end-to-end. Xác định phần nào chiếm thời gian, rồi ghi con số "xong" vào problem statement.
:::
::::

## 4. Bộ công cụ

**Ý chính:** 5 Whys tìm gốc, Cartesian doubt và Socratic questions thử giả định, 80/20 bỏ nhánh phụ, Seven-So-What lường hệ quả.

| Công cụ | Câu hỏi mẫu |
| --- | --- |
| 5 Whys | "Vì sao?" lặp lại đến thứ sửa được ở mức hệ thống |
| Cartesian doubt | "Chắc chắn đúng không? Bằng chứng đâu?" |
| Socratic questions | "Nếu đúng thì điều gì khác cũng phải đúng?" |
| 80/20 (Pareto) | "20% nguyên nhân nào gây 80% thời gian chờ?" |
| Seven-So-What | "Làm vậy thì sao? Rồi sao nữa?" |

::::deep[Mỗi công cụ dùng để làm gì]
| Công cụ | Dùng để |
| --- | --- |
| 5 Whys | Tìm nguyên nhân gốc hoặc mục tiêu thật |
| Cartesian doubt | Nghi ngờ giả định |
| Socratic questions | Mở rộng hiểu biết, sửa giả định |
| 80/20 (Pareto) | Bỏ các issue không quan trọng |
| Seven-So-What | Đánh giá hệ quả của giải pháp, hỏi lặp vài lần |
::::

### 4.1 Ví dụ 5 Whys: khách bị trừ tiền hai lần

| Vì sao | Trả lời |
| --- | --- |
| 1 | Hai bản ghi payment cho một đơn |
| 2 | Client gửi lại sau timeout 10 giây |
| 3 | Cổng thanh toán mất 12 giây lúc chậm |
| 4 | Không idempotency key, không unique constraint theo order |
| 5 | Thiết kế giả định "client không bao giờ retry" |

Sửa: Idempotency-Key + unique constraint ([Idempotency trong hệ thống phân tán](/posts/idempotency-trong-he-thong-phan-tan)); thêm "retry thì sao?" vào checklist mọi API ghi.

::::deep[Gốc tốt và postmortem]
:::pitfall[5 Whys dừng lại ở "lỗi do người"]{level=senior}
"Vì dev A quên kiểm tra" chưa phải gốc. Hỏi tiếp: vì sao hệ thống cho phép quên (thiếu test, constraint DB, checklist review, alert)?
:::

- Gốc của ví dụ là giả định sai lúc thiết kế, không phải cổng thanh toán chậm.
- Sự cố thường nhiều nhánh nguyên nhân, nên kết hợp 5 Whys với causal diagram.
- Gốc tốt sửa được ở mức hệ thống hoặc quy trình, để người sau không thể mắc lại.
- Đặt 5 Whys vào một postmortem blameless đầy đủ (dòng thời gian, ảnh hưởng, action item có owner và hạn) có ở [bài xử lý sự cố và postmortem](/posts/xu-ly-su-co-va-postmortem).
::::

### 4.2 Seven-So-What trên một giải pháp

Hỏi "rồi sao?" lặp lại để lộ hệ quả xấu trước khi làm. "Thêm Redis cho API chi tiết sản phẩm" lộ ra: dữ liệu cũ, phải invalidate, thêm hệ thống vận hành, tải đổ về DB khi Redis chết. Chúng vào cột "harmful effects" của công thức ideality ([phần 2](/posts/phan-tich-trade-off-nhu-senior)).

::::deep[Chuỗi Seven-So-What đầy đủ cho đề xuất thêm Redis]
- So what? Đọc nhanh hơn, DB nhẹ hơn.
- So what? Dữ liệu có thể cũ đến hết TTL. Giá sai vài phút có chấp nhận được không?
- So what? Nếu không, phải invalidate khi cập nhật và xử lý race giữa đọc và ghi (xem [Cache-aside và invalidation](/posts/cache-aside-va-invalidation)).
- So what? Thêm một hệ thống cần vận hành, monitoring, và kịch bản khi Redis chết (xem [Các sự cố cache](/posts/su-co-cache-avalanche-breakdown-penetration)).
- So what? Redis chết thì toàn bộ tải đổ về DB đúng lúc cao điểm...
::::

### 4.3 Các framework khác và vài thói quen

::::deep[Systems engineering, PDSA, TRIZ, pyramid principle, first principles và câu "của Einstein"]
Framework chỉ là khung; thói quen đáng giữ là nói top-down (kết luận trước) và lập luận từ first principles.

- **Systems engineering**, **PDSA** (Plan–Do–Study–Act, vòng lặp cải tiến liên tục), **TRIZ** (lý thuyết giải quyết vấn đề sáng tạo, [phần 2](/posts/phan-tich-trade-off-nhu-senior) dùng một số ý của nó). Không framework nào thay được luyện tập.
- **Giao tiếp top-down** (pyramid principle): kết luận trước, lý do và dữ liệu sau. Người nghe nắm ý ngay; người nói buộc phải hiểu chính xác vấn đề và cắt phần thừa.
- **First-principles thinking**: lập luận từ sự thật cơ bản (một ổ SSD làm được bao nhiêu IOPS, một round-trip mạng mất bao lâu) thay vì bắt chước "công ty X làm vậy".
- Giữ tò mò và quan sát: nhiều giải pháp hay đến từ cách hệ thống khác (kể cả thang máy) giải cùng một dạng vấn đề.

:::til[Hai câu "của Einstein" hay được trích dẫn gần như chắc chắn không phải của Einstein]
Hai câu sau thường được gán cho Einstein:

- "Nếu có một giờ để giải một vấn đề, tôi dành 55 phút suy nghĩ về vấn đề và 5 phút về giải pháp."
- "Điên rồ là làm một việc lặp đi lặp lại mà mong kết quả khác đi."

Nhưng không có nguồn đáng tin nào trong bài viết hay thư từ của ông. Ý vẫn đúng. Bài học phụ: kiểm tra nguồn trước khi trích dẫn, kể cả khi nói về tư duy phản biện.
:::
::::

## 5. Checklist cho kỹ sư backend

**Ý chính:** review thiết kế phân tán bằng năm câu hỏi, rồi soát ba thứ trong đầu: misconception, assumption, expectation.

| Mục | Câu hỏi | Ví dụ lỗi |
| --- | --- | --- |
| **Order** | Thứ tự có được đảm bảo, trong phạm vi nào? | `OrderCancelled` đến trước `OrderCreated` vì khác partition |
| **Duplication** | Chạy hai lần thì sao? | Retry tạo hai payment; Kafka at-least-once xử lý trùng |
| **Relationship** | Ai sở hữu dữ liệu, xoá một bên thì sao? | Xoá user còn booking trỏ tới; hai service cùng ghi một bảng |
| **Direction** | Ai gọi ai, có vòng không? | A gọi B, B gọi lại A, tạo vòng timeout |
| **Consistency** | Sync hay async, lệch bao lâu? | Đọc replica ngay sau ghi primary, không thấy thay đổi của mình |

Soát thêm **misconception** (nghĩ `@Transactional` bao luôn việc gửi Kafka), **assumption** ("client không retry") và **expectation** không nói ra ("realtime"). Dán năm câu vào template design doc hoặc PR description.

::::deep[Ba thứ cần soát và CAP, PACELC]
- **Misconception**: hiểu sai khái niệm. **Assumption**: giả định không ai kiểm ("giờ server là giờ Việt Nam"). **Expectation**: kỳ vọng không nói ra ("không mất dữ liệu").
- Dán checklist vào design doc để bắt lỗi ở giai đoạn rẻ nhất. Order còn hỏi: cần thứ tự trong phạm vi nào? Relationship: dữ liệu liên quan thế nào?

Câu Consistency dẫn thẳng tới CAP và PACELC (khi partition chọn C hay A, lúc bình thường chọn latency hay consistency), giải thích ở [Nguyên tắc thiết kế: CAP, scalability, performance, availability](/posts/nguyen-tac-scalability-performance-availability).
::::

## Bài tập

### Bài 1: Causal diagram cho "API chậm lúc 9 giờ sáng"

*Đề:* Đội hỗ trợ báo người dùng than "app chậm" khoảng 8:45–9:30 mỗi sáng. Vẽ causal diagram như case thang máy và đề xuất ít nhất một giải pháp cho mỗi nhóm capacity, demand, perception.

::::deep[Lời giải Bài 1: sơ đồ và giải pháp theo ba nhóm]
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
::::

### Bài 2: Viết problem statement

*Đề:* Sếp nói "báo cáo doanh thu chậm quá, em xem dùng Elasticsearch được không". Viết problem statement theo checklist ở mục 3.1 trước khi bàn công nghệ.

::::deep[Lời giải Bài 2: problem statement cho báo cáo doanh thu]
- Stakeholder: kế toán (user, xem hằng ngày), giám đốc tài chính (client, xem cuối tháng).
- Thực tế và kỳ vọng: báo cáo tháng mất 45 giây; mục tiêu dưới 5 giây vào 3 ngày cuối tháng; số liệu chậm tối đa 1 giờ là chấp nhận được (cần xác nhận).
- Phạm vi: chỉ báo cáo doanh thu. Ràng buộc: không thêm hệ thống mới trong quý này, dữ liệu trên PostgreSQL 16.
- Giả định cần kiểm tra: chậm do query (chưa đo), không phải do bước xuất Excel.
- Câu hỏi thật: "dùng Elasticsearch" là phương án; mục tiêu là "báo cáo tháng dưới 5 giây". Hướng rẻ trước: bảng tổng hợp theo ngày (materialized view hoặc bảng summary cập nhật mỗi giờ), vì kỳ vọng "chậm tối đa 1 giờ" cho phép điều đó.
::::

### Bài 3: 5 Whys cho một sự cố

*Đề:* Một job gửi email nhắc lịch gửi trùng cho khách ba lần trong một đêm. Thực hiện 5 Whys, đến nguyên nhân gốc sửa được ở mức hệ thống.

::::deep[Lời giải Bài 3: job chạy trên ba pod]
- Vì sao gửi ba lần? Ba pod đều chạy job.
- Vì sao? `@Scheduled` chạy trên mọi instance, và tuần trước HPA scale từ 1 lên 3 pod.
- Vì sao không ai phát hiện? Môi trường test chỉ có 1 pod.
- Vì sao job không chống trùng? Thiết kế giả định "chỉ có một instance".

Nguyên nhân gốc: giả định số instance không được ghi lại và không được kiểm tra. Sửa: khoá phân tán cho job (ShedLock dùng bảng DB) **và** đánh dấu đã gửi theo `(reminder_id)` với unique constraint để mọi lần chạy lặp đều vô hại. Thêm mục "chạy trên N instance thì sao?" vào checklist review (mục Duplication). Xem thêm [Cron job](/posts/cron-job).
::::

## Ghi nhớ

- [ ] Vấn đề = khoảng cách cảm nhận và kỳ vọng; ba cách đóng.
- [ ] Causal diagram: xếp lá vào capacity, demand, perception.
- [ ] Problem statement có stakeholder và con số, trước tên công nghệ.
- [ ] Đo từ góc người dùng trước khi tối ưu.
- [ ] Sự cố: giảm thiệt hại trước, sửa gốc sau; 5 Whys không dừng ở "lỗi do người".
- [ ] Review phân tán: order, duplication, relationship, direction, consistency.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| stakeholder | /ˈsteɪk.hoʊl.dər/ | bên liên quan | "Before proposing anything, I'd ask which stakeholder owns this problem." |
| problem statement | /ˈprɑː.bləm ˈsteɪt.mənt/ | phát biểu vấn đề | "Let me write a one-line problem statement with a number in it." |
| root cause | /ruːt kɔːz/ | nguyên nhân gốc | "The root cause was a wrong assumption, not the slow gateway." |
| causal diagram | /ˈkɔː.zəl ˈdaɪ.ə.ɡræm/ | sơ đồ nhân quả | "I drew a causal diagram to separate capacity from demand." |
| assumption | /əˈsʌmp.ʃən/ | giả định | "One assumption I want to validate is that clients never retry." |
| load levelling | /loʊd ˈlev.əl.ɪŋ/ | san tải | "A queue gives us load levelling during the morning peak." |
| first principles | /fɜːrst ˈprɪn.sə.pəlz/ | nguyên lý cơ bản | "From first principles, one disk can't serve that many random reads." |
| bottleneck | /ˈbɑː.t̬əl.nek/ | nút thắt cổ chai | "We measured end to end to find the real bottleneck." |
| mitigate | /ˈmɪt̬.ə.ɡeɪt/ | giảm thiểu | "First we mitigate by rolling back, then we look for the root cause." |
| blameless postmortem | /ˈbleɪm.ləs ˌpoʊstˈmɔːr.t̬əm/ | postmortem không đổ lỗi | "In a blameless postmortem, we ask why the system allowed the mistake." |
