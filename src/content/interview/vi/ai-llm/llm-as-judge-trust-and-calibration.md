---
title: "Bạn tin LLM-as-judge tới mức nào, và làm sao biết judge của mình đáng tin?"
level: senior
access: pro
order: 620
subtopic: testing-llm
tags: [llm-as-judge, llm-evaluation, bias, calibration]
posts: [danh-gia-output-llm]
related: [how-to-test-llm-output, prompt-regression-ci-gate-and-model-alias, llm-prompt-content-logging-pii]
---

## Trả lời ngắn

Chỉ dùng judge làm **cổng merge sau khi đã hiệu chỉnh**: hai người gán nhãn đạt/trượt cho **50–100** câu trả lời, chạy judge trên cùng tập, đo **tỉ lệ khớp**. Dưới khoảng **80%** thì sửa rubric trước. Judge có **thiên lệch đã biết**: thích câu dài, thích câu của chính model mình, nghiêng theo vị trí khi so A/B, thang điểm trôi; nên dùng **rubric có/không**, **model khác họ** và **chấm hai thứ tự**.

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

## Tóm tắt

- Hiệu chỉnh với nhãn người trước khi tin judge.
- Khớp dưới ~80% thì sửa rubric.
- Rubric có/không, judge khác họ, chấm hai thứ tự.
- Có case đối chứng sai để chắc judge biết nói "trượt".

## Câu hỏi nối tiếp

- **Đo khớp bằng gì khi lớp lệch nhiều?** Cohen's kappa thay cho tỉ lệ khớp thô.
- **Judge cùng model cho rẻ?** Rẻ hơn nhưng tự ưu tiên; ít nhất phải đo khớp với người.
- **Bẫy:** "Prompt judge 'câu trả lời này có tốt không, cho điểm 1–10' là đủ." Thang mơ hồ, điểm trôi, không hiệu chỉnh được.

::::deep[Vì sao tỉ lệ khớp thô đánh lừa]
Nếu 90% câu trả lời thật sự đạt, một judge **luôn nói "đạt"** cũng khớp 90% với người, dù vô dụng. Cohen's kappa trừ đi phần khớp do may rủi: κ = (khớp quan sát − khớp kỳ vọng) / (1 − khớp kỳ vọng). Judge "luôn đạt" có κ = 0. Vì vậy tập hiệu chỉnh nên có đủ case trượt, và báo cả κ lẫn tỉ lệ bắt được case trượt (recall trên lớp "trượt").
::::
