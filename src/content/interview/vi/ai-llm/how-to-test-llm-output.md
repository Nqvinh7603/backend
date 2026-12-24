---
title: "Output của LLM là văn bản tự do, không `assertEquals` được. Bạn test một feature dùng LLM thế nào?"
level: mid
access: pro
order: 610
subtopic: testing-llm
tags: [llm-evaluation, golden-set, testing, llm-as-judge]
posts: [danh-gia-output-llm]
related: [llm-as-judge-trust-and-calibration, prompt-regression-ci-gate-and-model-alias, llm-call-what-to-measure]
quiz:
  question: "Bạn sửa prompt của tính năng tóm tắt dùng LLM. Cổng merge nào hợp lý?"
  options:
    - "`assertEquals` output với một câu tóm tắt mẫu cố định"
    - "Bắt buộc tập vàng đạt 100% mới được merge"
    - "So tỉ lệ đạt trên tập vàng với bản đang chạy, không cho giảm"
    - "Chỉ unit test mock model, vì output LLM không test được"
  answer: 2
  why: "Output tự do nên đo bằng tỉ lệ đạt trên tập vàng, và cổng so với bản đang chạy chứ không đòi 100%. Unit test mock model chỉ kiểm code quanh LLM, không kiểm hành vi của prompt."
  wrong:
    - "Mỗi lần gọi model viết một kiểu, nên bản tóm tắt đúng vẫn khác chuỗi mẫu và test đỏ oan."
    - "Tập vàng luôn có vài case khó hoặc nhiễu; đòi 100% thì không bản nào merge được, kể cả bản tốt hơn."
    - "Unit test mock model vẫn cần, nhưng chỉ kiểm code quanh LLM; prompt vừa sửa không hề được chạy."
---

## Trả lời ngắn

**Code quanh LLM** test bằng **unit test mock model**; **hành vi của prompt** đo bằng **tỉ lệ đạt trên tập vàng** 100–300 case, so với **bản đang chạy**.

```mermaid
flowchart TD
  P["PR đổi prompt, model"] --> G["Chạy tập vàng<br/>100–300 case"]
  G --> H["Kiểm cứng: schema, nguồn"]
  H --> R["So tham chiếu: số, mã"]
  R --> J["LLM-as-judge theo rubric"]
  J -->|"so bản đang chạy"| M["Cổng merge"]
```

**3 ý phải nói:**

1. Không đòi 100%, đòi không tệ hơn bản cũ.
2. Tập vàng lấy từ log thật, do người duyệt.
3. Kiểm từ rẻ tới đắt.

## 1. Vì sao test truyền thống bất lực?

Giống chấm bài văn: không có một đáp án đúng duy nhất để so `assertEquals`. Output tự do và thay đổi mỗi lần chạy, nên phải chấm theo tiêu chí trên nhiều bài.

## 2. Tập vàng xây thế nào?

- Lấy câu hỏi thật từ log, các sự cố đã gặp, ca biên.
- Mỗi case có tiêu chí đạt do người duyệt.
- Chia theo nhóm (slice): ngôn ngữ, độ dài, loại câu hỏi, để thấy chỗ tụt.

## 3. Các tầng kiểm, từ rẻ tới đắt?

| Tầng | Ví dụ | Chi phí |
|---|---|---|
| Kiểm cứng | JSON hợp lệ, có trường bắt buộc | rất rẻ |
| So tham chiếu | chứa ý chính, không chứa từ cấm | rẻ |
| LLM chấm (judge) | đánh giá theo rubric | vừa |
| Người chấm mẫu | duyệt một phần kết quả | đắt |

## Câu hỏi nối tiếp

- **Cổng merge đặt thế nào?** Tỉ lệ đạt không thấp hơn bản đang chạy quá ngưỡng cho phép.
- **Unit test mock model kiểm được gì?** Parse output, xử lý lỗi, timeout; không kiểm chất lượng prompt.
- **Bẫy:** "Mock model rồi assert là đã test prompt." Mock chỉ kiểm code quanh LLM, không kiểm hành vi của prompt.
