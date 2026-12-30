---
title: "Ước lượng và chia việc khi AI viết bản nháp: khoảng tin cậy, PERT, spike và thương lượng phạm vi"
description: "Vì sao ước lượng phần mềm hay trượt, và vì sao AI viết code nhanh không làm dự án nhanh tương ứng: chia việc theo vertical slice và walking skeleton, báo khoảng thay vì một con số, PERT, reference class, story point hay ngày công, spike, buffer và thương lượng phạm vi, kèm ví dụ tích hợp VNPay."
date: 2026-11-18
area: work
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [estimation, planning, pert, story-points, scope-negotiation]
---

:::summary
```mermaid
flowchart LR
  R["Yêu cầu"] --> S["Chia vertical slice"]
  S --> U{"Còn điều chưa biết?"}
  U -->|"có"| K["Spike có timebox"]
  K --> S
  U -->|"không"| P["PERT: O, M, P"]
  P --> B["Báo khoảng + độ tin cậy"]
```

- Ước lượng là **dự báo có độ bất định**: báo khoảng kèm độ tin cậy, "6–9 ngày, 80% xong trước ngày 9".
- Chia theo **vertical slice**, bắt đầu bằng **walking skeleton**; việc nào > 3 ngày thì chia tiếp.
- **PERT**: E = (O + 4M + P) / 6; điều chưa biết thì không ước lượng, mà timebox một **spike**.
- AI rút ngắn phần gõ code, không rút ngắn chờ review, bên thứ ba hay làm rõ yêu cầu; "nhanh hơn" phải đo.
- Bẫy hay gặp: mặc cả con số thay vì mặc cả **phạm vi**; deadline cố định thì cắt scope.

**Đọc tiếp nếu:** bạn từng báo "3 ngày" sau khi AI dựng xong bản nháp trong một buổi sáng, rồi mất bốn tuần.
:::

::::sheet
### Nguyên nhân ước lượng phần mềm hay trượt
Ước lượng hay trượt vì việc chưa chia đủ nhỏ và người ước lượng quá lạc quan.

| Nguyên nhân | Cách chữa |
| --- | --- |
| Chỉ nghĩ tới lúc suôn sẻ | Ước lượng thêm P, so với việc cũ |
| Quên test, review, deploy | Checklist definition of done |
| Để nguyên một việc 5 ngày | Chia tới khi mỗi việc ≤ 2–3 ngày |
| Coi 5 ngày công là 5 ngày lịch | Chia cho focus factor 50–70% |

### Chia việc theo vertical slice và walking skeleton
Mỗi **vertical slice** (lát dọc) là một việc chạy được từ API tới DB. Lát đầu tiên là **walking skeleton**, bản nhỏ nhất chạy end-to-end và deploy được.

```mermaid
flowchart TD
  F["Tính năng"] --> A["Walking skeleton"]
  A --> B["Luồng chính"]
  B --> C["Nhánh lỗi"]
  C --> D["Vận hành: alert, runbook"]
```

### Tính PERT và báo khoảng tin cậy
**PERT** tính từ ba con số O (suôn sẻ), M (dễ xảy ra nhất) và P (gặp rủi ro). Khi báo thì nói một khoảng, ví dụ "6–9 ngày, 80% xong trước ngày 9".

```text
E = (O + 4M + P) / 6
σ ≈ (P − O) / 6
O=1, M=2, P=6 → E = 2,5 > M
Tổng σ = √(Σσ²), chỉ đúng khi độc lập
```

### Spike cho điều chưa biết và buffer cho rủi ro
Gặp điều chưa biết thì làm một **spike**, tức là khảo sát trong thời gian cố định, rồi mới ước lượng. Rủi ro đã biết thì gom vào buffer chung.

- Spike 1 ngày có thể là ký thử một giao dịch sandbox
- Hết thời gian thì dừng, báo kết quả và ước lượng lại
- Việc được đệm riêng thường kéo dài hết phần đệm
- Trong team dùng story point, với stakeholder thì nói số ngày

### Thương lượng phạm vi khi không kịp deadline
Hãy đưa vài phương án để PM chọn, đừng tự hạ con số.

| Phương án | Hệ quả |
| --- | --- |
| Cắt bớt scope | Phần bị cắt vẫn làm sau được |
| Thêm người | Dự án đang trễ dễ trễ thêm (Brooks's law) |
| Lùi ngày | Ảnh hưởng kế hoạch khác |
| Cắt chất lượng | Nợ kỹ thuật tăng, dễ gây sự cố |

### Ghi nhớ
- Mỗi việc nên dài 0,5–3 ngày, lớn hơn thì chia tiếp.
- Đo tiến độ bằng số lát đã chạy trên staging.
- Lệch quá 50% thì ước lượng lại và báo ngay.
- Lưu thời gian thực tế để so khi ước lượng việc tương tự.
### Điểm phỏng vấn
- PM muốn con số chắc chắn? → Báo khoảng, kèm giả định, rủi ro và ngày cập nhật.
- Quá nhiều điều chưa biết? → Làm spike có timebox rồi mới ước lượng.
- Hạn chế của PERT khi cộng? → Các việc chung rủi ro thì √(Σσ²) thấp hơn thực tế.
### Lỗi thường gặp
- Thương lượng con số thay vì phạm vi.
- Chỉ ước lượng thời gian viết code.
- Dùng velocity để so sánh hai team.
::::

## 1. Tích hợp VNPay ước lượng 3 ngày, làm mất bốn tuần

**Khung code chạy được trong một buổi sáng chưa nói lên khi nào tính năng lên được production.**

Agent dựng xong khung tích hợp VNPay: tạo URL, ký HMAC, controller IPN. Dev báo PM "3 ngày là xong". Bốn tuần sau vẫn chưa lên production, vì còn IPN tới sau khi giữ chỗ hết hạn, job đối soát, và tài khoản production chờ VNPay duyệt.

## 2. Nguyên nhân ước lượng phần mềm hay trượt

**Ước lượng trượt vì việc chưa chia đủ nhỏ, quên những việc ngoài viết code, và người ước lượng quá lạc quan.**

| Nguyên nhân | Cách chữa | Khi có AI |
| --- | --- | --- |
| Planning fallacy: tưởng suôn sẻ | ước lượng thêm P, so với lịch sử | bản nháp chạy được làm tưởng "gần xong" |
| Quên review, test, migration, deploy | checklist definition of done | AI không rút ngắn chờ review hay bên thứ ba |
| Việc quá to ("tích hợp thanh toán: 5 ngày") | chia tới khi mỗi việc ≤ 2–3 ngày | AI liệt kê việc con, người duyệt |
| Coi 5 ngày công là 5 ngày lịch | chia cho focus factor (thường 50–70%) | không đổi |

Hãy đo bằng số của team. Trong nghiên cứu METR 2025, 16 dev giàu kinh nghiệm chậm hơn 19% khi dùng AI mà tin mình nhanh hơn 20%. METR coi số đó đã cũ.

### 2.1 Khi nào dùng PERT, spike, story point và buffer

| Công cụ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| PERT ba điểm | việc đã chia nhỏ, đã hiểu | còn nhiều điều chưa biết: spike trước |
| Spike có timebox | chưa biết spec, sandbox, thư viện | đã làm việc tương tự ba lần |
| Story point | trong team, lập kế hoạch theo velocity | nói với stakeholder; so hai team |
| Buffer chung ở cuối | rủi ro đã biết | đệm vào từng việc, vì việc sẽ kéo dài cho hết phần đệm (Parkinson's law) |

## 3. Cách tính PERT và báo khoảng thời gian cho PM

**Báo PM một khoảng kèm giả định và rủi ro, tính từ E của từng lát rồi quy ra ngày lịch.**

```text
Mỗi lát: O (suôn sẻ), M (khả năng cao nhất), P (rủi ro hợp lý xảy ra)
E = (O + 4M + P) / 6        σ ≈ (P − O) / 6
O=1, M=2, P=6 → E = 2,5 > M  (báo M là luôn báo thiếu)
Tổng: E = ΣE; σ = √(Σσ²) chỉ đúng khi các việc độc lập

Ngày lịch = ngày công / focus factor
E tổng 22 ngày công, focus 65% → ~34 ngày làm việc ≈ 7 tuần

Câu báo: "Khoảng 6–8 tuần cho 1 dev, 80% xong trước tuần 7.
Giả định: tài khoản production VNPay được duyệt trong 2 tuần.
Rủi ro: IPN muộn, sẽ rõ sau spike thứ Tư. Cập nhật lại thứ Sáu."
```

Không kịp deadline thì đưa PM chọn: cắt scope, thêm người hoặc lùi ngày. Đừng tự hạ con số và đừng cắt chất lượng.

::::deep[Vertical slice và walking skeleton]
Mỗi lát là một hành vi chạy được qua mọi tầng ("tạo URL thanh toán": API + ký + lưu attempt), không phải "viết toàn bộ entity". Chia theo tầng thì tới cuối mới biết các tầng có khớp không.

**Walking skeleton** là bản nhỏ nhất chạy end-to-end và deploy được, nhờ đó vấn đề tích hợp lộ ra ngay từ đầu. Mỗi lát nên dài 0,5–3 ngày; lớn hơn thì thường còn việc con chưa liệt kê.

Theo dõi bằng **lát chạy trên staging**, không bằng "% code": "90% xong" thường còn nửa công sức. Burn-up chart vẽ cả đường tổng phạm vi, nên thấy được lúc phạm vi phình. Lệch quá 50% thì ước lượng lại và báo ngay, kèm các phương án.
::::

## 4. Dùng AI để chia việc và kiểm lại bảng ước lượng

**Để AI liệt kê và tính, còn bạn kiểm xem bảng có đủ việc ngoài viết code và có dùng số đo của team không.**

Giao cho AI: chia tính năng thành lát dọc, liệt kê việc hay bị quên (migration, alert, runbook, đối soát), tính PERT và σ, đề xuất câu hỏi cho spike. Rồi tự kiểm:

- [ ] Có test, review, migration, cấu hình, deploy, theo dõi cho từng lát.
- [ ] Không lát nào > 3 ngày; điều chưa biết là spike có timebox.
- [ ] Báo E, không báo tổng M.
- [ ] Ngày công đã quy ra ngày lịch; phụ thuộc ngoài tách riêng.
- [ ] Hệ số "nhờ AI nhanh hơn" (nếu có) lấy từ số đo của team.

## 5. Bài tập

### Bài 1: Tìm lỗi trong bảng ước lượng PERT do AI viết

AI trả bảng sáu lát của tính năng xuất CSV (tổng O = 3, M = 5, P = 11,5) và kết luận: "E tổng = ΣM = 5 ngày; σ ≈ 0,63; báo PM: xong sau 5 ngày làm việc, chắc chắn 95%." Tìm các lỗi và viết lại kết luận.

::::deep[Lời giải Bài 1]
1. **E không phải ΣM**: E = ΣE ≈ 5,75 ngày công.
2. **Ngày công không phải ngày làm việc**: focus 65% thì ~8,8 ngày làm việc.
3. **"95%" không có cơ sở**: √(Σσ²) giả định các lát độc lập, trong khi lát truy vấn và lát test 200.000 dòng có chung rủi ro "truy vấn chậm".
4. **Không nêu giả định và ngày cập nhật.**

Kết luận đúng: "Khoảng 2 tuần cho 1 dev, 80% xong trong 10 ngày làm việc. Giả định: đã có object storage và dịch vụ email. Rủi ro: truy vấn chậm trên bảng lớn, sẽ biết sau lát 2 vào thứ Tư."
::::

### Bài 2: Tính lại tiến độ khi phạm vi tăng ở tuần thứ 3

Ước lượng ban đầu 40 lát, 5 tuần. Cuối tuần 3: 30 lát xong trên staging, nhưng tổng phạm vi giờ là 52 lát. Dev báo "đúng tiến độ, 75% rồi". PM hỏi có kịp không.

::::deep[Lời giải Bài 2]
30/40 nghe như 75%, nhưng phạm vi đã lên 52: thực tế 30/52 ≈ 58%. Tốc độ 10 lát/tuần thì 22 lát còn lại cần ~2,2 tuần, nên sẽ xong vào đầu tuần 6, trễ hơn mốc 5 tuần.

Hôm nay: báo PM số này kèm các phương án (cắt 12 lát mới thêm, lùi khoảng một tuần, hoặc nhận rủi ro). Sửa gốc: mọi lát thêm vào phải qua người quyết phạm vi và hiện trên burn-up; báo tiến độ so với tổng phạm vi **hiện tại**.
::::

## Tóm tắt

- Báo khoảng kèm độ tin cậy, không báo một con số.
- Walking skeleton rồi lát dọc 0,5–3 ngày.
- PERT: E ≥ M khi lệch phải; điều chưa biết thì spike.
- Quy ngày công ra ngày lịch bằng focus factor.
- Không kịp deadline thì đưa các phương án về phạm vi để PM chọn.

Đọc thêm: [Ước lượng back-of-the-envelope](/posts/uoc-luong-back-of-the-envelope).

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
