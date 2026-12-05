---
title: "Mentoring cho senior engineer: dạy người mới khi AI viết code hộ họ"
description: "Mentoring ở mức senior là nhân năng lực của team, và khi junior học cùng AI thì PR gọn không còn là tín hiệu đã hiểu: onboarding, pairing, review để dạy, feedback SBI, giao việc theo mức hướng dẫn, tài liệu dạy được, xử lý bất đồng, và quy tắc 'giải thích được' cho code AI viết."
date: 2026-11-18
area: devops-tooling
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

## 1. Vấn đề

Junior vào được 3 tháng, mỗi tuần mở 6 PR gọn gàng, test xanh, vì agent viết gần hết. 2 giờ sáng, IPN thanh toán bị gọi lại và một khách bị xác nhận đặt phòng hai lần. Người trực là junior đó: 3 tiếng không giải thích được handler mình đã merge.

## 2. Ý chính

Mentoring là giúp người khác **lớn nhanh hơn họ tự lớn**. Trước đây code chạy được là tín hiệu đã học; nay AI tạo ra code chạy được mà người viết không cần hiểu.

Anthropic thử ngẫu nhiên với 52 kỹ sư học thư viện async Trio: nhóm dùng AI đạt 50% bài kiểm tra hiểu, nhóm tự code 67%, khoảng cách lớn nhất ở câu hỏi debug. Vấn đề không phải công cụ mà là **ai làm phần vật lộn**.

| Tín hiệu | Trước khi có AI | Khi có AI |
| --- | --- | --- |
| PR gọn, test xanh | khá chắc đã hiểu | chỉ chứng minh agent viết tốt |
| Tự debug sự cố, giải thích thiết kế | đã học | **vẫn là tín hiệu tốt nhất** |

### 2.1 Hướng dẫn tới mức nào?

Chọn theo năng lực của người đó **với chính việc đó**, rồi bớt dần. Cùng một người có thể tự sở hữu REST API nhưng cần làm theo từng bước với Kafka.

| Cách làm | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Tự làm hộ (rồi giải thích) | lỗi bảo mật, sự cố gấp | việc lặp lại mỗi tháng: dạy một lần rẻ hơn |
| Pairing, junior cầm bàn phím | debug khó, module mới | việc lặp lại đơn giản |
| Làm tay trước, không AI | lần đầu học transaction, concurrency, idempotency | boilerplate, mapping, dữ liệu test |
| Giao AI viết, người học giải thích | đã nắm nền, cần tốc độ | người học chưa debug được phần đó |

Ở review, tối đa 2–3 điểm học mỗi PR, **hỏi trước khi chỉ**. Khen công khai, góp ý riêng.

## 3. Áp dụng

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

SBI nói hành vi quan sát được, không nhận xét tính cách ("em ẩu"). Lời giao việc có **kết quả**, **ràng buộc**, **khi nào phải hỏi**.

::::deep[Onboarding và pairing]
| Mốc | Việc |
| --- | --- |
| Trước ngày 1 | Quyền truy cập, máy; chọn sẵn một "good first issue" |
| Ngày 1–2 | Chạy được service trên máy; đọc sơ đồ C4 mức context |
| Tuần 1 | PR đầu (sửa log, thêm test); một buổi pairing; xem một lần deploy |
| 30 / 60 / 90 ngày | 3–5 PR và tự debug trên máy / một tính năng từ ticket tới production / được hỏi đầu tiên về một module |

- Đừng onboarding bằng một tuần đọc wiki: không nhớ được bao nhiêu và không lộ chỗ setup hỏng. Setup mất quá nửa ngày thì sửa tài liệu setup.
- **Strong-style pairing**: senior làm navigator, junior gõ; ý tưởng phải qua tay người khác vào máy. Nói to suy nghĩ ("anh đọc stack trace từ dưới lên vì…").
- 1:1 hằng tuần trong tháng đầu với ba câu cố định: kẹt ở đâu, điều gì trong team khó hiểu, muốn học gì tiếp.
::::

## 4. Làm việc với AI

**Giao cho AI:** soạn nháp tài liệu onboarding từ README và runbook, tạo bài luyện debug từ sự cố cũ, đóng vai "gia sư chỉ hỏi" cho junior.

**Tự kiểm khi mentee nộp PR có code AI viết:**

- [ ] Họ giải thích được từng dòng, trả lời được "xoá dòng này thì test nào đỏ?".
- [ ] Có test cho chỗ biên: timeout, gọi trùng, null, dữ liệu sai.
- [ ] Phần nền mới học họ đã làm tay ít nhất một lần.
- [ ] Mô tả PR nói vì sao chọn cách này, không dán lời AI.

## 5. Bài tập

### Bài 1: Review PR "agent viết, test xanh"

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

### Bài 2: Đọc tín hiệu của một mentee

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
| onboarding | /ˈɒnbɔːdɪŋ/ | đưa người mới vào guồng | "Our onboarding goal is a production PR in the first week." |
| pair programming | /peə ˈprəʊɡræmɪŋ/ | hai người cùng code | "In pairing sessions, the junior always drives." |
| actionable feedback | /ˈækʃənəbəl ˈfiːdbæk/ | feedback làm theo được | "I keep feedback specific and actionable, using SBI." |
| delegate | /ˈdelɪɡeɪt/ | giao việc | "I delegate the problem, not the solution." |
| ownership | /ˈəʊnəʃɪp/ | tinh thần sở hữu, chịu trách nhiệm | "He took ownership of the reconciliation job." |
| psychological safety | /ˌsaɪkəˈlɒdʒɪkəl ˈseɪfti/ | an toàn để hỏi và sai | "Psychological safety means juniors ask before they guess." |
| disagree and commit | /ˌdɪsəˈɡriː ənd kəˈmɪt/ | không đồng ý nhưng vẫn cùng làm | "I disagreed, but once we decided, I committed fully." |
| bus factor | /bʌs ˈfæktə/ | số người mất đi thì dự án đứng | "Pairing raised our bus factor on the payment module." |
| brown bag session | /braʊn bæɡ ˈseʃən/ | buổi chia sẻ giờ trưa | "I run a monthly brown bag on incidents we've had." |
