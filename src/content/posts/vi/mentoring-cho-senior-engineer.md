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

Ở mức senior, giá trị của bạn không chỉ là code mình viết mà là team làm được nhiều hơn nhờ bạn. Bài này gom các việc cụ thể của mentoring: onboarding, pairing, review, feedback, giao việc, chia sẻ kiến thức, cùng mẫu dùng ngay và câu trả lời mẫu cho câu hỏi "kể về một lần bạn mentor ai đó".

:::summary
- Mentoring ở mức senior = **nhân năng lực team** (multiplier): đo bằng việc người khác tự làm được gì, không phải bạn giải được bao nhiêu ticket.
- Onboarding tốt: môi trường chạy được ngày 1, **PR đầu tiên lên production trong tuần 1**, có buddy và kế hoạch 30-60-90.
- Feedback theo **SBI**: Situation (lúc nào), Behavior (làm gì, quan sát được), Impact (ảnh hưởng ra sao), rồi hỏi và thống nhất bước tiếp.
- Giao việc theo mức hướng dẫn: người mới cần bước cụ thể, người vững chỉ cần mục tiêu và ràng buộc. Giao **vấn đề**, không giao lời giải.
- Review và pairing là kênh dạy chính: hỏi trước khi chỉ, giải thích vì sao, để junior cầm bàn phím.
- Bẫy số 1: tự làm hộ vì "nhanh hơn". Nhanh hôm nay, nhưng bạn thành nút cổ chai mãi mãi.

**Hình dung:** mentor như người dạy bơi: đứng gần để đỡ khi cần, nhưng mục tiêu là ngày học viên tự bơi mà không cần bạn ở hồ.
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

**Ý chính:** mentoring là giúp người khác lớn lên nhanh hơn họ tự lớn, để team không phụ thuộc vào một người. Senior được kỳ vọng làm việc này như một phần của công việc, không phải việc tình nguyện thêm.

| Vai trò | Làm gì | Ví dụ |
| --- | --- | --- |
| Mentor | Chia sẻ kinh nghiệm, trả lời "nếu là anh thì làm sao" | Gợi ý cách chia một PR lớn |
| Coach | Hỏi để người kia tự tìm ra | "Em nghĩ cách nào test được case này?" |
| Sponsor | Dùng ảnh hưởng của mình để mở cơ hội | Đề cử junior trình bày thiết kế trước team |
| Manager | Đánh giá, lương, phân công chính thức | Senior IC thường không làm phần này |

Senior giỏi chuyển qua lại giữa mentor và coach tuỳ tình huống: sự cố production thì chỉ thẳng, việc không gấp thì hỏi để người kia tự nghĩ.

Đo bằng tín hiệu, không bằng cảm giác: thời gian tới PR đầu tiên của người mới, câu hỏi lặp lại giảm, junior tự review PR người khác, số module có từ hai người hiểu (bus factor).

## 2. Onboarding một dev mới

**Ý chính:** mục tiêu tuần đầu là **ship một thay đổi nhỏ lên production**, vì nó buộc người mới đi qua toàn bộ quy trình: build, test, review, CI/CD, deploy, monitoring.

- **Trước ngày 1:** quyền truy cập, máy, tài khoản; một issue "good first issue" đã chọn sẵn.
- **Ngày 1–2:** chạy được service trên máy (nếu mất quá nửa ngày, sửa tài liệu setup chứ không chỉ sửa máy người mới); đọc sơ đồ C4 mức context và container.
- **Tuần 1:** PR đầu tiên (sửa log, thêm test, đổi cấu hình nhỏ); một buổi pairing; ngồi xem một lần deploy.
- **Tuần 2–4:** một việc nhỏ có thiết kế (thêm một endpoint đủ test); trực on-call cùng người khác (shadow).
- **Người mới sửa tài liệu onboarding:** họ là người duy nhất nhìn tài liệu bằng mắt người mới.

::::deep[Mẫu kế hoạch 30-60-90 ngày cho backend dev]
| Mốc | Mục tiêu | Tín hiệu đã đạt |
| --- | --- | --- |
| 30 ngày | Hiểu luồng chính và quy trình | Đã ship 3–5 PR; tự chạy và debug service trên máy; giải thích được luồng đặt chỗ qua sơ đồ |
| 60 ngày | Làm tính năng nhỏ độc lập | Một tính năng từ ticket tới production, có test và metric; đã review PR của người khác |
| 90 ngày | Sở hữu một mảng nhỏ | Là người được hỏi đầu tiên về một module; trực on-call có người backup; đề xuất một cải tiến |

Mỗi tuần 1:1 30 phút trong tháng đầu, sau đó hai tuần một lần. Ba câu hỏi cố định: tuần này kẹt ở đâu? điều gì trong team khó hiểu? em muốn học gì tiếp?
::::

:::pitfall[Onboarding bằng một tuần đọc tài liệu]
Đọc wiki cả tuần không giữ lại được bao nhiêu và không lộ ra chỗ setup hỏng. Cho người mới làm việc thật ngay, đọc tài liệu theo nhu cầu của việc đó.
:::

## 3. Pairing

**Ý chính:** pairing là cách truyền kiến thức ngầm (phím tắt, cách debug, cách đọc log) nhanh nhất. Quy tắc quan trọng: người học cầm bàn phím.

- **Driver/navigator:** driver gõ, navigator nghĩ hướng và để ý lỗi; đổi vai mỗi 25–30 phút.
- **Strong-style** (Llewellyn Falco): "ý tưởng đi từ đầu bạn vào máy phải qua tay người khác". Senior làm navigator, junior gõ, nhờ vậy junior không chỉ ngồi xem.
- **Khi nào nên pair:** debug khó, phần code nhiều ngữ cảnh, người mới vào module, thiết kế cần bàn. Không cần pair cho việc lặp lại đơn giản.
- **Nói to suy nghĩ:** "anh đọc stack trace từ dưới lên vì…" dạy được cách nghĩ, không chỉ kết quả.

## 4. Code review như dạy học

**Ý chính:** review với người mới là buổi dạy không đồng bộ: giải thích vì sao, hỏi trước khi chỉ, và chọn vài điểm quan trọng nhất thay vì ba mươi comment. Cách viết comment và nhãn ở bài [code review hiệu quả](/posts/code-review-hieu-qua).

- **Hỏi:** "Nếu hai request cùng tới thì dòng này chạy thế nào?" giúp người kia tự thấy race condition.
- **Giải thích vì sao và dẫn nguồn:** link tới tài liệu hay bài viết, không chỉ "đổi thành X".
- **Ưu tiên:** tối đa 2–3 điểm học chính mỗi PR; phần còn lại gắn NIT hoặc để linter lo.
- **Khen cụ thể:** "test cho case hết hạn giữ chỗ rất tốt" dạy được điều cần lặp lại.
- **PR lớn hoặc lặp lại lỗi:** chuyển sang gọi 15 phút, đừng cãi qua comment (xem [xử lý bất đồng khi review](/posts/code-review-bat-dong-va-review-mau)).

:::tradeoff[Viết lại code hộ hay để junior tự sửa]
Đẩy commit sửa hộ thì PR merge nhanh hơn, nhưng junior không học gì và lần sau lặp lại. Để junior tự sửa tốn thêm một vòng review. Với lỗi bảo mật hoặc sự cố gấp, sửa hộ rồi giải thích; còn lại, để họ tự sửa.
:::

## 5. Feedback theo mô hình SBI

**Ý chính:** SBI (Situation – Behavior – Impact, của Center for Creative Leadership) tách sự kiện khỏi phán xét: nói lúc nào, việc cụ thể đã làm, và ảnh hưởng của nó, rồi hỏi góc nhìn của người kia.

Mẫu:

> **S:** Trong buổi deploy chiều thứ Ba,
> **B:** em merge PR migration khi CI còn đỏ và chưa có approve,
> **I:** nên staging hỏng hai tiếng và team QA phải dừng test.
> **Hỏi:** Lúc đó em đang gặp áp lực gì? **Thống nhất:** lần sau mình làm thế nào?

| Nên | Tránh |
| --- | --- |
| Hành vi quan sát được: "merge khi CI đỏ" | Nhận xét tính cách: "em ẩu" |
| Sớm, trong 1–2 ngày | Để dồn tới buổi đánh giá cuối kỳ |
| Riêng tư khi góp ý, công khai khi khen | Góp ý trước cả team |
| Khen cũng theo SBI, cụ thể | "Làm tốt lắm" chung chung |

:::til[SBI dùng cho cả lời khen]
"Trong sự cố hôm qua (S), em viết timeline vào channel mỗi 15 phút (B), nên mọi người không phải hỏi lại và PM báo được khách hàng đúng giờ (I)." Khen cụ thể cho người kia biết chính xác nên lặp lại hành vi nào.
:::

## 6. Giao việc và nuôi ownership

**Ý chính:** chọn mức hướng dẫn theo năng lực của người đó *với chính việc đó*, rồi bớt dần. Giao vấn đề ("giảm thời gian timeout của IPN") chứ không giao lời giải ("thêm cái index này").

| Mức | Bạn nói | Hợp khi |
| --- | --- | --- |
| 1. Làm theo hướng dẫn | "Làm theo các bước này, xong báo anh" | Việc mới hoàn toàn, rủi ro cao |
| 2. Đề xuất rồi duyệt | "Em nghiên cứu và đề xuất 2 phương án, mình chọn cùng" | Đã có nền, còn thiếu kinh nghiệm |
| 3. Làm rồi báo | "Em quyết, báo anh trước khi merge" | Đã làm việc tương tự |
| 4. Tự sở hữu | "Mảng này của em, cần gì thì hỏi" | Đã chứng minh qua nhiều lần |

Giống mô hình situational leadership (Hersey và Blanchard): cùng một người có thể ở mức 4 với REST API nhưng mức 1 với Kafka. Khi giao, nói rõ ba điều: **kết quả cần đạt**, **ràng buộc** (deadline, không đổi schema bảng X), và **khi nào phải hỏi** ("nếu chạm tới code thanh toán thì gọi anh").

Để người khác sai một cách an toàn: cho thất bại xảy ra ở staging, sau feature flag, hoặc trong thiết kế trên giấy, không phải trên dữ liệu khách hàng.

:::pitfall[Tự làm vì nhanh hơn]
Một việc tự làm mất 1 giờ, dạy người khác mất 3 giờ. Nhưng việc đó lặp lại mỗi tháng thì sau vài lần, dạy đã rẻ hơn, và bạn được giải phóng cho việc khó hơn. Senior luôn tự làm mọi thứ là senior đang làm team chậm lại.
:::

## 7. Tech talk và chia sẻ kiến thức

**Ý chính:** chia sẻ kiến thức nên đều đặn và nhỏ, gắn với việc thật của team. Một buổi 20 phút về một sự cố tuần trước có ích hơn một bài giảng một giờ về lý thuyết.

- **Hình thức:** lightning talk 10 phút, brown bag (vừa ăn trưa vừa nghe), demo cuối sprint, đọc chung một postmortem, review chung một RFC.
- **Khung 20 phút:** vấn đề (vì sao người nghe cần quan tâm) → một ví dụ thật của team → ý chính (tối đa 3) → điều làm khác từ thứ Hai → hỏi đáp.
- **Mời junior trình bày:** chuẩn bị cùng họ một lần; dạy lại là cách học sâu nhất.
- **Ghi lại:** slide và recording vào wiki, link từ tài liệu onboarding.

## 8. Viết tài liệu dạy được

**Ý chính:** tài liệu tốt trả lời đúng loại câu hỏi người đọc đang có. Khung Diátaxis (Daniele Procida) chia bốn loại: tutorial (học), how-to (làm một việc), reference (tra cứu), explanation (hiểu vì sao).

| Loại | Người đọc cần | Ví dụ trong backend |
| --- | --- | --- |
| Tutorial | Học bằng cách làm, có người dẫn | "Chạy booking service và đặt vé đầu tiên trên máy" |
| How-to | Làm xong một việc cụ thể | "Cách thêm một cổng thanh toán mới" |
| Reference | Tra cứu chính xác | API spec, bảng cấu hình, mã lỗi |
| Explanation | Hiểu vì sao | [Sơ đồ C4 và arc42](/posts/tai-lieu-kien-truc-c4-arc42-adr), [ADR](/posts/adr-va-quality-requirement) |

Lỗi hay gặp là trộn bốn loại vào một trang dài. Tách ra, đặt cạnh code (docs-as-code), để người mới sửa khi thấy sai.

## 9. Xử lý bất đồng

**Ý chính:** tách khẩu vị khỏi nguyên tắc. Khẩu vị thì nhường người làm; nguyên tắc (đúng đắn, bảo mật, vận hành) thì đưa dữ liệu, thử nghiệm nhỏ, hoặc nhờ người thứ ba, và khi đã quyết thì cùng làm (disagree and commit).

- **Với junior:** hỏi lý do của họ trước. Đôi khi họ đúng; nếu bạn sai, nói thẳng, đó cũng là bài học cho họ.
- **Với người cùng cấp:** viết hai phương án ra giấy với tiêu chí đánh giá chung (xem [phân tích trade-off](/posts/phan-tich-trade-off-nhu-senior)), hoặc làm spike để đo.
- **Ghi lại quyết định** bằng ADR để không phải cãi lại sau sáu tháng.
- **Không thắng bằng chức danh:** "vì anh là senior" dạy junior im lặng, không dạy họ suy nghĩ.

## 10. Mentoring khi có AI coding agent

**Ý chính:** AI làm code ra nhanh hơn nhưng có thể làm người mới học chậm đi, vì họ bỏ qua bước vật lộn để hiểu. Vai trò mentor chuyển từ "chỉ cách viết" sang "dạy cách kiểm chứng và giải thích".

- **Quy tắc giải thích được:** người gửi PR phải giải thích từng dòng, dù AI viết. Hỏi "nếu xoá dòng này thì test nào đỏ?".
- **Học nền trước:** với việc học lần đầu (transaction, concurrency), làm tay một lần rồi mới dùng AI tăng tốc.
- **Dạy cách giao việc cho AI:** viết yêu cầu rõ, project rules, test làm trọng tài (xem [làm việc với AI coding agent](/posts/lam-viec-voi-ai-coding-agent-cho-backend)).
- **Review khác đi:** code AI thường trông gọn nhưng sai ở biên (timeout, idempotency, null). Dạy junior soi đúng những chỗ đó.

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

- Giải thích được vì sao mentoring là phần việc của senior và đo hiệu quả bằng tín hiệu nào.
- Lập được kế hoạch onboarding với PR đầu tiên trong tuần 1.
- Viết được feedback SBI cho cả góp ý lẫn lời khen.
- Chọn được mức hướng dẫn theo năng lực với từng việc, và giao vấn đề thay vì lời giải.
- Trả lời được câu hỏi hành vi về mentoring bằng STAR với kết quả đo được.

## Câu hỏi phỏng vấn

Các câu trả lời hành vi dưới đây là **mẫu**: thay bằng chuyện thật của bạn, giữ khung STAR (Situation, Task, Action, Result) và kết quả đo được.

### Mid

:::interview[Bạn onboard một dev mới vào team như thế nào?]{level=mid}
**Môi trường chạy được trong ngày đầu, một PR nhỏ lên production trong tuần đầu, một buddy, và kế hoạch 30-60-90 ngày với tín hiệu rõ ràng.**

PR đầu tiên buộc người mới đi qua build, review, CI/CD và deploy, lộ ra mọi chỗ tài liệu sai. Mình 1:1 hằng tuần tháng đầu và nhờ người mới sửa tài liệu onboarding.
:::

:::interview[Bạn góp ý tiêu cực cho đồng nghiệp thế nào?]{level=mid}
**Riêng tư, sớm, theo SBI: tình huống, hành vi quan sát được, ảnh hưởng, rồi hỏi góc nhìn của họ và thống nhất bước tiếp.**

Mình nói về hành vi ("merge khi CI đỏ"), không nói về tính cách ("ẩu"). Sau đó hẹn xem lại sau một hai tuần để thấy thay đổi.
:::

### Senior

:::interview[Kể về một lần bạn mentor một người và giúp họ tiến bộ.]{level=senior}
**Câu trả lời mẫu: một junior mất nhiều tuần cho mỗi tính năng; sau ba tháng pairing và giao việc có lộ trình, họ tự làm một tính năng từ thiết kế tới production.**

- **S:** team có một junior 8 tháng kinh nghiệm, PR thường bị trả lại 3–4 vòng, tính năng nhỏ mất 2–3 tuần.
- **T:** mình được nhờ giúp bạn ấy làm độc lập trong một quý.
- **A:** mình tìm nguyên nhân trước: bạn ấy không biết chia việc và ngại hỏi. Mình pairing hai buổi mỗi tuần theo kiểu bạn ấy gõ; giao việc ở mức "đề xuất rồi duyệt" và hạ dần xuống "làm rồi báo"; review với tối đa 3 điểm học mỗi PR; 1:1 hằng tuần với feedback SBI.
- **R:** sau ba tháng, số vòng review trung bình còn khoảng 1, bạn ấy tự dẫn tính năng đối soát thanh toán và trình bày thiết kế trước team. Mình học được rằng cần hỏi "em kẹt ở đâu" trước khi đưa lời giải.
:::

:::interview[Kể về một lần mentoring không hiệu quả. Bạn đã làm gì?]{level=senior}
**Câu trả lời mẫu: mình nhận ra cách mình đang dùng không hợp với người đó, đổi cách, và khi vẫn không được thì minh bạch với manager.**

- **S:** một dev mới liên tục trễ hạn dù mình pairing nhiều.
- **T:** tìm ra vì sao và quyết định bước tiếp.
- **A:** qua 1:1 mình biết bạn ấy cần thời gian tự đọc trước, còn pairing liên tục làm bạn ấy căng thẳng. Mình chuyển sang giao việc kèm tài liệu đọc trước và check-in ngắn. Mình cũng báo manager tình hình với dữ liệu cụ thể, không phán xét.
- **R:** tốc độ cải thiện ở việc backend thuần; phần hạ tầng vẫn chậm nên team chuyển bạn ấy sang mảng hợp hơn. Bài học: hỏi người đó học kiểu nào trước khi chọn cách mentor.
:::

:::interview[Khi bạn và một junior bất đồng về cách thiết kế, bạn xử lý thế nào?]{level=senior}
**Mình hỏi lý do của họ trước, tách khẩu vị khỏi nguyên tắc, và nếu là khẩu vị thì để họ làm theo cách của họ.**

Nếu chạm nguyên tắc (đúng đắn, bảo mật, vận hành), mình đưa ra kịch bản lỗi cụ thể hoặc cùng viết một test để chứng minh, thay vì dùng chức danh. Quyết định quan trọng được ghi vào ADR.
:::

:::interview[Một junior gửi PR do AI viết mà họ không giải thích được. Bạn làm gì?]{level=senior}
**Mình không merge, và biến nó thành buổi dạy: hỏi họ giải thích từng phần, cùng chạy test, và thống nhất quy tắc "giải thích được từng dòng thì mới gửi PR".**

Mình không cấm AI, vì nó là công cụ thật của nghề. Mình dạy họ dùng AI sau khi hiểu nền, viết test trước để AI không tự chấm bài mình, và soi những chỗ AI hay sai: timeout, idempotency, transaction.
:::

:::interview[Làm sao bạn biết mentoring của mình có hiệu quả?]{level=senior}
**Nhìn tín hiệu ở người được mentor và ở team: họ tự làm được việc gì mới, số vòng review giảm, họ bắt đầu review và giúp người khác, và bus factor của các module tăng.**

Mình cũng hỏi trực tiếp trong 1:1 điều gì giúp được và điều gì không, rồi điều chỉnh. Mục tiêu cuối là team không cần mình cho những việc trước đây chỉ mình làm được.
:::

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
