---
title: "Mentoring cho senior engineer: onboarding, feedback SBI, giao việc và câu hỏi hành vi"
description: "Mentoring ở mức senior là nhân năng lực của team: onboarding dev mới, pairing, code review để dạy, feedback theo mô hình SBI, giao việc với mức hướng dẫn phù hợp, tech talk, tài liệu dạy được, xử lý bất đồng, mentoring khi có AI, và câu trả lời mẫu STAR cho câu hỏi hành vi."
date: 2026-11-18
area: devops-tooling
level: senior
kind: practice
series: backend-advanced
tags: [mentoring, feedback, onboarding, delegation, behavioral-interview]
---

Ở mức senior, giá trị của bạn là team làm được nhiều hơn nhờ bạn, không chỉ code bạn viết. Bài này gom các việc cụ thể của mentoring kèm mẫu dùng ngay và câu trả lời mẫu cho "kể về một lần bạn mentor ai đó".

:::summary
- Mentoring ở mức senior = **nhân năng lực team** (multiplier): đo bằng việc người khác tự làm được gì.
- Onboarding: môi trường chạy được ngày 1, **PR đầu tiên lên production trong tuần 1**, buddy, kế hoạch 30-60-90.
- Feedback **SBI**: Situation, Behavior (quan sát được), Impact, rồi hỏi và thống nhất bước tiếp.
- Giao việc theo mức hướng dẫn với từng việc; giao **vấn đề**, không giao lời giải.
- Review và pairing là kênh dạy chính: hỏi trước khi chỉ, để junior cầm bàn phím.
- Bẫy số 1: tự làm hộ vì "nhanh hơn", rồi thành nút cổ chai mãi mãi.

**Hình dung:** mentor như người dạy bơi: đứng gần để đỡ, mục tiêu là ngày học viên tự bơi.
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart LR
  N[Dev mới] --> O["Onboarding: PR đầu trong tuần 1"]
  O --> P[Pairing]
  P --> R[Review để dạy]
  R --> F[Feedback SBI]
  F --> D["Giao việc: bớt dần hướng dẫn"]
  D --> W[Tự sở hữu một mảng]
  W --> T["Chia sẻ lại: talk, tài liệu"]
  T -->|mentor người kế tiếp| N
```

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

## 1. Mentoring ở mức senior là gì

**Ý chính:** giúp người khác lớn nhanh hơn họ tự lớn, để team không phụ thuộc một người.

| Vai trò | Làm gì |
| --- | --- |
| Mentor | Chia sẻ kinh nghiệm: "nếu là anh thì làm sao" |
| Coach | Hỏi để người kia tự tìm ra |
| Sponsor | Dùng ảnh hưởng để mở cơ hội |
| Manager | Đánh giá, lương, phân công (senior IC thường không làm) |

Đo bằng tín hiệu: thời gian tới PR đầu tiên của người mới, câu hỏi lặp lại giảm, junior tự review PR người khác, bus factor (số module có từ hai người hiểu).

::::deep[Chuyển vai mentor và coach]
Ví dụ: mentor gợi ý cách chia một PR lớn; coach hỏi "Em nghĩ cách nào test được case này?"; sponsor đề cử junior trình bày thiết kế trước team.

Đây là phần việc của senior, không phải việc tình nguyện thêm. Senior giỏi chuyển qua lại giữa mentor và coach tuỳ tình huống: sự cố production thì chỉ thẳng, việc không gấp thì hỏi để người kia tự nghĩ. Đo bằng tín hiệu, không bằng cảm giác.
::::

## 2. Onboarding một dev mới

**Ý chính:** tuần đầu phải **ship một thay đổi nhỏ lên production**, để người mới đi qua build, test, review, CI/CD, deploy, monitoring.

| Mốc | Việc |
| --- | --- |
| Trước ngày 1 | Quyền truy cập, máy, tài khoản; chọn sẵn một "good first issue" |
| Ngày 1–2 | Chạy được service trên máy; đọc sơ đồ C4 mức context và container |
| Tuần 1 | PR đầu tiên (sửa log, thêm test, đổi cấu hình nhỏ); một buổi pairing; xem một lần deploy |
| Tuần 2–4 | Một việc nhỏ có thiết kế (endpoint đủ test); shadow on-call |

:::pitfall[Onboarding bằng một tuần đọc tài liệu]
Đọc wiki cả tuần không nhớ bao nhiêu và không lộ chỗ setup hỏng; cho làm việc thật ngay.
:::

::::deep[Mẫu kế hoạch 30-60-90 ngày cho backend dev]
| Mốc | Mục tiêu | Tín hiệu đã đạt |
| --- | --- | --- |
| 30 ngày | Hiểu luồng chính và quy trình | Đã ship 3–5 PR; tự chạy và debug service trên máy; giải thích được luồng đặt chỗ qua sơ đồ |
| 60 ngày | Làm tính năng nhỏ độc lập | Một tính năng từ ticket tới production, có test và metric; đã review PR của người khác |
| 90 ngày | Sở hữu một mảng nhỏ | Là người được hỏi đầu tiên về một module; trực on-call có người backup; đề xuất một cải tiến |

Mỗi tuần 1:1 30 phút trong tháng đầu, sau đó hai tuần một lần. Ba câu hỏi cố định: tuần này kẹt ở đâu? điều gì trong team khó hiểu? em muốn học gì tiếp?

Đọc tài liệu theo nhu cầu của việc đang làm. Setup mất quá nửa ngày thì sửa tài liệu setup chứ không chỉ sửa máy người mới. Cho người mới sửa tài liệu onboarding: họ là người duy nhất nhìn nó bằng mắt người mới.
::::

## 3. Pairing

**Ý chính:** cách nhanh nhất truyền kiến thức ngầm (phím tắt, cách debug, cách đọc log); người học cầm bàn phím.

| Kỹ thuật | Cách làm |
| --- | --- |
| Driver/navigator | Driver gõ, navigator nghĩ hướng và để ý lỗi; đổi vai mỗi 25–30 phút |
| Strong-style (Llewellyn Falco) | Senior làm navigator, junior gõ: ý tưởng phải qua tay người khác vào máy |
| Nói to suy nghĩ | "Anh đọc stack trace từ dưới lên vì…" dạy cách nghĩ, không chỉ kết quả |

::::deep[Strong-style pairing và khi nào nên pair]
Nên pair khi debug khó, code nhiều ngữ cảnh, người mới vào module, thiết kế cần bàn; không cần cho việc lặp lại đơn giản.

Câu gốc của Llewellyn Falco: "ý tưởng đi từ đầu bạn vào máy phải qua tay người khác". Nhờ vậy junior không chỉ ngồi xem.
::::

## 4. Code review như dạy học

**Ý chính:** review với người mới là buổi dạy không đồng bộ: giải thích vì sao, hỏi trước khi chỉ, chọn vài điểm quan trọng nhất ([code review hiệu quả](/posts/code-review-hieu-qua)).

| Cách | Ví dụ |
| --- | --- |
| Hỏi trước | "Nếu hai request cùng tới thì dòng này chạy thế nào?" (race condition) |
| Ưu tiên | Tối đa 2–3 điểm mỗi PR; còn lại gắn NIT hoặc để linter lo |
| Khen cụ thể | "Test cho case hết hạn giữ chỗ rất tốt" |
| PR lớn, lặp lỗi | Gọi 15 phút, đừng cãi qua comment ([xử lý bất đồng khi review](/posts/code-review-bat-dong-va-review-mau)) |

:::tradeoff[Viết lại code hộ hay để junior tự sửa]
Sửa hộ merge nhanh nhưng junior không học; tự sửa tốn thêm một vòng review. Chỉ sửa hộ (rồi giải thích) khi lỗi bảo mật hoặc sự cố gấp.
:::

::::deep[Giải thích và dẫn nguồn khi review]
Câu hỏi giúp người kia tự thấy lỗi; lời khen cụ thể dạy điều cần lặp lại. Giải thích vì sao và dẫn nguồn: link tới tài liệu hay bài viết, không chỉ "đổi thành X". Tránh ba mươi comment cho một PR; cách viết comment và nhãn ở bài code review hiệu quả.
::::

## 5. Feedback theo mô hình SBI

**Ý chính:** SBI (Situation – Behavior – Impact, của Center for Creative Leadership) tách sự kiện khỏi phán xét.

> **S:** Trong buổi deploy chiều thứ Ba,
> **B:** em merge PR migration khi CI còn đỏ và chưa có approve,
> **I:** nên staging hỏng hai tiếng và team QA phải dừng test.
> **Hỏi:** Lúc đó em đang gặp áp lực gì? **Thống nhất:** lần sau mình làm thế nào?

| Nên | Tránh |
| --- | --- |
| Hành vi quan sát được: "merge khi CI đỏ" | Nhận xét tính cách: "em ẩu" |
| Sớm, trong 1–2 ngày | Để dồn tới buổi đánh giá cuối kỳ |
| Riêng tư khi góp ý, công khai khi khen | Góp ý trước cả team |

:::til[SBI dùng cho cả lời khen]
"Trong sự cố hôm qua (S), em viết timeline vào channel mỗi 15 phút (B), nên mọi người không phải hỏi lại và PM báo được khách hàng đúng giờ (I)." Khen cũng theo SBI, cụ thể thay vì "Làm tốt lắm" chung chung.
:::

## 6. Giao việc và nuôi ownership

**Ý chính:** chọn mức hướng dẫn theo năng lực của người đó *với chính việc đó*, rồi bớt dần; giao vấn đề ("giảm thời gian timeout của IPN"), không giao lời giải ("thêm cái index này").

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

::::deep[Situational leadership và thất bại an toàn]
- Giống mô hình situational leadership (Hersey và Blanchard): cùng một người có thể ở mức 4 với REST API nhưng mức 1 với Kafka.
- Để người khác sai một cách an toàn: cho thất bại xảy ra ở staging, sau feature flag, hoặc trong thiết kế trên giấy, không phải trên dữ liệu khách hàng.
- Lời giao đầy đủ: mức 1 "Làm theo các bước này, xong báo anh"; mức 2 "Em nghiên cứu và đề xuất 2 phương án, mình chọn cùng"; mức 4 "Mảng này của em, cần gì thì hỏi".
- Senior luôn tự làm mọi thứ là senior đang làm team chậm lại.
::::

## 7. Tech talk và chia sẻ kiến thức

**Ý chính:** chia sẻ đều đặn, nhỏ, gắn việc thật: 20 phút về sự cố tuần trước có ích hơn một giờ lý thuyết.

Khung 20 phút: vấn đề → ví dụ thật của team → tối đa 3 ý chính → điều làm khác từ thứ Hai → hỏi đáp. Mời junior trình bày: dạy lại là cách học sâu nhất.

::::deep[Hình thức và lưu trữ]
- Hình thức: lightning talk 10 phút, brown bag (vừa ăn trưa vừa nghe), demo cuối sprint, đọc chung một postmortem, review chung một RFC.
- Vấn đề nói rõ vì sao người nghe cần quan tâm. Mời junior trình bày thì chuẩn bị cùng họ một lần.
- Ghi lại: slide và recording vào wiki, link từ tài liệu onboarding.
::::

## 8. Viết tài liệu dạy được

**Ý chính:** tài liệu tốt trả lời đúng loại câu hỏi người đọc đang có; khung Diátaxis (Daniele Procida) chia bốn loại.

| Loại | Người đọc cần | Ví dụ |
| --- | --- | --- |
| Tutorial | Học bằng cách làm | Chạy booking service trên máy |
| How-to | Làm xong một việc | Thêm cổng thanh toán mới |
| Reference | Tra cứu chính xác | API spec, bảng cấu hình, mã lỗi |
| Explanation | Hiểu vì sao | Sơ đồ C4 và arc42, ADR |

Đừng trộn bốn loại vào một trang dài; đặt cạnh code (docs-as-code) để người mới sửa khi thấy sai.

::::deep[Ví dụ tài liệu đầy đủ]
- Tutorial có người dẫn: "Chạy booking service và đặt vé đầu tiên trên máy".
- How-to: "Cách thêm một cổng thanh toán mới".
::::

## 9. Xử lý bất đồng

**Ý chính:** khẩu vị thì nhường người làm; nguyên tắc (đúng đắn, bảo mật, vận hành) thì đưa dữ liệu, thử nhỏ hoặc nhờ người thứ ba, quyết rồi thì cùng làm (disagree and commit).

| Với ai | Cách làm |
| --- | --- |
| Junior | Hỏi lý do của họ trước; nếu bạn sai, nói thẳng |
| Người cùng cấp | Hai phương án trên giấy với tiêu chí chung ([phân tích trade-off](/posts/phan-tich-trade-off-nhu-senior)), hoặc spike để đo |
| Sau khi quyết | Ghi ADR để không cãi lại sau sáu tháng |

::::deep[Khi junior đúng và thắng bằng chức danh]
Đừng thắng bằng chức danh: "vì anh là senior" dạy junior im lặng, không dạy họ suy nghĩ. Đôi khi junior đúng; nếu bạn sai, nói thẳng ra cũng là một bài học cho họ.
::::

## 10. Mentoring khi có AI coding agent

**Ý chính:** AI làm code ra nhanh nhưng có thể làm người mới học chậm đi vì bỏ qua bước vật lộn; mentor chuyển từ "chỉ cách viết" sang "dạy cách kiểm chứng và giải thích".

| Quy tắc | Cách làm |
| --- | --- |
| Giải thích được | Giải thích từng dòng dù AI viết: "xoá dòng này thì test nào đỏ?" |
| Học nền trước | Lần đầu học transaction, concurrency: làm tay rồi mới dùng AI |
| Giao việc cho AI | Yêu cầu rõ, project rules, test làm trọng tài |
| Review khác đi | Soi chỗ biên: timeout, idempotency, null |

::::deep[Code AI khi review]
Code AI thường trông gọn nhưng sai ở biên (timeout, idempotency, null); dạy junior soi đúng những chỗ đó. Quy tắc giải thích được áp dụng cho người gửi PR.
::::

## Bài tập

### Bài 1: Viết feedback SBI

Tình huống: một dev mới 2 tháng thường gửi PR 1.500 dòng, không mô tả, và phản ứng phòng thủ khi bị góp ý. Viết feedback SBI và kế hoạch giúp họ.

::::deep[Lời giải bài 1]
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
::::

### Bài 2: Giao một việc cho hai người khác nhau

Việc: "thêm job đối soát giao dịch thanh toán treo". Người A: 3 năm kinh nghiệm, chưa làm thanh toán. Người B: junior 1 năm, đã làm hai job định kỳ. Chọn mức hướng dẫn cho mỗi người và viết lời giao việc.

::::deep[Lời giải bài 2]
Không có mức cố định theo số năm: chọn theo năng lực với *việc này*.

- **A (mức 2, đề xuất rồi duyệt):** vững kỹ thuật nhưng thiếu kiến thức miền thanh toán. "Mục tiêu: không còn giao dịch nào ở trạng thái PENDING quá 30 phút mà không ai biết. Ràng buộc: tôn trọng rate limit của cổng, không đổi trạng thái đã SUCCESS. Em đọc bài [IPN muộn và đối soát](/posts/thanh-toan-ipn-muon-va-doi-soat), đề xuất thiết kế một trang trong 2 ngày, mình review cùng rồi em làm. Chạm tới hoàn tiền thì gọi anh."
- **B (mức 2 tới 3 cho phần job, mức 1 cho phần thanh toán):** quen job định kỳ, chưa biết thanh toán. Chia việc: B làm khung job (lịch, lock để chỉ một instance chạy, metric) ở mức 3; phần gọi API truy vấn và chuyển trạng thái làm cùng A hoặc theo checklist cụ thể.

Cả hai: hẹn check-in ngắn giữa chừng, và khi xong cho người làm trình bày lại thiết kế 10 phút trong buổi chia sẻ của team.
::::

## Ghi nhớ

- [ ] Mentoring là phần việc của senior; đo bằng tín hiệu (PR đầu tiên, câu hỏi lặp lại, bus factor).
- [ ] Onboarding: PR đầu tiên lên production trong tuần 1.
- [ ] Pairing và review: hỏi trước khi chỉ, junior cầm bàn phím, 2–3 điểm mỗi PR.
- [ ] Feedback SBI cho cả góp ý lẫn lời khen.
- [ ] Chọn mức hướng dẫn theo từng việc; giao vấn đề, không giao lời giải.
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

---

*Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.*
