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

:::summary
```mermaid
flowchart LR
  P["Thực tế cảm nhận"] -- "khoảng cách = vấn đề" --> E["Thực tế kỳ vọng"]
  S1["Đổi thực tế"] -.-> P
  S2["Đổi cảm nhận"] -.-> P
  S3["Điều chỉnh kỳ vọng"] -.-> E
```

- Vấn đề = khoảng cách giữa thực tế **một stakeholder cảm nhận** và thực tế họ **kỳ vọng**.
- Ba cách đóng: đổi thực tế (thường đắt nhất), đổi cảm nhận, điều chỉnh kỳ vọng.
- **Problem statement**: một câu có stakeholder và con số, không mở đầu bằng tên công nghệ.
- **5 Whys** dừng ở thứ sửa được ở mức hệ thống, không dừng ở "lỗi do người".
- Review hệ phân tán bằng năm câu: order, duplication, relationship, direction, consistency.

**Đọc tiếp nếu:** câu đầu tiên trong cuộc họp thiết kế của team bạn thường là tên một công nghệ.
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

## 1. Vấn đề

Sếp nói "báo cáo doanh thu chậm quá, em xem dùng Elasticsearch được không". Đo ra báo cáo tháng mất **45 giây**, kế toán chấp nhận số liệu chậm 1 giờ. Một bảng tổng hợp cập nhật mỗi giờ đưa nó xuống dưới 5 giây, không thêm hệ thống nào.

## 2. Ý chính

Junior nhận ticket và làm nó chạy. Senior nhận một *tình huống* ("khách than chậm", "chi phí cloud gấp đôi") và tự tìm vấn đề thật là gì, của ai. Vấn đề luôn là *của ai đó*, và cảm nhận không phải thực tế khách quan: spinner trống quay 3 giây bị chê "chậm" dù API chỉ mất 800 ms.

Ví dụ thang máy: toà nhà hai thang, sáng nào cũng quá tải. **Causal diagram** (sơ đồ nhân quả) phân rã "nhân viên bực" thành *chờ lâu* VÀ *không có gì làm khi chờ*; lá của cây là các giải pháp để so chi phí.

| Hướng | Ví dụ thang máy | Chi phí | Trong phần mềm |
| --- | --- | --- | --- |
| Capacity | lắp thêm thang | rất cao, tháng tới năm | scale out, máy to hơn |
| Demand | giãn giờ chấm công 8:00–9:30 | gần như 0 | rate limit, queue san tải, batch lệch giờ |
| Perception | gương, TV ở sảnh | thấp | skeleton UI, `202 Accepted` kèm trạng thái job |

Thứ tự hay dùng: san demand trước, đổi perception phần còn lại, tăng capacity khi đã đo và hai cách kia không đủ.

### 2.1 Khi nào dùng công cụ nào?

| Công cụ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Problem statement | mọi yêu cầu bắt đầu bằng tên công nghệ | sự cố đang cháy: rollback trước, hỏi sau |
| Causal diagram | triệu chứng có nhiều nguyên nhân VÀ/HOẶC | lỗi một dòng đã rõ |
| 5 Whys | tìm gốc sau sự cố | dừng ở "dev A quên kiểm tra" |
| 80/20 (Pareto) | nhiều nhánh, cần chọn 20% gây 80% thời gian chờ | các nhánh ngang nhau |
| Seven-So-What ("rồi sao?") | lường hệ quả xấu của một giải pháp | trước khi định nghĩa xong vấn đề |

Ba bẫy hay gặp: **nhảy vào giải pháp sớm** ("dùng Kafka"), **giải sai vấn đề** (tối ưu query 400 → 120 ms trong khi người dùng chờ 6 MB JavaScript), **không mở rộng** (team chỉ biết Java nên mọi thứ thành "thêm một service Java").

## 3. Trong thực tế

Problem statement viết trước khi bàn công nghệ, theo checklist: mục tiêu, phạm vi, ràng buộc, giả định, stakeholder, câu hỏi thật.

```text
Stakeholder: kế toán (xem hằng ngày), giám đốc tài chính (xem cuối tháng).
Thực tế:     báo cáo tháng mất 45 s, 3 ngày cuối tháng.
Kỳ vọng:     dưới 5 s; số liệu chậm tối đa 1 giờ là chấp nhận được (cần xác nhận).
Phạm vi:     chỉ báo cáo doanh thu.
Ràng buộc:   không thêm hệ thống mới trong quý này; dữ liệu trên PostgreSQL.
Giả định:    chậm do query (chưa đo), không do bước xuất Excel.
Câu hỏi thật: "dùng Elasticsearch" là phương án; mục tiêu là "báo cáo tháng dưới 5 s".
```

Bug "không tái hiện được" hay nằm ở **input ẩn** (config, timezone của JVM, cache); sự cố lan rộng hay nằm ở **output ẩn** (event, email, side effect).

::::deep[Năm câu hỏi review hệ phân tán]
| Mục | Câu hỏi | Ví dụ lỗi |
| --- | --- | --- |
| **Order** | Thứ tự có được đảm bảo, trong phạm vi nào? | `OrderCancelled` đến trước `OrderCreated` vì khác partition |
| **Duplication** | Chạy hai lần thì sao? | Retry tạo hai payment; Kafka at-least-once xử lý trùng |
| **Relationship** | Ai sở hữu dữ liệu, xoá một bên thì sao? | Hai service cùng ghi một bảng |
| **Direction** | Ai gọi ai, có vòng không? | A gọi B, B gọi lại A, vòng timeout |
| **Consistency** | Sync hay async, lệch bao lâu? | Đọc replica ngay sau ghi, không thấy thay đổi của mình |

Soát thêm ba thứ trong đầu: **misconception** (nghĩ `@Transactional` bao luôn việc gửi Kafka), **assumption** ("client không bao giờ retry") và **expectation** không nói ra ("realtime" có khi là "trước 9 giờ sáng"). Dán năm câu vào template design doc hoặc PR.
::::

## 4. Làm việc với AI

AI đề xuất giải pháp rất nhanh, nên bẫy "nhảy vào giải pháp sớm" càng dễ mắc. Bắt nó định nghĩa vấn đề trước.

**Giao cho AI:** vẽ causal diagram từ mô tả sự cố, liệt kê giả định chưa kiểm, chạy Seven-So-What trên một đề xuất.

**Tự kiểm trong output AI viết:**

- [ ] Có problem statement với stakeholder và con số trước mọi tên công nghệ.
- [ ] Có ít nhất một phương án demand hoặc perception, không chỉ capacity.
- [ ] Mỗi giả định có cách kiểm (số đo, query, log).
- [ ] 5 Whys kết thúc ở thứ sửa được ở mức hệ thống (test, constraint, checklist, alert).

```text
Đây là mô tả tình huống. Đừng đề xuất công nghệ vội.
1. Viết problem statement: stakeholder, thực tế đo được, kỳ vọng có số, phạm vi, ràng buộc.
2. Liệt kê giả định chưa kiểm và cách kiểm từng cái.
3. Đề xuất một phương án cho mỗi nhóm: capacity, demand, perception; so chi phí.
```

## 5. Bài tập

### Bài 1: 5 Whys cho email trùng

Job gửi email nhắc lịch gửi trùng cho khách ba lần trong một đêm. Làm 5 Whys tới nguyên nhân gốc sửa được ở mức hệ thống.

::::deep[Lời giải Bài 1]
- Vì sao gửi ba lần? Ba pod đều chạy job.
- Vì sao? `@Scheduled` chạy trên mọi instance; tuần trước HPA scale từ 1 lên 3 pod.
- Vì sao không ai phát hiện? Môi trường test chỉ có 1 pod.
- Vì sao job không chống trùng? Thiết kế giả định "chỉ có một instance".

Gốc: giả định số instance không được ghi lại và không được kiểm. Sửa: khoá phân tán cho job (ShedLock) **và** đánh dấu đã gửi theo `reminder_id` với unique constraint, để mọi lần chạy lặp đều vô hại. Thêm "chạy trên N instance thì sao?" vào checklist review (mục Duplication).
::::

### Bài 2: Chọn hướng cho "app chậm lúc 9 giờ sáng"

Người dùng than "app chậm" khoảng 8:45–9:30 mỗi sáng. AI đề xuất tăng gấp đôi số pod. Đưa ít nhất một phương án cho mỗi nhóm capacity, demand, perception, và nói khi nào tăng pod là đúng.

::::deep[Lời giải Bài 2]
- **Capacity:** thêm index cho query nặng nhất, tăng pod hoặc connection pool.
- **Demand:** dời job đồng bộ hay batch đang chạy 9:00 sang giờ khác; thêm jitter cho TTL cache để không hết hạn cùng lúc; rate limit client gọi dồn.
- **Perception:** skeleton UI, tải phần quan trọng trước, kết quả từng phần.

Đo trước: nếu CPU pod 90% và query nhanh thì tăng pod là đúng. Nếu DB là nút thắt, thêm pod chỉ làm DB tệ hơn; nếu một batch 9:00 chiếm tải, san demand rẻ hơn nhiều.
::::

## Tóm tắt

- Vấn đề là khoảng cách giữa cảm nhận và kỳ vọng của một người cụ thể.
- Ba cách đóng: đổi thực tế, đổi cảm nhận, điều chỉnh kỳ vọng; capacity thường đắt nhất.
- Problem statement có stakeholder và con số, trước tên công nghệ.
- 5 Whys không dừng ở "lỗi do người".
- Review phân tán: order, duplication, relationship, direction, consistency.

Đọc thêm: [Phần 2: Phân tích trade-off](/posts/phan-tich-trade-off-nhu-senior).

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
