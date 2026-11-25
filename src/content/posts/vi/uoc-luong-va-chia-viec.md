---
title: "Ước lượng và chia việc: khoảng tin cậy, PERT, spike và cách thương lượng phạm vi"
description: "Vì sao ước lượng phần mềm hay trượt, chia việc theo vertical slice và walking skeleton, báo khoảng thay vì một con số, PERT, reference class, story point hay ngày công, spike, buffer và thương lượng phạm vi, kèm ví dụ tích hợp VNPay."
date: 2026-11-18
area: devops-tooling
level: senior
kind: practice
series: backend-advanced
tags: [estimation, planning, pert, story-points, scope-negotiation]
---

"Bao lâu thì xong?" là câu senior bị hỏi nhiều nhất, và trả lời bằng một con số đơn lẻ là cách nhanh nhất để mất uy tín. Bài này đi từ chia việc tới báo con số, với ví dụ "thêm thanh toán VNPay vào booking service". Ước lượng năng lực hệ thống nằm ở [back-of-the-envelope](/posts/uoc-luong-back-of-the-envelope).

:::summary
- Ước lượng là **dự báo có độ bất định**: báo khoảng kèm độ tin cậy, "6–9 ngày, 80% xong trước ngày 9".
- Chia theo **vertical slice**, bắt đầu bằng **walking skeleton**; việc nào > 3 ngày thì chia tiếp.
- PERT: E = (O + 4M + P) / 6, σ ≈ (P − O) / 6; cộng σ theo căn bậc hai chỉ đúng khi độc lập.
- Điều chưa biết thì **không ước lượng, mà timebox một spike**.
- Ngày công khác ngày lịch: nhân focus factor, cộng thời gian chờ review và bên thứ ba.
- Bẫy số 1: mặc cả con số thay vì mặc cả phạm vi; deadline cố định thì cắt scope.

**Hình dung:** "70% có mưa chiều mai" hữu ích hơn "mai mưa lúc 15:00", và bản tin cập nhật mỗi ngày.
:::

```mermaid
flowchart LR
  R[Yêu cầu] --> S[Chia vertical slice]
  S --> U{Còn điều chưa biết?}
  U -->|có| K[Spike có timebox]
  K --> S
  U -->|không| T["Three-point: O, M, P"]
  T --> E["Khoảng + độ tin cậy"]
  E --> C[Báo con số và rủi ro]
  C --> N{Vượt deadline?}
  N -->|có| P[Cắt scope]
  N -->|không| W[Làm và theo dõi]
  W -->|lệch| E
```

::::sheet
### Vì sao ước lượng hay trượt
Ước lượng là **dự báo có độ bất định**, không phải lời hứa. Trượt hiếm khi vì dev tính kém, mà vì chia chưa đủ nhỏ và con người lạc quan.

| Nguyên nhân | Cách chữa |
| --- | --- |
| Tưởng kịch bản suôn sẻ | Ước lượng thêm P, so với lịch sử |
| Quên test, review, deploy | Checklist definition of done |
| Việc "5 ngày" một khối | Chia tới khi ≤ 2–3 ngày |
| 5 ngày công = 5 ngày lịch | Nhân focus factor 50–70% |

### Vertical slice và walking skeleton
Chia theo **lát dọc**: mỗi việc chạy được từ API tới DB. Bắt đầu bằng **walking skeleton**: bản nhỏ nhất chạy end-to-end, deploy được.

```mermaid
flowchart TD
  F["Tính năng"] --> A["Walking skeleton"]
  A --> B["Luồng chính"]
  B --> C["Nhánh lỗi"]
  C --> D["Vận hành: alert, runbook"]
```

### Khoảng tin cậy và PERT
Báo **khoảng kèm độ tin cậy**: "6–9 ngày, 80% xong trước ngày 9". Mỗi việc ước lượng ba điểm O, M, P.

```text
E = (O + 4M + P) / 6
σ ≈ (P − O) / 6
O=1, M=2, P=6 → E = 2,5 > M
Tổng σ = √(Σσ²), chỉ đúng khi độc lập
```

### Điều chưa biết và buffer
Điều chưa biết thì **không ước lượng, mà timebox một spike**: khảo sát cố định thời gian, đầu ra là kiến thức. Rủi ro gom vào một buffer chung.

- Spike 1 ngày: chạy sandbox, ký thử một giao dịch
- Hết timebox thì dừng, báo, ước lượng lại
- Đệm từng việc bị Parkinson's law ăn mất
- Story point dùng trong team, nói ngày với stakeholder

### Thương lượng phạm vi
Không vừa deadline thì đưa **menu** về phạm vi hoặc nguồn lực, đừng tự hạ con số hay "cố gắng hơn".

| Lựa chọn | Đổi lại |
| --- | --- |
| Cắt scope, làm sau | Đảo ngược được |
| Thêm người | Brooks's law: thường trễ hơn |
| Lùi ngày | Ảnh hưởng kế hoạch khác |
| Cắt chất lượng | Nợ tích lại, trả bằng sự cố |

### Ghi nhớ
- Mỗi việc 0,5–3 ngày; lớn hơn là còn giấu việc con.
- Đếm lát đã chạy trên staging, không đếm "% code".
- Lệch quá 50% thì ước lượng lại và báo ngay.
- Ghi thực tế/ước lượng vào lớp tham chiếu cho lần sau.
### Điểm phỏng vấn
- PM muốn con số chắc chắn? → Khoảng, giả định, rủi ro, ngày cập nhật.
- Quá nhiều điều chưa biết? → Spike có timebox rồi mới ước lượng.
- Hạn chế của PERT khi cộng? → Rủi ro dính nhau, √(Σσ²) đánh giá thấp.
### Lỗi thường gặp
- Mặc cả con số thay vì mặc cả phạm vi.
- Ước lượng chỉ phần gõ code.
- Dùng velocity để so sánh hai team.
::::

## 1. Vì sao ước lượng hay trượt

**Ý chính:** việc chưa chia đủ nhỏ, việc "vô hình" bị quên, và con người vốn lạc quan.

| Nguyên nhân | Cách chữa |
| --- | --- |
| Planning fallacy: tưởng suôn sẻ | Ước lượng thêm P, so với lịch sử |
| Quên review, test, migration, deploy | Checklist "definition of done" |
| Một việc "tích hợp thanh toán: 5 ngày" | Chia tới khi mỗi việc ≤ 2–3 ngày |
| Neo (anchoring) vào con số của sếp | Tự ước lượng trước |
| 5 ngày công = 5 ngày lịch | Nhân focus factor (thường 50–70%) |

:::pitfall[Ước lượng chỉ phần code]
Quên test, review, migration, cấu hình, deploy và theo dõi; dùng definition of done làm checklist.
:::

::::deep[Cone of uncertainty và các biểu hiện]
- Cone of uncertainty (nón bất định, Boehm và McConnell): lúc mới có ý tưởng, sai số có thể từ 0,25× tới 4×. Khoảng chỉ hẹp khi chủ động giảm bất định: làm rõ yêu cầu, spike, skeleton.
- Planning fallacy là ngộ nhận lập kế hoạch, biểu hiện điển hình: "Code 2 ngày là xong". Neo: sếp nói "chắc 1 tuần nhỉ?" trước khi bạn tính.
- Nhầm effort với duration; focus factor 50–70% là ước lượng.
::::

## 2. Chia việc: vertical slice và walking skeleton

**Ý chính:** mỗi lát là một hành vi chạy được qua mọi tầng; chia theo tầng thì tới cuối mới biết các tầng có khớp không.

| Khái niệm | Nghĩa |
| --- | --- |
| Walking skeleton | Bản nhỏ nhất chạy end-to-end, deploy được; kéo rủi ro tích hợp về đầu |
| Vertical slice | "Tạo URL thanh toán" (API + ký + lưu attempt); không phải "viết toàn bộ entity" |
| Kích thước | 0,5–3 ngày; lớn hơn là còn giấu việc con |
| Ba loại việc | Đã biết (ước lượng), chưa biết (spike), phụ thuộc ngoài (theo dõi riêng) |

```mermaid
flowchart TB
  F[Tính năng] --> A["Lát 1: walking skeleton"]
  F --> B["Lát 2: luồng chính"]
  F --> C["Lát 3: nhánh lỗi"]
  F --> D["Lát 4: vận hành"]
  A --> A1["API giả + DB + deploy staging"]
  B --> B1["Đủ một hành vi end-to-end"]
  C --> C1["Timeout, gọi lại, dữ liệu sai"]
  D --> D1["Alert, đối soát, runbook"]
```

:::tradeoff[Chia theo tầng hay theo lát dọc]
Chia theo tầng dễ giao song song nhưng lỗi tích hợp lộ muộn nhất. Lát dọc chứng minh tiến độ thật, dừng ở lát nào cũng ship được.
:::

::::deep[Nguồn gốc và chi phí của lát dọc]
- Walking skeleton (khung xương biết đi) là thuật ngữ của Alistair Cockburn.
- Chia theo tầng: một người DB, một người API; giá trị chỉ có khi mọi tầng xong.
- Lát dọc đôi khi làm hai người đụng cùng file.
::::

## 3. Khoảng tin cậy thay vì một con số

**Ý chính:** "8 ngày" giấu rủi ro; "6–11 ngày, 80% xong trước ngày 10" giúp người nghe lập kế hoạch.

| Điểm | Nghĩa |
| --- | --- |
| **O** (optimistic) | Mọi thứ suôn sẻ |
| **M** (most likely) | Điều bạn nghĩ sẽ xảy ra |
| **P** (pessimistic) | Rủi ro hợp lý xảy ra, không tính thảm hoạ |

PERT: **E = (O + 4M + P) / 6**, **σ ≈ (P − O) / 6**. Cộng nhiều việc: E tổng = ΣE, σ tổng = √(Σσ²) **nếu độc lập**; rủi ro hay dính nhau nên σ này thấp hơn thực tế.

:::til[E lớn hơn M là bình thường]
O = 1, M = 2, P = 6 cho E = (1 + 8 + 6) / 6 = 2,5 ngày; báo M làm "con số dự kiến" là luôn báo thiếu.
:::

::::deep[PERT và phân phối lệch phải]
- PERT có từ quản lý dự án những năm 1950.
- Thời gian làm phần mềm lệch phải (trễ thì trễ nhiều, sớm thì sớm ít), nên E thường lớn hơn M.
- Rủi ro dính nhau, ví dụ cùng một tài liệu sai.
- "E + 1σ" xấp xỉ mức 84% nếu tổng gần phân phối chuẩn: điểm khởi đầu, không phải sự thật.
::::

## 4. Reference class: nhìn lịch sử thay vì nhìn vào trong

**Ý chính:** hỏi thêm việc *tương tự* trước đây thực tế mất bao lâu; lệch nhiều so với bảng chia việc là bảng còn thiếu.

::::deep[Làm reference class cho team trong 30 phút]
Reference class forecasting: Kahneman và Tversky đặt nền, Flyvbjerg áp dụng cho dự án lớn.

1. Chọn lớp tham chiếu: "tích hợp API bên thứ ba có callback", không phải "tích hợp VNPay".
2. Lấy 3–5 việc cũ trong Jira/Git: ước lượng ban đầu và ngày lên production.
3. Tính tỉ lệ thực tế / ước lượng. Team thường trượt 1,5× thì nhân ước lượng mới với 1,5 cho tới khi chứng minh được đã khác.
4. Ghi tỉ lệ này vào wiki của team, cập nhật sau mỗi dự án (mục 8).
::::

## 5. Story point hay ngày công

**Ý chính:** point dùng trong team để lập kế hoạch theo velocity; với stakeholder thì nói ngày dạng khoảng.

Công cụ nào cũng được, miễn ra **khoảng** và **hiệu chỉnh bằng số thực tế**.

:::pitfall[Dùng velocity để so sánh hai team]
40 point/sprint không "nhanh hơn" 20 point của team khác; velocity thành chỉ tiêu thì point tự phình.
:::

::::deep[Bảng so sánh story point và ngày công]
| | Story point | Ngày công (dạng khoảng) |
| --- | --- | --- |
| Đo gì | Độ lớn tương đối: công sức, độ phức tạp, rủi ro | Thời gian một người tập trung làm |
| Hợp khi | Team ổn định, sprint đều, cần dự báo theo velocity | Stakeholder hỏi ngày, team mới, việc một lần |
| Ưu | Ít bị neo theo người làm nhanh/chậm, ước lượng nhanh bằng so sánh | Ai cũng hiểu, gắn trực tiếp với lịch |
| Nhược | Bị biến thành KPI, so velocity giữa team (vô nghĩa) | Dễ bị hiểu thành cam kết, quên focus factor |

Ron Jeffries, người hay được gắn với story point, từng nói ông hối tiếc nếu góp phần tạo ra nó, vì point hay bị dùng đo năng suất. Point của mỗi team là một thước riêng, và khi thành chỉ tiêu thì mất giá trị dự báo.
::::

## 6. Điều chưa biết, spike và buffer

**Ý chính:** điều chưa biết thì làm **spike** có timebox; rủi ro đã biết gom vào một buffer chung ở cuối.

| Công cụ | Cách dùng |
| --- | --- |
| Spike | "1 ngày: chạy sandbox, ký và verify một giao dịch, đọc spec IPN"; hết giờ thì dừng, ước lượng lại |
| Buffer chung | Đệm từng việc bị Parkinson's law ăn mất; buffer chung thấy được |
| Sổ rủi ro | Xác suất, tác động (ngày), dấu hiệu sớm, cách giảm |

::::deep[Spike và buffer chi tiết]
- Spike là khảo sát cố định thời gian, đầu ra là kiến thức, không phải code production: ghi chú, ADR hoặc prototype vứt đi.
- Parkinson's law: việc nở ra cho vừa thời gian được cho. Buffer chung theo kiểu critical chain, tiêu có chủ đích.
- Rủi ro lớn mà làm được sớm thì đẩy lên đầu.
::::

## 7. Báo con số và thương lượng phạm vi

**Ý chính:** báo khoảng, giả định, rủi ro và ngày cập nhật; không vừa deadline thì đưa menu, đừng tự hạ con số.

> **Ước lượng:** 4–6 tuần cho 1 dev, 80% xong trước tuần 5. **Giả định:** VNPay cấp tài khoản production trước tuần 4; chỉ thanh toán thẻ nội địa. **Rủi ro lớn nhất:** IPN về sau khi giữ chỗ hết hạn. **Cập nhật tiếp:** sau spike, thứ Sáu này.

| Lựa chọn | Đổi lại |
| --- | --- |
| Cắt scope: ship luồng chính, đối soát tự động làm sau | Đối soát tay vài tuần |
| Thêm người cho các lát độc lập | Onboard; Brooks's law: thường trễ hơn |
| Giữ scope, lùi ngày | Ảnh hưởng kế hoạch marketing |

:::tradeoff[Cắt scope hay cắt chất lượng]
Cắt scope đảo ngược được; cắt chất lượng (bỏ test, bỏ idempotency) thì trả bằng sự cố. Cắt scope trước, nói rõ phần nào không được cắt.
:::

::::deep[Brooks's law và cắt chất lượng]
- Brooks's law: thêm người vào dự án đang trễ thường làm trễ hơn, vì chi phí onboard.
- Khi deadline cố định, đưa menu chứ không nói "không". Cắt chất lượng đặc biệt nguy hiểm với thanh toán.
::::

## 8. Theo dõi và ước lượng lại

**Ý chính:** báo trễ sớm là chuyên nghiệp; báo vào ngày cuối mới là vấn đề.

- Đếm **lát chạy trên staging**, không đếm "% code": "90% xong" thường còn nửa công sức.
- Burn-up chart thấy cả lúc phạm vi phình.
- Lệch quá 50% thì ước lượng lại, báo ngay kèm menu ở mục 7.
- Xong dự án, ghi tỉ lệ thực tế/ước lượng vào lớp tham chiếu (mục 4).

::::deep[Burn-up chart]
Burn-up chart gồm đường tổng phạm vi và đường đã xong. Ước lượng được cập nhật khi có thông tin mới.
::::

## 9. Ví dụ: thêm thanh toán VNPay vào booking service

**Ý chính:** chia luồng ở bài [tích hợp cổng thanh toán VNPay](/posts/tich-hop-cong-thanh-toan-vnpay) thành lát dọc, ước lượng ba điểm, quy về ngày lịch: khoảng 5 tuần cho 1 dev.

Giả định: đã giữ chỗ có hạn, chỉ thẻ nội địa, một dev quen Spring Boot; số là ngày công lý tưởng.

| # | Việc (lát) | O | M | P | E |
| --- | --- | --- | --- | --- | --- |
| 0 | Spike: sandbox, ký HMAC-SHA512, đọc spec IPN (timebox) | 1 | 1 | 1 | 1,00 |
| 1 | Bảng `payment_attempt`, state machine, migration | 1 | 1,5 | 3 | 1,67 |
| 2 | API tạo URL thanh toán (ký, số tiền ×100, `vnp_TxnRef`) | 0,5 | 1 | 2 | 1,08 |
| 3 | IPN handler: verify chữ ký, idempotent, mã phản hồi | 1 | 2 | 4 | 2,17 |
| 4 | Return URL: chỉ hiển thị, không tin kết quả | 0,5 | 0,5 | 1 | 0,58 |
| 5 | IPN tới sau khi giữ chỗ hết hạn: hoàn tiền/xử lý tay | 1 | 2 | 5 | 2,33 |
| 6 | Job đối soát (query giao dịch treo) | 1 | 2 | 4 | 2,17 |
| 7 | Metric, alert, secret, cấu hình theo môi trường | 0,5 | 1 | 2 | 1,08 |
| 8 | Test end-to-end trên sandbox, QA | 1 | 2 | 4 | 2,17 |
| 9 | Deploy sau feature flag, canary | 0,5 | 1 | 2 | 1,08 |
| | **Tổng** | **8** | **14** | **28** | **15,33** |

- Tổng E = 15,3 ngày công, mức ~84% ≈ 16,6; focus 65% thành ≈ 23,6–25,5 ngày làm việc. Báo: **4–6 tuần, ~80% xong trong 5 tuần**.
- Phụ thuộc ngoài, không cộng vào: VNPay duyệt tài khoản production; chốt chính sách hoàn tiền (việc 5).
- Làm việc rủi ro (3, 5) sớm; phải cắt thì việc 6 tạm thay bằng đối soát tay hằng ngày.

```mermaid
flowchart LR
  S0[Spike 1 ngày] --> W["Skeleton: attempt + URL + IPN tối giản"]
  W --> I[IPN idempotent]
  W --> L[IPN muộn và hoàn tiền]
  I --> R[Đối soát]
  L --> R
  R --> Q[E2E sandbox]
  Q --> D[Feature flag + canary]
  X[/"Phụ thuộc: tài khoản production"/] -.-> D
```

::::deep[Cách tính PERT cho bảng VNPay, từng dòng]
Rủi ro chính từng việc: 0: Tài liệu thiếu; 1: Thiết kế trạng thái sai; 2: Sai thứ tự tham số khi ký; 3: Gọi trùng, xử lý song song; 4: Thấp; 5: Quy trình nghiệp vụ chưa rõ; 6: Rate limit của cổng; 7: Thấp; 8: Sandbox chập chờn; 9: Thấp.

Tổng M = 14 nhưng tổng E = 15,3; σ ≈ 1,2 nếu độc lập. Việc 3, 5, 6 dính chung rủi ro "hiểu sai spec IPN", nên thực tế khoảng rộng hơn. Focus factor 65% là ước lượng: 15,3 / 0,65 ≈ 23,6 và 16,6 / 0,65 ≈ 25,5. Thứ tự đầy đủ: spike → skeleton (việc 1 + 2 + IPN tối giản trên staging) → 3, 5 → 6, 7, 8 → 9.

E = (O + 4M + P) / 6, σ = (P − O) / 6.

| # | E | σ | σ² |
| --- | --- | --- | --- |
| 0 | (1 + 4 + 1)/6 = 1,00 | 0 | 0 |
| 1 | (1 + 6 + 3)/6 = 1,67 | 0,33 | 0,111 |
| 2 | (0,5 + 4 + 2)/6 = 1,08 | 0,25 | 0,063 |
| 3 | (1 + 8 + 4)/6 = 2,17 | 0,50 | 0,250 |
| 4 | (0,5 + 2 + 1)/6 = 0,58 | 0,08 | 0,007 |
| 5 | (1 + 8 + 5)/6 = 2,33 | 0,67 | 0,444 |
| 6 | (1 + 8 + 4)/6 = 2,17 | 0,50 | 0,250 |
| 7 | (0,5 + 4 + 2)/6 = 1,08 | 0,25 | 0,063 |
| 8 | (1 + 8 + 4)/6 = 2,17 | 0,50 | 0,250 |
| 9 | (0,5 + 4 + 2)/6 = 1,08 | 0,25 | 0,063 |

Σσ² ≈ 1,50 → σ tổng ≈ 1,22. E tổng = 15,33. E + 1σ ≈ 16,6; E + 2σ ≈ 17,8 ngày công.

Nếu giả sử việc 3, 5, 6 hoàn toàn tương quan (cùng trượt), σ của nhóm đó cộng thẳng: 0,5 + 0,67 + 0,5 = 1,67, thay vì √(0,25 + 0,444 + 0,25) ≈ 0,97. σ tổng khi đó ≈ √(1,50 − 0,944 + 1,67²) ≈ √3,34 ≈ 1,83. Mức 84% lên ≈ 17,2 ngày công, tức ~26,4 ngày làm việc ở focus 65%. Vì vậy báo "tới 6 tuần" ở cận trên là hợp lý.

Spike có O = M = P vì là timebox: nó không trượt về thời gian, chỉ trượt về kết quả (có thể kết luận "cần thêm một spike").
::::

## Bài tập

### Bài 1: Ước lượng tính năng "xuất danh sách booking ra CSV"

Yêu cầu: admin chọn khoảng ngày, nhận file CSV tới 200.000 dòng qua email khi xong. Chia thành lát dọc, ước lượng ba điểm, tính E tổng và viết câu báo ước lượng.

::::deep[Lời giải bài 1]
200.000 dòng không nên xuất đồng bộ trong request, nên cần [job bất đồng bộ](/posts/rest-api-async-job-va-idempotency-key).

| # | Lát | O | M | P | E |
| --- | --- | --- | --- | --- | --- |
| 1 | Skeleton: API tạo job + bảng `export_job` + job xuất 10 dòng ra file | 0,5 | 1 | 2 | 1,08 |
| 2 | Truy vấn streaming theo khoảng ngày (không load hết vào RAM), phân trang theo keyset | 0,5 | 1 | 3 | 1,25 |
| 3 | Lưu file (object storage) + link có hạn | 0,5 | 1 | 2 | 1,08 |
| 4 | Gửi email khi xong, xử lý lỗi và retry | 0,5 | 0,5 | 1,5 | 0,67 |
| 5 | Phân quyền admin, audit log, giới hạn khoảng ngày | 0,5 | 0,5 | 1 | 0,58 |
| 6 | Test với 200.000 dòng, review, deploy | 0,5 | 1 | 2 | 1,08 |

Tổng O = 3, M = 5, P = 11,5, E ≈ 5,75 ngày công. σ ≈ √(0,063 + 0,174 + 0,063 + 0,028 + 0,007 + 0,063) ≈ 0,63. Với focus 65%: ~8,8 ngày làm việc, cận 84% ≈ 9,8.

Câu báo: "Khoảng 2 tuần cho 1 dev, 80% xong trong 10 ngày làm việc. Giả định: đã có object storage và dịch vụ gửi email. Rủi ro: truy vấn chậm trên bảng lớn, sẽ biết sau lát 2 vào thứ Tư."
::::

### Bài 2: Viết lại một câu trả lời ước lượng tệ

PM hỏi: "Tích hợp VNPay kịp release ngày 15 (còn 3 tuần) không?" Dev trả lời: "Chắc được, em cố." Viết lại câu trả lời dựa trên bảng ở mục 9.

::::deep[Lời giải bài 2]
"Với scope đầy đủ thì chưa kịp: ước lượng của em là 4–6 tuần, phần lớn rủi ro ở xử lý IPN muộn và đối soát. Có ba lựa chọn cho ngày 15:

1. Ship luồng chính (tạo URL, IPN idempotent, return URL) sau feature flag cho một phần người dùng; đối soát làm tay hằng ngày, job đối soát tự động và luồng hoàn tiền xong trong 2–3 tuần sau. Khoảng này vừa 3 tuần nếu VNPay cấp tài khoản production trước ngày 10.
2. Giữ đủ scope, release ngày 15 của tháng sau.
3. Thêm một dev cho job đối soát; rút được vài ngày nhưng mất 2–3 ngày onboard.

Em đề xuất phương án 1. Phần không cắt: verify chữ ký và idempotency của IPN. Thứ Sáu sau spike em cập nhật lại con số."

Điểm khác: khoảng thay vì "chắc được", lựa chọn thay vì "em cố", phụ thuộc ngoài được nêu, phần lõi không bị cắt, có ngày cập nhật.
::::

## Ghi nhớ

- [ ] Không báo một con số đơn lẻ; báo khoảng kèm độ tin cậy.
- [ ] Chia tính năng thành walking skeleton và lát dọc 0,5–3 ngày.
- [ ] Tính được PERT; biết √(Σσ²) đánh giá thấp rủi ro khi các việc dính nhau.
- [ ] Biết lúc dùng story point, lúc dùng ngày, lúc cần spike.
- [ ] Đổi ngày công sang ngày lịch bằng focus factor.
- [ ] Deadline không vừa thì đưa menu về phạm vi thay vì "em cố".

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| estimate | /ˈestɪmət/ | ước lượng (danh từ) | "An estimate is a forecast, not a commitment." |
| confidence interval | /ˈkɒnfɪdəns ˈɪntəvəl/ | khoảng tin cậy | "I give a range with a confidence level, say 80% by day nine." |
| vertical slice | /ˈvɜːtɪkəl slaɪs/ | lát dọc qua mọi tầng | "Each vertical slice is something we can demo end to end." |
| walking skeleton | /ˈwɔːkɪŋ ˈskelɪtən/ | bản nhỏ nhất chạy end-to-end | "We deployed a walking skeleton to staging in the first week." |
| spike | /spaɪk/ | việc khảo sát có timebox | "Let's timebox a one-day spike before we estimate the IPN work." |
| buffer | /ˈbʌfə/ | thời gian dự phòng | "We keep one shared buffer at the end instead of padding each task." |
| scope creep | /skəʊp kriːp/ | phạm vi phình dần | "The burn-up chart made the scope creep visible." |
| velocity | /vəˈlɒsəti/ | lượng point hoàn thành mỗi sprint | "Velocity is for our own planning, not for comparing teams." |
| focus factor | /ˈfəʊkəs ˈfæktə/ | tỉ lệ thời gian thực sự làm việc | "With a focus factor of about 65%, fifteen ideal days is five weeks." |

---

*Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.*

