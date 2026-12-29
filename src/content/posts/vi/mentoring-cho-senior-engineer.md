---
title: "Mentoring cho senior engineer: dạy người mới khi AI viết code hộ họ"
description: "Mentoring ở mức senior là nhân năng lực của team, và khi junior học cùng AI thì PR gọn không còn là tín hiệu đã hiểu: onboarding, pairing, review để dạy, feedback SBI, giao việc theo mức hướng dẫn, tài liệu dạy được, xử lý bất đồng, và quy tắc 'giải thích được' cho code AI viết."
date: 2026-11-18
area: work
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [mentoring, feedback, onboarding, delegation, behavioral-interview]
---

:::summary
```mermaid
flowchart LR
  N["Dev mới"] --> O["PR đầu trong tuần 1"]
  O --> P["Pairing, review để dạy"]
  P --> E["Giải thích được<br/>code AI viết"]
  E --> D["Giao việc: bớt dần hướng dẫn"]
  D --> W["Tự sở hữu một mảng"]
```

- Mentoring ở mức senior là **nhân năng lực team**: đo bằng việc người khác tự làm được gì, không phải bạn giải bao nhiêu ticket.
- Khi AI viết code hộ, PR gọn không còn chứng minh người viết đã hiểu; kiểm bằng "giải thích được" và debug được.
- Onboarding: chạy được ngày 1, **PR đầu tiên lên production trong tuần 1**.
- Feedback **SBI**: Situation, Behavior quan sát được, Impact, rồi hỏi góc nhìn và thống nhất bước tiếp.
- Giao **vấn đề**, không giao lời giải; bẫy số 1 là tự làm hộ vì "nhanh hơn".

**Đọc tiếp nếu:** bạn kèm junior dùng Copilot, Claude Code hay Cursor hằng ngày.
:::

::::sheet
### Vai trò mentor, coach và sponsor của senior
Mentoring là giúp cả team làm được nhiều hơn (**force multiplier**). Kết quả đo bằng những việc người khác tự làm được.

| Vai trò | Làm gì |
| --- | --- |
| Mentor | Chia sẻ "nếu là anh thì anh làm thế này" |
| Coach | Hỏi để người kia tự tìm ra cách làm |
| Sponsor | Dùng ảnh hưởng để mở cơ hội cho họ |

### Onboarding dev mới trong tháng đầu
Trong tuần đầu, người mới nên đưa được một thay đổi nhỏ lên production. Việc đó buộc họ đi qua đủ build, review, CI/CD, deploy và monitoring.

```mermaid
flowchart TD
  A["Trước ngày 1: quyền, máy, good first issue"] --> B["Ngày 1–2: chạy service trên máy"]
  B --> C["Tuần 1: PR đầu tiên, một buổi pairing"]
  C --> D["Tuần 2–4: việc nhỏ có thiết kế, shadow on-call"]
  D --> E["Người mới sửa tài liệu onboarding"]
```

### Pair programming và code review để dạy junior
Pairing truyền kiến thức ngầm (**tacit knowledge**) nhanh nhất, còn review là buổi dạy không đồng bộ. Ở cả hai, bạn hỏi trước khi chỉ.

- Với strong-style pairing, senior hướng dẫn còn junior gõ.
- Senior nói to suy nghĩ để junior học cách nghĩ.
- Mỗi PR chỉ nên có tối đa 2–3 điểm học chính.
- Lời khen cụ thể giúp người kia biết nên lặp lại gì.

### Feedback theo mô hình SBI
**SBI** gồm Situation (lúc nào), Behavior (hành vi quan sát được) và Impact (ảnh hưởng). Sau đó bạn hỏi góc nhìn của họ và thống nhất bước tiếp.

```text
S: Trong buổi deploy chiều thứ Ba,
B: em merge PR migration khi CI còn đỏ,
I: nên staging hỏng hai tiếng.
Hỏi: Lúc đó em gặp áp lực gì?
Nói "merge khi CI đỏ", không nói "em ẩu".
```

### Giao việc theo bốn mức hướng dẫn
Chọn mức theo năng lực của người đó với chính việc đó, rồi bớt dần. Bạn giao vấn đề và để họ tìm lời giải.

| Mức | Bạn nói |
| --- | --- |
| Làm theo hướng dẫn | "Làm theo các bước này" |
| Đề xuất rồi duyệt | "Đề xuất 2 phương án" |
| Làm rồi báo | "Em quyết, báo trước khi merge" |
| Tự sở hữu | "Mảng này của em" |

### Ghi nhớ
- Đo mentoring bằng thời gian tới PR đầu tiên và bus factor.
- Khi bất đồng, nhường nếu là sở thích, đưa dữ liệu nếu là nguyên tắc.
- Người gửi PR phải giải thích được từng dòng code AI viết.
- Diátaxis chia tài liệu thành tutorial, how-to, reference và explanation.
### Điểm phỏng vấn
- Onboard dev mới thế nào? → Chạy được service ngày 1, có PR lên production trong tuần 1.
- Góp ý tiêu cực thế nào? → Nói riêng, nói sớm, theo SBI và hỏi góc nhìn của họ.
- Làm sao biết mentoring hiệu quả? → Họ tự làm được việc mới, PR cần ít vòng review hơn.
### Lỗi thường gặp
- Tự làm hộ vì "nhanh hơn" khiến việc gì cũng phải chờ bạn.
- Cho người mới đọc wiki cả tuần nên không phát hiện chỗ setup hỏng.
- Thắng tranh luận bằng "vì anh là senior" khiến junior không dám nói.
::::

## 1. Junior merge code AI viết mà không giải thích được

Junior vào được 3 tháng, mỗi tuần mở 6 PR gọn gàng, test xanh, vì agent viết gần hết. 2 giờ sáng, IPN thanh toán bị gọi lại và một khách bị xác nhận đặt phòng hai lần. Người trực đúng là junior đó, và sau 3 tiếng bạn ấy vẫn không giải thích được handler mình đã merge.

## 2. Đánh giá junior qua khả năng debug và giải thích code

Mentoring là giúp người khác tiến bộ nhanh hơn so với khi họ tự học. Trước đây, viết được code chạy đúng là dấu hiệu một người đã học được. Bây giờ AI tạo ra code chạy được mà người gửi PR không cần hiểu.

Anthropic thử ngẫu nhiên với 52 kỹ sư học thư viện async Trio: nhóm dùng AI đạt 50% bài kiểm tra hiểu, nhóm tự code 67%, khoảng cách lớn nhất ở câu hỏi debug. Khi AI làm luôn phần khó, người học mất cơ hội tự tìm lỗi và tự suy nghĩ, nên mentor phải giữ lại phần đó cho họ.

| Tín hiệu | Trước khi có AI | Khi có AI |
| --- | --- | --- |
| PR gọn, test xanh | khá chắc đã hiểu | chỉ chứng minh agent viết tốt |
| Tự debug sự cố, giải thích thiết kế | đã học | **vẫn là tín hiệu tốt nhất** |

### 2.1 Chọn mức hướng dẫn theo từng việc

Chọn mức hướng dẫn theo năng lực của người đó với chính việc đó, rồi bớt dần. Cùng một người có thể tự sở hữu REST API nhưng cần làm theo từng bước với Kafka.

| Cách làm | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Tự làm hộ (rồi giải thích) | lỗi bảo mật, sự cố gấp | việc lặp lại mỗi tháng: dạy một lần rẻ hơn |
| Pairing, junior cầm bàn phím | debug khó, module mới | việc lặp lại đơn giản |
| Làm tay trước, không AI | lần đầu học transaction, concurrency, idempotency | boilerplate, mapping, dữ liệu test |
| Giao AI viết, người học giải thích | đã nắm nền, cần tốc độ | người học chưa debug được phần đó |

Khi review, mỗi PR chỉ nên có tối đa 2–3 điểm học, và bạn hỏi trước khi chỉ cách sửa. Khen trước mặt mọi người, còn góp ý thì nói riêng.

## 3. Mẫu câu feedback SBI, giao việc và review code AI viết

```text
Feedback SBI
S: Trong buổi deploy chiều thứ Ba,
B: em merge PR migration khi CI còn đỏ và chưa có approve,
I: nên staging hỏng hai tiếng và team QA phải dừng test.
Hỏi: Lúc đó em đang gặp áp lực gì?  Thống nhất: lần sau mình làm thế nào?

Giao việc (đề xuất rồi duyệt)
Kết quả: không còn giao dịch PENDING quá 30 phút mà không ai biết.
Ràng buộc: tôn trọng rate limit của cổng, không đổi trạng thái đã SUCCESS.
Khi nào hỏi: chạm tới hoàn tiền thì gọi anh.

Câu hỏi khi review code AI viết
"Xoá dòng này thì test nào đỏ?"  "IPN tới hai lần thì sao?"
```

SBI nói hành vi quan sát được, không nhận xét tính cách ("em ẩu"). Khi giao việc, bạn nói đủ kết quả cần đạt, các ràng buộc và khi nào phải hỏi lại.

::::deep[Onboarding và pairing]
| Mốc | Việc |
| --- | --- |
| Trước ngày 1 | Quyền truy cập, máy; chọn sẵn một "good first issue" |
| Ngày 1–2 | Chạy được service trên máy; đọc sơ đồ C4 mức context |
| Tuần 1 | PR đầu (sửa log, thêm test); một buổi pairing; xem một lần deploy |
| 30 / 60 / 90 ngày | 3–5 PR và tự debug trên máy / một tính năng từ ticket tới production / được hỏi đầu tiên về một module |

- Đừng onboarding bằng một tuần đọc wiki: người mới không nhớ được bao nhiêu, còn chỗ setup hỏng thì không ai phát hiện. Setup mất quá nửa ngày thì sửa tài liệu setup.
- **Strong-style pairing**: senior làm navigator, junior gõ; người có ý tưởng phải nói ra để người kia gõ. Nói to suy nghĩ ("anh đọc stack trace từ dưới lên vì…").
- 1:1 hằng tuần trong tháng đầu với ba câu cố định: kẹt ở đâu, điều gì trong team khó hiểu, muốn học gì tiếp.
::::

## 4. Dùng AI khi mentoring và kiểm tra PR có code AI viết

**Giao cho AI:** soạn nháp tài liệu onboarding từ README và runbook, tạo bài luyện debug từ sự cố cũ, đóng vai "gia sư chỉ hỏi" cho junior.

**Tự kiểm khi mentee nộp PR có code AI viết:**

- [ ] Họ giải thích được từng dòng, trả lời được "xoá dòng này thì test nào đỏ?".
- [ ] Có test cho chỗ biên: timeout, gọi trùng, null, dữ liệu sai.
- [ ] Phần nền mới học họ đã làm tay ít nhất một lần.
- [ ] Mô tả PR nói vì sao chọn cách này, không dán lời AI.

## 5. Bài tập

### Bài 1: Review PR xử lý IPN do agent viết, test xanh

Tìm lỗi, viết comment review kiểu hỏi để dạy, nêu test.

```java
@Transactional
public void onIpn(IpnRequest req) {
    verifySignature(req);
    Payment p = payments.findByTxnRef(req.txnRef()).orElseThrow();
    p.markPaid(req.amount());
    bookings.confirm(p.bookingId());
}
```

::::deep[Lời giải Bài 1]
- **Lỗi:** không idempotent. Cổng gọi lại IPN khi chưa nhận phản hồi, lần hai vẫn `markPaid` và `confirm`. Còn không so `req.amount()` với số tiền đã lưu.
- **Comment:** "Nếu cổng gửi IPN này hai lần cách nhau 5 giây thì `confirm` chạy mấy lần? Em thử viết test gọi `onIpn` hai lần cùng `txnRef` xem."
- **Test:** hai lần cùng `txnRef`, `confirm` chạy đúng một lần; số tiền lệch bị từ chối. Sửa: chỉ `PENDING` mới sang `PAID`, hoặc unique trên bản ghi xử lý IPN.
- **Mentoring:** đây là việc nền, nên junior tự viết bản sửa sau khi giải thích luồng IPN trên giấy.
::::

### Bài 2: Đánh giá mentee qua số PR, vòng review và on-call

Sau 8 tuần: 31 PR đã merge (team trung bình 12), vòng review mỗi PR tăng từ 1,5 lên 3, hai lần on-call phải escalate, 1:1 gần đây họ nói "em ổn". Chẩn đoán và kế hoạch 2 tuần.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** output cao, hiểu biết thấp. Vòng review tăng và escalate cho thấy họ không sửa, không debug được thứ mình gửi. "Em ổn" là tín hiệu thiếu an toàn để hỏi.
- **2 tuần:** một buổi SBI riêng về số liệu, không về tính cách, rồi hỏi họ kẹt ở đâu. Hai buổi strong-style pairing trên chính các sự cố đó. PR tới kèm 3 câu: vì sao chọn cách này, test nào chứng minh, lỗi thì nhìn log nào.
- **Đo lại:** số vòng review và một lần shadow on-call.
::::

## Tóm tắt

- Mentoring là phần việc của senior; đo bằng việc người khác tự làm được gì.
- PR gọn không chứng minh đã hiểu; tự debug được mới là tín hiệu.
- PR đầu tiên lên production trong tuần 1.
- Feedback SBI: hành vi quan sát được, tác động, rồi hỏi.
- Chọn mức hướng dẫn theo từng việc; giao vấn đề, đừng tự làm hộ.

Đọc thêm: [Code review hiệu quả](/posts/code-review-hieu-qua).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| mentee | /menˈtiː/ | người được mentor | "My mentee shipped her first feature end to end in week six." |
| force multiplier | /fɔːs ˈmʌltɪplaɪə/ | người nhân năng lực của team | "As a senior, I try to be a force multiplier, not the hero." |
| onboarding | /ˈɒnbɔːdɪŋ/ | giúp người mới làm quen với công việc và team | "Our onboarding goal is a production PR in the first week." |
| pair programming | /peə ˈprəʊɡræmɪŋ/ | hai người cùng code | "In pairing sessions, the junior always drives." |
| actionable feedback | /ˈækʃənəbəl ˈfiːdbæk/ | feedback làm theo được | "I keep feedback specific and actionable, using SBI." |
| delegate | /ˈdelɪɡeɪt/ | giao việc | "I delegate the problem, not the solution." |
| ownership | /ˈəʊnəʃɪp/ | tinh thần sở hữu, chịu trách nhiệm | "He took ownership of the reconciliation job." |
| psychological safety | /ˌsaɪkəˈlɒdʒɪkəl ˈseɪfti/ | an toàn để hỏi và sai | "Psychological safety means juniors ask before they guess." |
| disagree and commit | /ˌdɪsəˈɡriː ənd kəˈmɪt/ | không đồng ý nhưng vẫn cùng làm | "I disagreed, but once we decided, I committed fully." |
| bus factor | /bʌs ˈfæktə/ | số người nghỉ thì dự án phải dừng | "Pairing raised our bus factor on the payment module." |
| brown bag session | /braʊn bæɡ ˈseʃən/ | buổi chia sẻ giờ trưa | "I run a monthly brown bag on incidents we've had." |
