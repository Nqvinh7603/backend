---
title: "Ước lượng và chia việc khi AI viết bản nháp: khoảng tin cậy, PERT, spike và thương lượng phạm vi"
description: "Vì sao ước lượng phần mềm hay trượt, và vì sao AI viết code nhanh không làm dự án nhanh tương ứng: chia việc theo vertical slice và walking skeleton, báo khoảng thay vì một con số, PERT, reference class, story point hay ngày công, spike, buffer và thương lượng phạm vi, kèm ví dụ tích hợp VNPay."
date: 2026-11-18
area: devops-tooling
level: senior
kind: practice
series: backend-advanced
tags: [estimation, planning, pert, story-points, scope-negotiation]
---

:::summary
```mermaid
flowchart LR
  R[Yêu cầu] --> S[Chia vertical slice]
  S --> U{Còn điều chưa biết?}
  U -->|có| K[Spike có timebox]
  K --> S
  U -->|không| E["O, M, P → khoảng + độ tin cậy"]
  E --> N{Vượt deadline?}
  N -->|có| P[Đưa menu phạm vi]
```

- Ước lượng là **dự báo có độ bất định**: báo khoảng kèm độ tin cậy, "6–9 ngày, 80% xong trước ngày 9".
- Chia theo **vertical slice**, bắt đầu bằng **walking skeleton**; việc nào > 3 ngày thì chia tiếp.
- PERT: E = (O + 4M + P) / 6; điều chưa biết thì **không ước lượng, mà timebox một spike**.
- AI rút ngắn phần gõ code, không rút ngắn chờ review, bên thứ ba hay làm rõ yêu cầu; cảm giác "nhanh hơn" phải đo.
- Bẫy số 1: mặc cả con số thay vì mặc cả phạm vi; deadline cố định thì cắt scope.

**Đọc tiếp nếu:** bạn từng báo "3 ngày" sau khi AI dựng xong bản nháp trong một buổi sáng, rồi mất bốn tuần.
:::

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

## 1. Vấn đề thật

Agent dựng xong khung tích hợp VNPay trong một buổi sáng: tạo URL, ký HMAC, controller IPN. Dev báo PM "3 ngày là xong". Bốn tuần sau vẫn chưa lên production: IPN tới sau khi giữ chỗ hết hạn, job đối soát, tài khoản production chờ VNPay duyệt.

## 2. Vì sao ước lượng hay trượt

**Ý chính:** trượt hiếm khi vì tính kém, mà vì việc chưa chia đủ nhỏ, việc "vô hình" bị quên và con người lạc quan. AI làm phần nhìn thấy được (code) rẻ đi, nên càng dễ quên phần còn lại.

```mermaid
flowchart LR
  Y["Làm rõ yêu cầu"] --> C["Viết code<br/>(AI rút ngắn)"]
  C --> T["Test, sửa chỗ biên"]
  T --> V["Review"]
  V --> W["Chờ bên thứ ba"]
  W --> D["Deploy, theo dõi"]
```

| Nguyên nhân | Cách chữa | Khi có AI |
| --- | --- | --- |
| Planning fallacy: tưởng suôn sẻ | ước lượng thêm P, so với lịch sử | bản nháp chạy được càng làm tưởng "gần xong" |
| Quên review, test, migration, deploy | checklist definition of done | AI không rút ngắn chờ review hay bên thứ ba |
| Một việc "tích hợp thanh toán: 5 ngày" | chia tới khi mỗi việc ≤ 2–3 ngày | AI liệt kê việc con giúp, người duyệt |
| Neo vào con số của sếp | tự ước lượng trước | demo AI một buổi sáng cũng là cái neo |
| 5 ngày công = 5 ngày lịch | nhân focus factor (thường 50–70%) | không đổi |

Cảm nhận tốc độ không đáng tin: trong nghiên cứu METR 2025, 16 dev giàu kinh nghiệm chậm hơn 19% khi dùng AI mà tin mình nhanh hơn 20%. METR coi số đó đã cũ, nhưng bài học còn nguyên: **đo bằng số của team**.

Không riêng phần mềm: dự án cầu đường cũng trượt vì cùng lý do.

## 3. Mô hình tư duy

**Ý chính:** ước lượng là để người nghe lập kế hoạch: chọn công cụ cho ra một **khoảng** và **hiệu chỉnh bằng số thực tế**, rồi cập nhật khi có thông tin mới.

| Công cụ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Three-point, PERT | việc đã chia nhỏ, đã hiểu | việc còn nhiều điều chưa biết: spike trước |
| Spike có timebox | chưa biết spec, sandbox, thư viện | đã làm việc tương tự ba lần |
| Reference class | có 3–5 việc tương tự trong lịch sử | team mới, chưa có dữ liệu |
| Story point | trong team ổn định, lập kế hoạch theo velocity | nói với stakeholder; so sánh hai team |
| Ngày công (dạng khoảng) | stakeholder hỏi ngày, việc một lần | báo một con số trơn |
| Giảm M vì AI viết hộ | lát boilerplate đã đo được là nhanh hơn | việc tích hợp, chỗ biên, việc chờ người khác |
| Buffer chung ở cuối | rủi ro đã biết, cộng dồn | đệm vào từng việc (Parkinson's law ăn mất) |
| Thêm người | các lát độc lập, còn nhiều tuần | dự án đã trễ sát hạn (Brooks's law) |

## 4. Trong thực tế

**Ý chính:** chia lát, ước lượng ba điểm, quy ra ngày lịch, rồi báo một câu có khoảng, giả định, rủi ro và ngày cập nhật.

```text
Mỗi lát: O (suôn sẻ), M (khả năng cao nhất), P (rủi ro hợp lý xảy ra)
E = (O + 4M + P) / 6        σ ≈ (P − O) / 6
O=1, M=2, P=6 → E = 2,5 > M  (báo M là luôn báo thiếu)
Tổng: E = ΣE, σ = √(Σσ²) chỉ đúng khi các việc độc lập
Ngày lịch ≈ ngày công / focus factor (50–70%)

Câu báo:
Ước lượng: 4–6 tuần cho 1 dev, 80% xong trước tuần 5.
Giả định: VNPay cấp tài khoản production trước tuần 4; chỉ thẻ nội địa.
Rủi ro lớn nhất: IPN về sau khi giữ chỗ hết hạn.
Cập nhật tiếp: sau spike, thứ Sáu này.
```

Không vừa deadline thì đưa **menu**: cắt scope, thêm người, lùi ngày; không tự hạ con số, không cắt chất lượng. Ước lượng năng lực hệ thống ở [back-of-the-envelope](/posts/uoc-luong-back-of-the-envelope).

::::deep[Vì sao trượt: cone of uncertainty và các biểu hiện]
"Bao lâu thì xong?" là câu senior bị hỏi nhiều nhất, và trả lời bằng một con số đơn lẻ là cách nhanh nhất để mất uy tín.

:::pitfall[Ước lượng chỉ phần code]
Quên test, review, migration, cấu hình, deploy và theo dõi; dùng definition of done làm checklist.
:::

- Cone of uncertainty (nón bất định, Boehm và McConnell): lúc mới có ý tưởng, sai số có thể từ 0,25× tới 4×. Khoảng chỉ hẹp khi chủ động giảm bất định: làm rõ yêu cầu, spike, skeleton.
- Planning fallacy là ngộ nhận lập kế hoạch, biểu hiện điển hình: "Code 2 ngày là xong". Neo (anchoring): sếp nói "chắc 1 tuần nhỉ?" trước khi bạn tính.
- Nhầm effort với duration; focus factor 50–70% là ước lượng.

**Hình dung:** "70% có mưa chiều mai" hữu ích hơn "mai mưa lúc 15:00", và bản tin cập nhật mỗi ngày.
::::

::::deep[Chia việc: vertical slice và walking skeleton]
Mỗi lát là một hành vi chạy được qua mọi tầng; chia theo tầng thì tới cuối mới biết các tầng có khớp không.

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

- Walking skeleton (khung xương biết đi) là thuật ngữ của Alistair Cockburn.
- Chia theo tầng: một người DB, một người API; giá trị chỉ có khi mọi tầng xong.
- Lát dọc đôi khi làm hai người đụng cùng file.
::::

::::deep[Khoảng tin cậy và PERT]
"8 ngày" giấu rủi ro; "6–11 ngày, 80% xong trước ngày 10" giúp người nghe lập kế hoạch.

| Điểm | Nghĩa |
| --- | --- |
| **O** (optimistic) | Mọi thứ suôn sẻ |
| **M** (most likely) | Điều bạn nghĩ sẽ xảy ra |
| **P** (pessimistic) | Rủi ro hợp lý xảy ra, không tính thảm hoạ |

PERT: **E = (O + 4M + P) / 6**, **σ ≈ (P − O) / 6**. Cộng nhiều việc: E tổng = ΣE, σ tổng = √(Σσ²) **nếu độc lập**; rủi ro hay dính nhau nên σ này thấp hơn thực tế.

:::til[E lớn hơn M là bình thường]
O = 1, M = 2, P = 6 cho E = (1 + 8 + 6) / 6 = 2,5 ngày; báo M làm "con số dự kiến" là luôn báo thiếu.
:::

- PERT có từ quản lý dự án những năm 1950.
- Thời gian làm phần mềm lệch phải (trễ thì trễ nhiều, sớm thì sớm ít), nên E thường lớn hơn M.
- Rủi ro dính nhau, ví dụ cùng một tài liệu sai.
- "E + 1σ" xấp xỉ mức 84% nếu tổng gần phân phối chuẩn: điểm khởi đầu, không phải sự thật.
::::

::::deep[Reference class: nhìn lịch sử thay vì nhìn vào trong]
Hỏi thêm việc *tương tự* trước đây thực tế mất bao lâu; lệch nhiều so với bảng chia việc là bảng còn thiếu.

Reference class forecasting: Kahneman và Tversky đặt nền, Flyvbjerg áp dụng cho dự án lớn. Làm cho team trong 30 phút:

1. Chọn lớp tham chiếu: "tích hợp API bên thứ ba có callback", không phải "tích hợp VNPay".
2. Lấy 3–5 việc cũ trong Jira/Git: ước lượng ban đầu và ngày lên production.
3. Tính tỉ lệ thực tế / ước lượng. Team thường trượt 1,5× thì nhân ước lượng mới với 1,5 cho tới khi chứng minh được đã khác.
4. Ghi tỉ lệ này vào wiki của team, cập nhật sau mỗi dự án (xem phần theo dõi).

Team bắt đầu dùng AI agent thì tách lớp tham chiếu "trước" và "sau", và chỉ đổi hệ số khi có ít nhất vài việc đo được.
::::

::::deep[Story point hay ngày công]
Point dùng trong team để lập kế hoạch theo velocity; với stakeholder thì nói ngày dạng khoảng. Công cụ nào cũng được, miễn ra **khoảng** và **hiệu chỉnh bằng số thực tế**.

:::pitfall[Dùng velocity để so sánh hai team]
40 point/sprint không "nhanh hơn" 20 point của team khác; velocity thành chỉ tiêu thì point tự phình.
:::

| | Story point | Ngày công (dạng khoảng) |
| --- | --- | --- |
| Đo gì | Độ lớn tương đối: công sức, độ phức tạp, rủi ro | Thời gian một người tập trung làm |
| Hợp khi | Team ổn định, sprint đều, cần dự báo theo velocity | Stakeholder hỏi ngày, team mới, việc một lần |
| Ưu | Ít bị neo theo người làm nhanh/chậm, ước lượng nhanh bằng so sánh | Ai cũng hiểu, gắn trực tiếp với lịch |
| Nhược | Bị biến thành KPI, so velocity giữa team (vô nghĩa) | Dễ bị hiểu thành cam kết, quên focus factor |

Ron Jeffries, người hay được gắn với story point, viết năm 2019: "I may have invented story points, and if I did, I'm sorry now", vì point hay bị dùng đo năng suất. Point của mỗi team là một thước riêng, và khi thành chỉ tiêu thì mất giá trị dự báo.
::::

::::deep[Điều chưa biết, spike và buffer]
Điều chưa biết thì làm **spike** có timebox; rủi ro đã biết gom vào một buffer chung ở cuối.

| Công cụ | Cách dùng |
| --- | --- |
| Spike | "1 ngày: chạy sandbox, ký và verify một giao dịch, đọc spec IPN"; hết giờ thì dừng, ước lượng lại |
| Buffer chung | Đệm từng việc bị Parkinson's law ăn mất; buffer chung thấy được |
| Sổ rủi ro | Xác suất, tác động (ngày), dấu hiệu sớm, cách giảm |

- Spike là khảo sát cố định thời gian, đầu ra là kiến thức, không phải code production: ghi chú, ADR hoặc prototype vứt đi. Prototype AI dựng trong spike cũng là prototype vứt đi, không phải "đã xong 80%".
- Parkinson's law: việc nở ra cho vừa thời gian được cho. Buffer chung theo kiểu critical chain, tiêu có chủ đích.
- Rủi ro lớn mà làm được sớm thì đẩy lên đầu.
::::

::::deep[Báo con số và thương lượng phạm vi]
| Lựa chọn | Đổi lại |
| --- | --- |
| Cắt scope: ship luồng chính, đối soát tự động làm sau | Đối soát tay vài tuần |
| Thêm người cho các lát độc lập | Onboard; Brooks's law: thường trễ hơn |
| Giữ scope, lùi ngày | Ảnh hưởng kế hoạch marketing |

:::tradeoff[Cắt scope hay cắt chất lượng]
Cắt scope đảo ngược được; cắt chất lượng (bỏ test, bỏ idempotency) thì trả bằng sự cố. Cắt scope trước, nói rõ phần nào không được cắt.
:::

- Brooks's law: thêm người vào dự án đang trễ thường làm trễ hơn, vì chi phí onboard.
- Khi deadline cố định, đưa menu chứ không nói "không". Cắt chất lượng đặc biệt nguy hiểm với thanh toán.
::::

::::deep[Theo dõi và ước lượng lại]
Báo trễ sớm là chuyên nghiệp; báo vào ngày cuối mới là vấn đề.

- Đếm **lát chạy trên staging**, không đếm "% code": "90% xong" thường còn nửa công sức.
- Burn-up chart thấy cả lúc phạm vi phình. Burn-up chart gồm đường tổng phạm vi và đường đã xong.
- Lệch quá 50% thì ước lượng lại, báo ngay kèm menu.
- Xong dự án, ghi tỉ lệ thực tế/ước lượng vào lớp tham chiếu. Ước lượng được cập nhật khi có thông tin mới.
::::

::::deep[Ví dụ: thêm thanh toán VNPay vào booking service]
Chia luồng ở bài [tích hợp cổng thanh toán VNPay](/posts/tich-hop-cong-thanh-toan-vnpay) thành lát dọc, ước lượng ba điểm, quy về ngày lịch: khoảng 5 tuần cho 1 dev.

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
- Agent viết nhanh việc 2 và phần khung của 1, 3; việc 0, 5, 8 và phụ thuộc ngoài gần như không đổi. Đó là lý do "3 ngày" ở mục 1 sai.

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

::::deep[Luyện tay: ước lượng xuất CSV và viết lại một câu trả lời tệ]
**Bài 1:** admin chọn khoảng ngày, nhận file CSV tới 200.000 dòng qua email khi xong. Chia thành lát dọc, ước lượng ba điểm, tính E tổng và viết câu báo ước lượng.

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

**Bài 2:** PM hỏi: "Tích hợp VNPay kịp release ngày 15 (còn 3 tuần) không?" Dev trả lời: "Chắc được, em cố." Viết lại câu trả lời dựa trên bảng VNPay.

"Với scope đầy đủ thì chưa kịp: ước lượng của em là 4–6 tuần, phần lớn rủi ro ở xử lý IPN muộn và đối soát. Có ba lựa chọn cho ngày 15:

1. Ship luồng chính (tạo URL, IPN idempotent, return URL) sau feature flag cho một phần người dùng; đối soát làm tay hằng ngày, job đối soát tự động và luồng hoàn tiền xong trong 2–3 tuần sau. Khoảng này vừa 3 tuần nếu VNPay cấp tài khoản production trước ngày 10.
2. Giữ đủ scope, release ngày 15 của tháng sau.
3. Thêm một dev cho job đối soát; rút được vài ngày nhưng mất 2–3 ngày onboard.

Em đề xuất phương án 1. Phần không cắt: verify chữ ký và idempotency của IPN. Thứ Sáu sau spike em cập nhật lại con số."

Điểm khác: khoảng thay vì "chắc được", lựa chọn thay vì "em cố", phụ thuộc ngoài được nêu, phần lõi không bị cắt, có ngày cập nhật.
::::

::::deep[Tham khảo]
Kiểm tháng 11/2026:

- [METR (10/07/2025): Measuring the Impact of Early-2025 AI on Experienced Open-Source Developer Productivity](https://metr.org/blog/2025-07-10-early-2025-ai-experienced-os-dev-study/): 16 dev, 246 việc, chậm hơn 19% khi được dùng AI, tự đánh giá nhanh hơn 20%; METR ghi chú kết quả này đã cũ.
- [METR (24/02/2026): uplift update](https://metr.org/blog/2026-02-24-uplift-update/): dữ liệu đợt mới cho tín hiệu không đáng tin vì hiệu ứng chọn mẫu, METR đang đổi thiết kế nghiên cứu.
- [Ron Jeffries, Story Points Revisited (23/05/2019)](https://ronjeffries.com/articles/019-01ff/story-points/Index.html): "I may have invented story points, and if I did, I'm sorry now."
::::

## 5. Làm việc với AI

**Ý chính:** AI giỏi liệt kê và tính, kém ở việc biết team bạn thực tế mất bao lâu; nó đề xuất, bạn hiệu chỉnh bằng lịch sử.

**Giao cho AI:** chia tính năng thành lát dọc theo definition of done, liệt kê việc "vô hình" (migration, alert, runbook, đối soát), tính PERT và σ, soát giả định ẩn trong yêu cầu, đề xuất câu hỏi cho spike.

**Tự kiểm trong bảng ước lượng AI đưa:**

- [ ] Có đủ test, review, migration, cấu hình, deploy, theo dõi cho từng lát.
- [ ] Không lát nào > 3 ngày; điều chưa biết là spike có timebox, không phải con số.
- [ ] E tính đúng công thức (E ≥ M khi lệch phải), không báo tổng M làm con số dự kiến.
- [ ] Việc dính chung rủi ro được đánh dấu; không cộng σ theo căn bậc hai cho chúng.
- [ ] Ngày công đã quy ra ngày lịch bằng focus factor; phụ thuộc ngoài tách riêng.
- [ ] Hệ số "nhờ AI nhanh hơn" (nếu có) lấy từ số đo của team, chỉ áp cho lát boilerplate.

**Prompt mẫu:**

```text
Tính năng: admin xuất CSV tới 200.000 booking theo khoảng ngày, nhận link qua email.
Chia thành vertical slice 0,5–3 ngày, bắt đầu bằng walking skeleton.
Mỗi lát: O, M, P (ngày công lý tưởng), E theo PERT, σ, rủi ro chính.
Liệt kê riêng: điều chưa biết cần spike, phụ thuộc ngoài, các lát dính chung rủi ro.
Không giả định AI làm nhanh hơn; tôi sẽ tự hiệu chỉnh bằng số liệu của team.
```

## 6. Bài tập thời AI

**Ý chính:** luyện đọc một bảng ước lượng, chọn cách hiệu chỉnh và đọc tiến độ, không luyện cộng số.

### Bài 1: Duyệt ước lượng AI viết

AI trả bảng sáu lát của tính năng xuất CSV (O = 3, M = 5, P = 11,5 tổng) và kết luận: "E tổng = ΣM = 5 ngày; σ = √(Σσ²) ≈ 0,63; báo PM: xong sau 5 ngày làm việc, chắc chắn 95%." Tìm các lỗi và viết lại kết luận.

::::deep[Lời giải Bài 1]
1. **E không phải ΣM:** E = ΣE ≈ 5,75 ngày công; dùng M là luôn báo thiếu khi phân phối lệch phải.
2. **Ngày công không phải ngày làm việc:** với focus 65%, 5,75 thành ~8,8 ngày làm việc.
3. **"95%" không có cơ sở:** E + 1σ chỉ xấp xỉ 84% nếu tổng gần chuẩn, và √(Σσ²) đã giả định các lát độc lập; lát 2 (truy vấn) và lát 6 (test 200.000 dòng) dính chung rủi ro "truy vấn chậm".
4. **Không nêu giả định và ngày cập nhật.**

Kết luận đúng: "Khoảng 2 tuần cho 1 dev, 80% xong trong 10 ngày làm việc. Giả định: đã có object storage và dịch vụ gửi email. Rủi ro: truy vấn chậm trên bảng lớn, sẽ biết sau lát 2 vào thứ Tư."
::::

### Bài 2: Chọn cách hiệu chỉnh khi team bắt đầu dùng agent

Sau khi agent dựng prototype trong một ngày, có hai đề xuất: (A) giảm mọi ước lượng 50% vì "AI làm nhanh gấp đôi"; (B) giữ hệ số reference class cũ, chỉ giảm M của các lát boilerplate, ghi thực tế/ước lượng tách riêng "có agent", xem lại sau 2 sprint. Chọn, giải thích, nêu điều kiện làm lựa chọn đổi.

::::deep[Lời giải Bài 2]
Chọn (B). Phần AI rút ngắn là gõ code; chờ review, bên thứ ba, làm rõ yêu cầu và sửa chỗ biên gần như không đổi, nên giảm đồng loạt là sai ở các lát tích hợp. Cảm nhận tốc độ không đáng tin: dev trong nghiên cứu METR 2025 tin mình nhanh hơn 20% trong khi đo được chậm hơn 19%. Prototype một ngày là cái neo, không phải dữ liệu.

Điều kiện đổi: sau 2 sprint, nếu tỉ lệ thực tế/ước lượng của các việc "có agent" ổn định ở mức thấp hơn rõ rệt, kể cả các lát tích hợp, thì cập nhật hệ số cho cả lớp tham chiếu đó.
::::

### Bài 3: Đọc burn-up chart tuần thứ 3

Ước lượng ban đầu: 40 lát, 5 tuần. Cuối tuần 3: đã xong 30 lát trên staging, nhưng tổng phạm vi giờ là 52 lát. Dev báo "đúng tiến độ, 75% rồi". PM hỏi có kịp không. Chẩn đoán, việc làm hôm nay, sửa gốc.

::::deep[Lời giải Bài 3]
**Chẩn đoán:** 30/40 nghe như 75%, nhưng phạm vi đã phình (scope creep) lên 52, nên thực tế là 30/52 ≈ 58%. Tốc độ 10 lát/tuần thì 22 lát còn lại cần khoảng 2,2 tuần, tức xong cuối tuần 5–6, không phải tuần 5.

**Hôm nay:** báo PM bằng số này kèm menu: cắt 12 lát mới thêm (hoặc phần không cần cho release), lùi khoảng một tuần, hoặc nhận rủi ro. Phạm vi đã tăng 30%; báo ở tuần 3 vẫn rẻ hơn nhiều so với báo vào ngày cuối.

**Sửa gốc:** mọi lát thêm vào phải qua người quyết phạm vi và hiện trên burn-up chart; báo tiến độ bằng lát chạy trên staging so với tổng phạm vi **hiện tại**, không so với ước lượng ban đầu.
::::

## Ghi nhớ

- [ ] Không báo một con số đơn lẻ; báo khoảng kèm độ tin cậy.
- [ ] Chia tính năng thành walking skeleton và lát dọc 0,5–3 ngày.
- [ ] Tính được PERT; biết √(Σσ²) đánh giá thấp rủi ro khi các việc dính nhau.
- [ ] Biết lúc dùng story point, lúc dùng ngày, lúc cần spike.
- [ ] Đổi ngày công sang ngày lịch bằng focus factor.
- [ ] Deadline không vừa thì đưa menu về phạm vi thay vì "em cố".
- [ ] Bảng ước lượng AI đưa: kiểm việc vô hình, E và σ, focus factor; hệ số "nhờ AI" phải lấy từ số đo.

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
