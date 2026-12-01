---
title: "Bạn tin LLM-as-judge tới mức nào, và làm sao biết judge của mình đáng tin?"
level: senior
access: pro
order: 620
subtopic: testing-llm
tags: [llm-as-judge, llm-evaluation, bias, calibration]
posts: [danh-gia-output-llm]
related: [how-to-test-llm-output, prompt-regression-ci-gate-and-model-alias, llm-prompt-content-logging-pii]
quiz:
  question: "Bạn muốn dùng LLM-as-judge làm cổng merge. Bước nào phải làm trước khi tin nó?"
  options:
    - "Dùng cùng model sinh câu trả lời làm judge để chấm nhất quán"
    - "Cho người gán nhãn 50–100 câu và so độ khớp với judge"
    - "Cho judge chấm thang 1–10 để có nhiều sắc thái hơn"
    - "Dùng alias model mới nhất cho judge để luôn có bản tốt nhất"
  answer: 1
  why: "Judge chỉ đáng tin sau khi hiệu chỉnh với nhãn người (khớp dưới khoảng 80% thì sửa rubric). Cùng họ model dễ thiên vị câu của chính nó, và phải ghim phiên bản judge chứ không dùng alias."
---

## Trả lời ngắn

Chỉ dùng judge làm cổng merge **sau khi đã hiệu chỉnh** với nhãn của người: khớp dưới khoảng **80%** thì sửa rubric trước. Judge có **thiên lệch đã biết**, nên phải thiết kế để giảm.

```mermaid
flowchart TD
  A["Người gán nhãn<br/>50–100 câu"] --> B["Judge chấm cùng tập"]
  B --> C["Đo tỉ lệ khớp"]
  C -->|"dưới ~80%"| D["Sửa rubric"]
  D --> B
  C -->|"đạt"| E["Dùng làm cổng merge"]
```

**3 ý phải nói:**

1. **Hiệu chỉnh trước khi tin**: hai người gán đạt/trượt cho **50–100** câu, so với judge; hiệu chỉnh lại khi **đổi model judge**.
2. Giảm thiên lệch bằng **rubric có/không**, **judge khác họ** model sinh câu trả lời, **chấm cả hai thứ tự** khi so A/B.
3. Có **case đối chứng sai** để chắc judge biết nói "trượt"; **ghim phiên bản** model judge.

## 1. Bốn thiên lệch và cách giảm?

| Thiên lệch | Giảm bằng |
|---|---|
| Thích câu dài | Tiêu chí "ngắn gọn", giới hạn độ dài ở tầng kiểm cứng |
| Thích chính mình | Judge khác họ với model sinh câu trả lời |
| Vị trí | Chấm cả hai thứ tự, chỉ tính khi cùng kết luận |
| Thang điểm trôi | Câu hỏi có/không theo từng tiêu chí, không thang 1–10 |

## 2. Lỗi hay gặp khi đưa dữ liệu cho judge?

`FactCheckingEvaluator` của Spring AI kiểm **"claim"** (`responseContent`) có được **"document"** (`userText`) ủng hộ không.

```java
new EvaluationRequest(answer, List.of(), answer)          // sai: câu trả lời tự ủng hộ chính nó
new EvaluationRequest(c.policyText(), List.of(), answer)  // đúng: so với chính sách
```

- Bản đầu **luôn xanh**.
- Bắt bằng **case đối chứng**: câu trả lời sai cố định, assert judge trả `isPass() == false`. Harness đánh giá cũng cần **một test đỏ trước**.

## 3. Duy trì judge thế nào?

- **Hiệu chỉnh lại** mỗi khi đổi model judge.
- **Ghim phiên bản** model judge; alias đổi ngầm làm điểm trôi.
- **Ghi lý do** của judge cho case trượt để người đọc nhanh.

## Câu hỏi nối tiếp

- **Đo khớp bằng gì khi lớp lệch nhiều?** Cohen's kappa thay cho tỉ lệ khớp thô.
- **Judge cùng model cho rẻ?** Rẻ hơn nhưng tự ưu tiên; ít nhất phải đo khớp với người.
- **Bẫy:** "Prompt judge 'câu trả lời này có tốt không, cho điểm 1–10' là đủ." Thang mơ hồ, điểm trôi, không hiệu chỉnh được.

::::deep[Vì sao tỉ lệ khớp thô đánh lừa]
Nếu 90% câu trả lời thật sự đạt, một judge **luôn nói "đạt"** cũng khớp 90% với người, dù vô dụng. Cohen's kappa trừ đi phần khớp do may rủi: κ = (khớp quan sát − khớp kỳ vọng) / (1 − khớp kỳ vọng). Judge "luôn đạt" có κ = 0. Vì vậy tập hiệu chỉnh nên có đủ case trượt, và báo cả κ lẫn tỉ lệ bắt được case trượt (recall trên lớp "trượt").
::::
