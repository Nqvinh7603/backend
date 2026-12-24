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
  wrong:
    - "Model có xu hướng chấm cao câu trả lời của chính nó, nên sự nhất quán ở đây là thiên vị."
    - "Thang càng mịn judge chấm càng dao động; đạt hay không đạt ổn định hơn. Thang nào cũng phải hiệu chỉnh với nhãn người."
    - "Alias tự đổi model thì điểm giữa hai lần chạy không còn so được với nhau. Judge cần ghim phiên bản."
---

## Trả lời ngắn

Chỉ dùng LLM chấm bài (judge) làm cổng merge **sau khi hiệu chỉnh** với nhãn của người: khớp dưới khoảng **80%** thì sửa rubric trước. Judge có **thiên lệch đã biết**.

```mermaid
flowchart TD
  A["Người gán nhãn<br/>50–100 câu"] --> B["Judge chấm cùng tập"]
  B --> C["Đo tỉ lệ khớp"]
  C -->|"dưới ~80%"| D["Sửa rubric"]
  D --> B
  C -->|"đạt"| E["Dùng làm cổng merge"]
```

**3 ý phải nói:**

1. Hiệu chỉnh lại khi đổi model judge.
2. Judge nên khác họ model sinh câu trả lời.
3. Ghim phiên bản model judge.

## 1. Hiệu chỉnh thế nào?

Giống giám khảo mới vào nghề: trước khi cho chấm thi thật, cho chấm thử 50–100 bài đã có điểm của giám khảo lâu năm, lệch nhiều thì hướng dẫn lại.

- Hai người gán đạt/trượt cho 50–100 câu.
- So với judge; khớp dưới ~80% thì sửa rubric.
- Thêm vài case chắc chắn sai để kiểm judge biết nói "trượt".

## 2. Thiên lệch nào và cách giảm?

| Thiên lệch | Giảm bằng |
|---|---|
| Thích câu của chính họ model mình | dùng judge khác họ |
| Thích câu dài | rubric có/không rõ ràng |
| Thích phương án đứng trước | chấm cả hai thứ tự khi so A/B |

## 3. Duy trì judge thế nào?

Ghim phiên bản cụ thể, không dùng alias kiểu "latest"; đổi model judge là chạy hiệu chỉnh lại.

## Câu hỏi nối tiếp

- **Đưa dữ liệu cho judge hay sai chỗ nào?** Thiếu ngữ cảnh gốc hoặc đáp án tham chiếu, judge đoán mò.
- **Thang điểm 1–10 có tốt không?** Kém ổn định; câu hỏi có/không dễ hiệu chỉnh hơn.
- **Bẫy:** "Judge là model mạnh nhất nên tin được ngay." Chưa hiệu chỉnh với người thì không biết nó lệch thế nào.
