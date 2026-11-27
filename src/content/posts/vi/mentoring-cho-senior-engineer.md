---
title: "Mentoring cho senior engineer: dạy người mới khi AI viết code hộ họ"
description: "Mentoring ở mức senior là nhân năng lực của team, và khi junior học cùng AI thì PR gọn không còn là tín hiệu đã hiểu: onboarding, pairing, review để dạy, feedback SBI, giao việc theo mức hướng dẫn, tài liệu dạy được, xử lý bất đồng, và quy tắc 'giải thích được' cho code AI viết."
date: 2026-11-18
area: devops-tooling
level: senior
kind: practice
series: backend-advanced
tags: [mentoring, feedback, onboarding, delegation, behavioral-interview]
---

:::summary
```mermaid
flowchart LR
  N[Dev mới] --> O["PR đầu trong tuần 1"]
  O --> P["Pairing, review để dạy"]
  P --> E["Giải thích được<br/>code AI viết"]
  E --> D["Giao việc: bớt dần hướng dẫn"]
  D --> W[Tự sở hữu một mảng]
  W -->|mentor người kế tiếp| N
```

- Mentoring ở mức senior là **nhân năng lực team**: đo bằng việc người khác tự làm được gì, không phải bạn giải bao nhiêu ticket.
- Khi AI viết code hộ, PR gọn không còn chứng minh người viết đã hiểu; kiểm bằng "giải thích được" và debug được.
- Onboarding: chạy được ngày 1, **PR đầu tiên lên production trong tuần 1**, kế hoạch 30-60-90.
- Feedback **SBI**: Situation, Behavior quan sát được, Impact, rồi hỏi góc nhìn và thống nhất bước tiếp.
- Giao **vấn đề**, không giao lời giải, với mức hướng dẫn theo từng việc; bẫy số 1 là tự làm hộ vì "nhanh hơn".

**Đọc tiếp nếu:** bạn kèm junior dùng Copilot, Claude Code hay Cursor hằng ngày, hoặc team đang phụ thuộc vào một người.
:::

::::sheet
### Mentoring ở mức senior
Mentoring là **nhân năng lực team** (multiplier): đo bằng việc người khác tự làm được gì, không phải bạn giải bao nhiêu ticket. Senior chuyển qua lại giữa mentor và coach.

| Vai trò | Làm gì |
| --- | --- |
| Mentor | Chia sẻ "nếu là anh thì làm sao" |
| Coach | Hỏi để người kia tự tìm ra |
| Sponsor | Dùng ảnh hưởng mở cơ hội |

### Onboarding dev mới
Mục tiêu tuần đầu: **ship một thay đổi nhỏ lên production**, vì nó buộc người mới đi qua build, review, CI/CD, deploy, monitoring.

```mermaid
flowchart TD
  A["Trước ngày 1: quyền, máy, good first issue"] --> B["Ngày 1–2: chạy service trên máy"]
  B --> C["Tuần 1: PR đầu tiên, một buổi pairing"]
  C --> D["Tuần 2–4: việc nhỏ có thiết kế, shadow on-call"]
  D --> E["Người mới sửa tài liệu onboarding"]
```

### Pairing và review để dạy
Pairing truyền **kiến thức ngầm** nhanh nhất; review là buổi dạy không đồng bộ. Quy tắc chung: người học cầm bàn phím, hỏi trước khi chỉ.

- Strong-style: senior làm navigator, junior gõ.
- Nói to suy nghĩ: dạy cách nghĩ, không chỉ kết quả.
- Tối đa 2–3 điểm học chính mỗi PR.
- Khen cụ thể để người kia biết nên lặp lại gì.

### Feedback theo SBI
**SBI** tách sự kiện khỏi phán xét: Situation (lúc nào), Behavior (hành vi quan sát được), Impact (ảnh hưởng), rồi hỏi góc nhìn và thống nhất bước tiếp.

```text
S: Trong buổi deploy chiều thứ Ba,
B: em merge PR migration khi CI còn đỏ,
I: nên staging hỏng hai tiếng.
Hỏi: Lúc đó em gặp áp lực gì?
Nói "merge khi CI đỏ", không nói "em ẩu".
```

### Giao việc theo mức hướng dẫn
Chọn mức theo năng lực của người đó **với chính việc đó**, rồi bớt dần. Giao **vấn đề**, không giao lời giải.

| Mức | Bạn nói |
| --- | --- |
| Làm theo hướng dẫn | "Làm theo các bước này" |
| Đề xuất rồi duyệt | "Đề xuất 2 phương án" |
| Làm rồi báo | "Em quyết, báo trước khi merge" |
| Tự sở hữu | "Mảng này của em" |

### Ghi nhớ
- Đo bằng tín hiệu: thời gian tới PR đầu, bus factor.
- Bất đồng: khẩu vị thì nhường, nguyên tắc thì đưa dữ liệu.
- Code AI viết vẫn phải giải thích được từng dòng.
- Tài liệu theo Diátaxis: tutorial, how-to, reference, explanation.
### Điểm phỏng vấn
- Onboard dev mới thế nào? → Chạy được ngày 1, PR lên production tuần 1.
- Góp ý tiêu cực thế nào? → Riêng tư, sớm, theo SBI, hỏi góc nhìn họ.
- Biết mentoring hiệu quả? → Họ tự làm việc mới, review ít vòng hơn.
### Lỗi thường gặp
- Tự làm hộ vì "nhanh hơn": bạn thành nút cổ chai mãi mãi.
- Onboarding bằng một tuần đọc wiki, không lộ chỗ setup hỏng.
- Thắng tranh luận bằng "vì anh là senior", dạy junior im lặng.
::::

## 1. Vấn đề thật

Junior vào được 3 tháng, mỗi tuần mở 6 PR gọn gàng, test xanh, vì agent viết gần hết. 2 giờ sáng, IPN thanh toán bị gọi lại và một khách bị xác nhận đặt phòng hai lần. Người trực là junior đó: 3 tiếng không giải thích được handler của chính mình, cuối cùng phải gọi senior.

## 2. Vì sao mentoring phải đổi

**Ý chính:** mentoring là giúp người khác lớn nhanh hơn họ tự lớn; trước đây code chạy được là tín hiệu đã học, nay AI tạo ra code chạy được mà người viết không cần hiểu.

```mermaid
flowchart LR
  T["Việc"] --> A{"Ai làm phần<br/>vật lộn?"}
  A -->|người học| L["Hiểu, debug được"]
  A -->|AI| O["Có output,<br/>chưa chắc hiểu"]
  O --> C["Kiểm: giải thích,<br/>debug, sửa khi lỗi"]
```

Anthropic thử ngẫu nhiên với 52 kỹ sư (đa số junior) học thư viện async Trio: nhóm dùng AI đạt trung bình 50% bài kiểm tra hiểu, nhóm tự code 67%, khoảng cách lớn nhất ở câu hỏi debug; nhóm AI không nhanh hơn có ý nghĩa thống kê. Người hỏi AI về khái niệm hoặc đòi giải thích kèm code đạt từ 65%; người giao hết việc cho AI dưới 40%.

| Tín hiệu | Trước khi có AI | Khi có AI |
| --- | --- | --- |
| PR gọn, test xanh | khá chắc đã hiểu | chỉ chứng minh agent viết tốt |
| Số PR mỗi tuần | đo tiến bộ | tăng mà hiểu biết có thể đứng yên |
| Câu hỏi lặp lại giảm | đã học | có thể đã chuyển sang hỏi AI |
| Tự debug sự cố, giải thích thiết kế | đã học | **vẫn là tín hiệu tốt nhất** |

Vấn đề không riêng lập trình: năm 2013 FAA khuyến cáo phi công tắt autopilot để lái tay lúc ít việc, vì dùng tự động liên tục không giữ được kỹ năng lái tay. Cách chữa giống nhau: luyện có chủ đích phần máy làm hộ.

## 3. Mô hình tư duy

**Ý chính:** chọn mức hướng dẫn theo năng lực của người đó **với chính việc đó**, rồi bớt dần; với AI cũng vậy: việc nền thì làm tay trước, việc đã vững thì giao AI và kiểm.

| Cách làm | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Tự làm hộ (rồi giải thích) | lỗi bảo mật, sự cố gấp | việc lặp lại mỗi tháng: dạy một lần rẻ hơn |
| Pairing, junior cầm bàn phím | debug khó, module mới, thiết kế cần bàn | việc lặp lại đơn giản |
| Làm tay trước, không AI | lần đầu học transaction, concurrency, idempotency | việc đã vững: boilerplate, mapping, test dữ liệu |
| Giao AI viết, người học giải thích | đã nắm nền, cần tốc độ | người học chưa debug được phần đó |
| Góp ý SBI riêng | hành vi cần đổi | lời khen: nói công khai |
| Giao vấn đề, mức "tự sở hữu" | đã chứng minh nhiều lần với loại việc này | việc mới hoàn toàn, rủi ro cao |

## 4. Trong thực tế

**Ý chính:** bốn công cụ dùng hằng tuần: PR đầu trong tuần 1, review hỏi trước khi chỉ, feedback SBI, lời giao việc có kết quả, ràng buộc và lúc phải hỏi.

```text
Feedback SBI
S: Trong buổi deploy chiều thứ Ba,
B: em merge PR migration khi CI còn đỏ và chưa có approve,
I: nên staging hỏng hai tiếng và team QA phải dừng test.
Hỏi: Lúc đó em đang gặp áp lực gì?  Thống nhất: lần sau mình làm thế nào?

Giao việc (mức 2: đề xuất rồi duyệt)
Kết quả: không còn giao dịch PENDING quá 30 phút mà không ai biết.
Ràng buộc: tôn trọng rate limit của cổng, không đổi trạng thái đã SUCCESS.
Khi nào hỏi: chạm tới hoàn tiền thì gọi anh.

Câu hỏi khi review code AI viết
"Xoá dòng này thì test nào đỏ?"  "IPN tới hai lần thì sao?"
```

Ở review, tối đa 2–3 điểm học chính mỗi PR, phần còn lại gắn NIT hoặc để linter lo; cách viết comment ở [code review hiệu quả](/posts/code-review-hieu-qua). PR do agent viết thì soi theo [duyệt code AI viết](/posts/duyet-code-ai-viet).

::::deep[Vai trò của senior và cách đo mentoring]
Giúp người khác lớn nhanh hơn họ tự lớn, để team không phụ thuộc một người.

| Vai trò | Làm gì |
| --- | --- |
| Mentor | Chia sẻ kinh nghiệm: "nếu là anh thì làm sao" |
| Coach | Hỏi để người kia tự tìm ra |
| Sponsor | Dùng ảnh hưởng để mở cơ hội |
| Manager | Đánh giá, lương, phân công (senior IC thường không làm) |

Đo bằng tín hiệu: thời gian tới PR đầu tiên của người mới, câu hỏi lặp lại giảm, junior tự review PR người khác, bus factor (số module có từ hai người hiểu).

Ví dụ: mentor gợi ý cách chia một PR lớn; coach hỏi "Em nghĩ cách nào test được case này?"; sponsor đề cử junior trình bày thiết kế trước team.

Đây là phần việc của senior, không phải việc tình nguyện thêm. Senior giỏi chuyển qua lại giữa mentor và coach tuỳ tình huống: sự cố production thì chỉ thẳng, việc không gấp thì hỏi để người kia tự nghĩ. Đo bằng tín hiệu, không bằng cảm giác.

**Hình dung:** mentor như người dạy bơi: đứng gần để đỡ, mục tiêu là ngày học viên tự bơi.
::::

::::deep[Onboarding một dev mới và kế hoạch 30-60-90 ngày]
Tuần đầu phải **ship một thay đổi nhỏ lên production**, để người mới đi qua build, test, review, CI/CD, deploy, monitoring.

| Mốc | Việc |
| --- | --- |
| Trước ngày 1 | Quyền truy cập, máy, tài khoản; chọn sẵn một "good first issue" |
| Ngày 1–2 | Chạy được service trên máy; đọc sơ đồ C4 mức context và container |
| Tuần 1 | PR đầu tiên (sửa log, thêm test, đổi cấu hình nhỏ); một buổi pairing; xem một lần deploy |
| Tuần 2–4 | Một việc nhỏ có thiết kế (endpoint đủ test); shadow on-call |

:::pitfall[Onboarding bằng một tuần đọc tài liệu]
Đọc wiki cả tuần không nhớ bao nhiêu và không lộ chỗ setup hỏng; cho làm việc thật ngay.
:::

| Mốc | Mục tiêu | Tín hiệu đã đạt |
| --- | --- | --- |
| 30 ngày | Hiểu luồng chính và quy trình | Đã ship 3–5 PR; tự chạy và debug service trên máy; giải thích được luồng đặt chỗ qua sơ đồ |
| 60 ngày | Làm tính năng nhỏ độc lập | Một tính năng từ ticket tới production, có test và metric; đã review PR của người khác |
| 90 ngày | Sở hữu một mảng nhỏ | Là người được hỏi đầu tiên về một module; trực on-call có người backup; đề xuất một cải tiến |

Mỗi tuần 1:1 30 phút trong tháng đầu, sau đó hai tuần một lần. Ba câu hỏi cố định: tuần này kẹt ở đâu? điều gì trong team khó hiểu? em muốn học gì tiếp?

Đọc tài liệu theo nhu cầu của việc đang làm. Setup mất quá nửa ngày thì sửa tài liệu setup chứ không chỉ sửa máy người mới. Cho người mới sửa tài liệu onboarding: họ là người duy nhất nhìn nó bằng mắt người mới.
::::

::::deep[Pairing: driver/navigator, strong-style và khi nào nên pair]
Cách nhanh nhất truyền kiến thức ngầm (phím tắt, cách debug, cách đọc log); người học cầm bàn phím.

| Kỹ thuật | Cách làm |
| --- | --- |
| Driver/navigator | Driver gõ, navigator nghĩ hướng và để ý lỗi; đổi vai mỗi 25–30 phút |
| Strong-style (Llewellyn Falco) | Senior làm navigator, junior gõ: ý tưởng phải qua tay người khác vào máy |
| Nói to suy nghĩ | "Anh đọc stack trace từ dưới lên vì…" dạy cách nghĩ, không chỉ kết quả |

Nên pair khi debug khó, code nhiều ngữ cảnh, người mới vào module, thiết kế cần bàn; không cần cho việc lặp lại đơn giản.

Câu gốc của Llewellyn Falco: "ý tưởng đi từ đầu bạn vào máy phải qua tay người khác". Nhờ vậy junior không chỉ ngồi xem.
::::

::::deep[Code review như dạy học]
Review với người mới là buổi dạy không đồng bộ: giải thích vì sao, hỏi trước khi chỉ, chọn vài điểm quan trọng nhất.

| Cách | Ví dụ |
| --- | --- |
| Hỏi trước | "Nếu hai request cùng tới thì dòng này chạy thế nào?" (race condition) |
| Ưu tiên | Tối đa 2–3 điểm mỗi PR; còn lại gắn NIT hoặc để linter lo |
| Khen cụ thể | "Test cho case hết hạn giữ chỗ rất tốt" |
| PR lớn, lặp lỗi | Gọi 15 phút, đừng cãi qua comment ([xử lý bất đồng khi review](/posts/code-review-bat-dong-va-review-mau)) |

:::tradeoff[Viết lại code hộ hay để junior tự sửa]
Sửa hộ merge nhanh nhưng junior không học; tự sửa tốn thêm một vòng review. Chỉ sửa hộ (rồi giải thích) khi lỗi bảo mật hoặc sự cố gấp.
:::

Câu hỏi giúp người kia tự thấy lỗi; lời khen cụ thể dạy điều cần lặp lại. Giải thích vì sao và dẫn nguồn: link tới tài liệu hay bài viết, không chỉ "đổi thành X". Tránh ba mươi comment cho một PR; cách viết comment và nhãn ở bài code review hiệu quả.
::::

::::deep[Feedback theo mô hình SBI, cho cả lời khen]
SBI (Situation – Behavior – Impact, của Center for Creative Leadership) tách sự kiện khỏi phán xét.

| Nên | Tránh |
| --- | --- |
| Hành vi quan sát được: "merge khi CI đỏ" | Nhận xét tính cách: "em ẩu" |
| Sớm, trong 1–2 ngày | Để dồn tới buổi đánh giá cuối kỳ |
| Riêng tư khi góp ý, công khai khi khen | Góp ý trước cả team |

:::til[SBI dùng cho cả lời khen]
"Trong sự cố hôm qua (S), em viết timeline vào channel mỗi 15 phút (B), nên mọi người không phải hỏi lại và PM báo được khách hàng đúng giờ (I)." Khen cũng theo SBI, cụ thể thay vì "Làm tốt lắm" chung chung.
:::
::::

::::deep[Giao việc và nuôi ownership: bốn mức hướng dẫn]
Giao vấn đề ("giảm thời gian timeout của IPN"), không giao lời giải ("thêm cái index này").

| Mức | Bạn nói | Hợp khi |
| --- | --- | --- |
| 1. Làm theo hướng dẫn | "Làm theo các bước này" | Việc mới hoàn toàn, rủi ro cao |
| 2. Đề xuất rồi duyệt | "Đề xuất 2 phương án, mình chọn cùng" | Có nền, thiếu kinh nghiệm |
| 3. Làm rồi báo | "Em quyết, báo anh trước khi merge" | Đã làm việc tương tự |
| 4. Tự sở hữu | "Mảng này của em" | Đã chứng minh nhiều lần |

Khi giao, nói rõ **kết quả cần đạt**, **ràng buộc** (deadline, không đổi schema bảng X) và **khi nào phải hỏi** ("chạm tới code thanh toán thì gọi anh").

:::pitfall[Tự làm vì nhanh hơn]
Tự làm mất 1 giờ, dạy mất 3 giờ; nhưng việc lặp lại mỗi tháng thì sau vài lần dạy đã rẻ hơn, và bạn rảnh cho việc khó hơn.
:::

- Giống mô hình situational leadership (Hersey và Blanchard): cùng một người có thể ở mức 4 với REST API nhưng mức 1 với Kafka.
- Để người khác sai một cách an toàn: cho thất bại xảy ra ở staging, sau feature flag, hoặc trong thiết kế trên giấy, không phải trên dữ liệu khách hàng.
- Lời giao đầy đủ: mức 1 "Làm theo các bước này, xong báo anh"; mức 2 "Em nghiên cứu và đề xuất 2 phương án, mình chọn cùng"; mức 4 "Mảng này của em, cần gì thì hỏi".
- Senior luôn tự làm mọi thứ là senior đang làm team chậm lại.
::::

::::deep[Tech talk, tài liệu dạy được và xử lý bất đồng]
**Tech talk:** chia sẻ đều đặn, nhỏ, gắn việc thật: 20 phút về sự cố tuần trước có ích hơn một giờ lý thuyết. Khung 20 phút: vấn đề → ví dụ thật của team → tối đa 3 ý chính → điều làm khác từ thứ Hai → hỏi đáp. Mời junior trình bày: dạy lại là cách học sâu nhất.

- Hình thức: lightning talk 10 phút, brown bag (vừa ăn trưa vừa nghe), demo cuối sprint, đọc chung một postmortem, review chung một RFC.
- Vấn đề nói rõ vì sao người nghe cần quan tâm. Mời junior trình bày thì chuẩn bị cùng họ một lần.
- Ghi lại: slide và recording vào wiki, link từ tài liệu onboarding.

**Tài liệu:** tài liệu tốt trả lời đúng loại câu hỏi người đọc đang có; khung Diátaxis (Daniele Procida) chia bốn loại.

| Loại | Người đọc cần | Ví dụ |
| --- | --- | --- |
| Tutorial | Học bằng cách làm | Chạy booking service trên máy |
| How-to | Làm xong một việc | Thêm cổng thanh toán mới |
| Reference | Tra cứu chính xác | API spec, bảng cấu hình, mã lỗi |
| Explanation | Hiểu vì sao | Sơ đồ C4 và arc42, ADR |

Đừng trộn bốn loại vào một trang dài; đặt cạnh code (docs-as-code) để người mới sửa khi thấy sai. Tutorial có người dẫn: "Chạy booking service và đặt vé đầu tiên trên máy". How-to: "Cách thêm một cổng thanh toán mới".

**Bất đồng:** khẩu vị thì nhường người làm; nguyên tắc (đúng đắn, bảo mật, vận hành) thì đưa dữ liệu, thử nhỏ hoặc nhờ người thứ ba, quyết rồi thì cùng làm (disagree and commit).

| Với ai | Cách làm |
| --- | --- |
| Junior | Hỏi lý do của họ trước; nếu bạn sai, nói thẳng |
| Người cùng cấp | Hai phương án trên giấy với tiêu chí chung ([phân tích trade-off](/posts/phan-tich-trade-off-nhu-senior)), hoặc spike để đo |
| Sau khi quyết | Ghi ADR để không cãi lại sau sáu tháng |

Đừng thắng bằng chức danh: "vì anh là senior" dạy junior im lặng, không dạy họ suy nghĩ. Đôi khi junior đúng; nếu bạn sai, nói thẳng ra cũng là một bài học cho họ.
::::

::::deep[Mentoring khi có AI coding agent: quy tắc và bằng chứng]
AI làm code ra nhanh nhưng có thể làm người mới học chậm đi vì bỏ qua bước vật lộn; mentor chuyển từ "chỉ cách viết" sang "dạy cách kiểm chứng và giải thích".

| Quy tắc | Cách làm |
| --- | --- |
| Giải thích được | Giải thích từng dòng dù AI viết: "xoá dòng này thì test nào đỏ?" |
| Học nền trước | Lần đầu học transaction, concurrency: làm tay rồi mới dùng AI |
| Giao việc cho AI | Yêu cầu rõ, project rules, test làm trọng tài |
| Review khác đi | Soi chỗ biên: timeout, idempotency, null |

Code AI thường trông gọn nhưng sai ở biên (timeout, idempotency, null); dạy junior soi đúng những chỗ đó. Quy tắc giải thích được áp dụng cho người gửi PR.

Nghiên cứu của Anthropic (công bố 29/01/2026, arXiv 2601.20245): 52 kỹ sư, đa số junior, học thư viện Trio. Nhóm AI 50%, nhóm tự code 67% trên bài kiểm tra hiểu; khác biệt thời gian (khoảng 2 phút) không có ý nghĩa thống kê. Sáu kiểu dùng AI được phân loại: hỏi khái niệm, xin giải thích kèm code, sinh code rồi tự đọc hiểu đạt từ 65%; giao hết, dựa dần vào AI, nhờ AI debug lặp lại dưới 40%. Giới hạn: đo việc học một thư viện mới trong khoảng một giờ, không phải năng lực lập trình nói chung.
::::

::::deep[Luyện tay: viết feedback SBI và giao một việc cho hai người]
**Bài 1:** một dev mới 2 tháng thường gửi PR 1.500 dòng, không mô tả, và phản ứng phòng thủ khi bị góp ý. Viết feedback SBI và kế hoạch giúp họ.

Gặp riêng, trong tuần có PR gần nhất:

> **S:** PR thêm luồng hoàn tiền tuần trước,
> **B:** có 1.500 dòng gồm cả refactor lẫn tính năng, và phần mô tả để trống,
> **I:** nên anh và Lan mất hai buổi chiều mới review xong, và bug ở phần hoàn tiền suýt lọt vì bị lẫn trong refactor.
> **Hỏi:** Em thấy chia nhỏ khó ở chỗ nào?

Có thể nghe được lý do: sợ PR dở dang bị chê, hoặc không biết cách chia. Kế hoạch:

1. Pairing một buổi để chia PR tiếp theo thành 3 PR (refactor, schema, tính năng) và dùng feature flag.
2. Đưa mẫu mô tả PR (vì sao, thay đổi gì, test thế nào, rủi ro).
3. Hai tuần sau xem lại: kích thước PR trung bình và thời gian review.
4. Về phản ứng phòng thủ: tách nó ra một cuộc nói chuyện SBI khác nếu còn lặp lại, và tự soát lại comment của mình có gắn nhãn, có giải thích vì sao chưa.

**Bài 2:** việc "thêm job đối soát giao dịch thanh toán treo". Người A: 3 năm kinh nghiệm, chưa làm thanh toán. Người B: junior 1 năm, đã làm hai job định kỳ. Chọn mức hướng dẫn cho mỗi người và viết lời giao việc.

Không có mức cố định theo số năm: chọn theo năng lực với *việc này*.

- **A (mức 2, đề xuất rồi duyệt):** vững kỹ thuật nhưng thiếu kiến thức miền thanh toán. "Mục tiêu: không còn giao dịch nào ở trạng thái PENDING quá 30 phút mà không ai biết. Ràng buộc: tôn trọng rate limit của cổng, không đổi trạng thái đã SUCCESS. Em đọc bài [IPN muộn và đối soát](/posts/thanh-toan-ipn-muon-va-doi-soat), đề xuất thiết kế một trang trong 2 ngày, mình review cùng rồi em làm. Chạm tới hoàn tiền thì gọi anh."
- **B (mức 2 tới 3 cho phần job, mức 1 cho phần thanh toán):** quen job định kỳ, chưa biết thanh toán. Chia việc: B làm khung job (lịch, lock để chỉ một instance chạy, metric) ở mức 3; phần gọi API truy vấn và chuyển trạng thái làm cùng A hoặc theo checklist cụ thể.

Cả hai: hẹn check-in ngắn giữa chừng, và khi xong cho người làm trình bày lại thiết kế 10 phút trong buổi chia sẻ của team.
::::

::::deep[Tham khảo]
Kiểm tháng 11/2026:

- [Anthropic: How AI assistance impacts the formation of coding skills](https://www.anthropic.com/research/AI-assistance-coding-skills) và bài đầy đủ [arXiv 2601.20245](https://arxiv.org/abs/2601.20245): 52 người, Trio, 50% so với 67%, khoảng cách lớn nhất ở debug, các kiểu dùng AI ≥ 65% và < 40%.
- [FAA SAFO 13002 Manual Flight Operations](https://www.faa.gov/sites/faa.gov/files/other_visit/aviation_industry/airline_operators/airline_safety/SAFO13002.pdf) (04/01/2013): khuyến khích lái tay lúc ít việc.
- [Diátaxis](https://diataxis.fr/): bốn loại tài liệu tutorial, how-to, reference, explanation.
::::

## 5. Làm việc với AI

**Ý chính:** để AI làm phần lặp lại của mentoring, còn phần bạn giữ là kiểm người học **hiểu** chứ không chỉ **có output**.

**Giao cho AI:** soạn nháp tài liệu onboarding từ README và runbook, tạo bài luyện debug từ một sự cố cũ, đóng vai "gia sư chỉ hỏi" cho junior, tóm tắt các comment review lặp lại thành checklist cho team.

**Tự kiểm khi mentee nộp PR có code AI viết:**

- [ ] Họ giải thích được từng dòng và trả lời được "xoá dòng này thì test nào đỏ?".
- [ ] Có test cho chỗ biên: timeout, gọi trùng (idempotency), null, dữ liệu sai.
- [ ] Phần nền mới học (transaction, concurrency) họ đã làm tay ít nhất một lần.
- [ ] Mô tả PR nói vì sao chọn cách này, không chỉ dán lời AI.
- [ ] PR đủ nhỏ để họ tự review hết trước khi nhờ người khác.
- [ ] Mỗi tháng ít nhất một lần họ tự debug một lỗi thật mà không giao cho AI.

**Prompt mẫu (cho junior dùng khi học):**

```text
Tôi đang học cách viết IPN handler idempotent trong Spring Boot. Đừng viết code cho tôi.
Hỏi tôi từng câu một để tôi tự thiết kế: dữ liệu nào cần lưu, khi IPN tới hai lần thì sao,
khi DB lỗi giữa chừng thì sao. Khi tôi trả lời sai, chỉ gợi ý hướng, không đưa đáp án.
Cuối buổi, cho tôi 3 câu hỏi kiểm tra và chấm câu trả lời của tôi.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán của người kèm: đọc PR, chọn chính sách, đọc tín hiệu của team.

### Bài 1: Review PR do junior và agent cùng viết

Mô tả PR: "Thêm IPN handler, agent viết, test xanh." Code chính:

```java
@Transactional
public void onIpn(IpnRequest req) {
    verifySignature(req);
    Payment p = payments.findByTxnRef(req.txnRef()).orElseThrow();
    p.markPaid(req.amount());
    bookings.confirm(p.bookingId());
}
```

Tìm lỗi, viết comment review theo kiểu hỏi để dạy, và nêu test chứng minh.

::::deep[Lời giải Bài 1]
**Lỗi:** không idempotent. Cổng gọi lại IPN khi chưa nhận phản hồi đúng, nên lần hai vẫn `markPaid` và `confirm` lại; chính là sự cố ở mục 1. Thêm nữa, không so `req.amount()` với số tiền của `Payment`.

**Comment kiểu dạy (một điểm chính):** "Nếu cổng gửi IPN này hai lần, mỗi lần cách nhau 5 giây, thì `bookings.confirm` chạy mấy lần? Em thử viết test gọi `onIpn` hai lần với cùng `txnRef` xem." Sau đó: "Số tiền trong IPN khác số tiền mình lưu thì nên làm gì?"

**Test:** gọi `onIpn` hai lần cùng `txnRef`, kỳ vọng `confirm` chạy đúng một lần và lần hai trả mã "đã xử lý"; một test số tiền lệch bị từ chối. Sửa: kiểm trạng thái hiện tại trước khi chuyển (chỉ `PENDING` mới sang `PAID`), hoặc ràng buộc unique trên bản ghi xử lý IPN.

**Phần mentoring:** hẹn 30 phút để junior tự giải thích luồng IPN trên giấy trước khi sửa; đây là việc nền, nên lần này họ tự viết bản sửa.
::::

### Bài 2: Chọn chính sách dùng AI cho người mới

Team sắp nhận 3 fresher. Hai đề xuất: (A) cấm dùng AI coding tool 3 tháng đầu; (B) cho dùng ngay, kèm ba quy tắc: giải thích được từng dòng, làm tay phần nền lần đầu, mỗi tuần một buổi debug không AI. Chọn, giải thích, và nêu điều kiện làm lựa chọn đổi.

::::deep[Lời giải Bài 2]
Chọn (B). Cấm hẳn khó kiểm và dạy người mới một quy trình khác với cách team làm việc thật; vấn đề không phải công cụ mà là **ai làm phần vật lộn**. Dữ liệu ở mục 2 cho thấy cách dùng quyết định: hỏi khái niệm và đòi giải thích giữ được việc học, giao hết thì không.

Điều kiện đổi: nếu sau một tháng tín hiệu hiểu (tự debug, giải thích thiết kế) không lên trong khi số PR tăng, siết lại cho riêng phần nền: làm tay, AI chỉ được hỏi khái niệm. Nếu fresher làm ở mảng rủi ro cao (thanh toán, dữ liệu khách hàng), dùng mức hướng dẫn 1 bất kể có AI hay không.
::::

### Bài 3: Đọc tín hiệu của một mentee

Sau 8 tuần: 31 PR đã merge (team trung bình 12), số vòng review mỗi PR tăng từ 1,5 lên 3, hai lần on-call phải escalate, 1:1 gần đây họ nói "em ổn". Chẩn đoán và kế hoạch 2 tuần.

::::deep[Lời giải Bài 3]
**Chẩn đoán:** output cao, hiểu biết thấp. 31 PR so với 12 cho thấy agent viết phần lớn; vòng review tăng và escalate on-call cho thấy họ không sửa hay debug được thứ mình gửi. "Em ổn" là tín hiệu thiếu an toàn để hỏi, không phải tín hiệu ổn.

**2 tuần:** một buổi SBI riêng nói về số liệu, không về tính cách ("hai lần on-call tuần 6 và 7 em phải gọi người, và PR cần 3 vòng"), rồi hỏi họ thấy kẹt ở đâu. Hai buổi pairing strong-style trên chính các sự cố đó, họ cầm bàn phím. PR tới phải kèm 3 câu: vì sao chọn cách này, test nào chứng minh, lỗi thì nhìn log nào. Đo lại sau 2 tuần bằng số vòng review và một lần shadow on-call.
::::

## Ghi nhớ

- [ ] Mentoring là phần việc của senior; đo bằng tín hiệu (PR đầu tiên, câu hỏi lặp lại, bus factor).
- [ ] Onboarding: PR đầu tiên lên production trong tuần 1.
- [ ] Pairing và review: hỏi trước khi chỉ, junior cầm bàn phím, 2–3 điểm mỗi PR.
- [ ] Feedback SBI cho cả góp ý lẫn lời khen.
- [ ] Chọn mức hướng dẫn theo từng việc; giao vấn đề, không giao lời giải.
- [ ] Code AI viết: người gửi phải giải thích được; phần nền làm tay trước; tín hiệu tốt nhất là tự debug được.
- [ ] Trả lời câu hỏi hành vi về mentoring bằng STAR với kết quả đo được.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| mentee | /menˈtiː/ | người được mentor | "My mentee shipped her first feature end to end in week six." |
| force multiplier | /fɔːs ˈmʌltɪplaɪə/ | người nhân năng lực của team | "As a senior, I try to be a force multiplier, not the hero." |
| onboarding | /ˈɒnbɔːdɪŋ/ | đưa người mới vào guồng | "Our onboarding goal is a production PR in the first week." |
| pair programming | /peə ˈprəʊɡræmɪŋ/ | hai người cùng code | "In pairing sessions, the junior always drives." |
| actionable feedback | /ˈækʃənəbəl ˈfiːdbæk/ | feedback làm theo được | "I keep feedback specific and actionable, using SBI." |
| delegate | /ˈdelɪɡeɪt/ | giao việc | "I delegate the problem, not the solution." |
| ownership | /ˈəʊnəʃɪp/ | tinh thần sở hữu, chịu trách nhiệm | "He took ownership of the reconciliation job." |
| psychological safety | /ˌsaɪkəˈlɒdʒɪkəl ˈseɪfti/ | an toàn để hỏi và sai | "Psychological safety means juniors ask before they guess." |
| disagree and commit | /ˌdɪsəˈɡriː ənd kəˈmɪt/ | không đồng ý nhưng vẫn cùng làm | "I disagreed, but once we decided, I committed fully." |
| bus factor | /bʌs ˈfæktə/ | số người mất đi thì dự án đứng | "Pairing raised our bus factor on the payment module." |
| brown bag session | /braʊn bæɡ ˈseʃən/ | buổi chia sẻ giờ trưa | "I run a monthly brown bag on incidents we've had." |
