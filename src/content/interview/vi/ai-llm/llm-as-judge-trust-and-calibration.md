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

Tin tới mức nó khớp với người. So judge với nhãn người trên 50–100 câu; khớp dưới khoảng 80% thì sửa rubric, chưa cho làm cổng merge.

```mermaid
flowchart TD
  A["Người gán nhãn<br/>50–100 câu"] --> B["Judge chấm cùng tập"]
  B --> C["Đo tỉ lệ khớp"]
  C -->|"dưới ~80%"| D["Sửa rubric"]
  D --> B
  C -->|"đạt"| E["Dùng làm cổng merge"]
```

**3 ý phải nói:**

1. Đổi model judge thì hiệu chỉnh lại.
2. Judge nên khác họ với model trả lời.
3. Ghim phiên bản model judge.

## 1. Hiệu chỉnh judge bằng nhãn của người

Mở một bảng tính, mỗi dòng một câu trả lời của bot. Hai người chấm đạt hay trượt, chỗ nào lệch nhau thì bàn lại cho thống nhất. Cột bên cạnh là điểm của judge cho cùng câu đó.

Khớp 70 trên 100 dòng thì đọc 30 dòng lệch. Thường rubric viết mơ hồ, ví dụ "trả lời đầy đủ" mà không nói đầy đủ gồm những gì. Sửa rubric, chấm lại, tới khi qua ngưỡng.

## 2. Ba kiểu thiên vị của LLM-as-judge

- Nương tay với câu do model cùng họ viết. Dùng judge của họ khác.
- Cho câu dài điểm cao. Viết rubric thành các câu có/không, như "có nêu đúng số tiền không?".
- Khi so A với B, thích phương án đứng trước. Chấm hai lượt, lượt sau đảo thứ tự.

## 3. Ghim phiên bản model judge

Không ai sửa prompt mà điểm vẫn có thể tụt, khi judge trỏ vào một alias kiểu "latest": nhà cung cấp đổi model phía sau, cách chấm đổi theo. Ghim phiên bản cụ thể. Muốn nâng cấp judge thì chạy lại bộ 50–100 câu trước.

## Câu hỏi nối tiếp

- **Judge cần được đưa những gì?** Câu hỏi, ngữ cảnh gốc và đáp án tham chiếu nếu có. Thiếu thì nó phải đoán.
- **Chấm thang 1–10 có hơn không?** Kém ổn định hơn, vì khó nói rõ điểm 6 khác điểm 7 ở đâu. Đạt/trượt dễ hiệu chỉnh.
- **Bẫy:** Chỉ nhìn tỉ lệ khớp. Nếu 90 trên 100 câu vốn đạt, judge lúc nào cũng nói "đạt" vẫn khớp 90%. Phải trộn đủ câu sai và xem nó bắt được mấy câu.
