---
title: "Output của LLM là văn bản tự do, không `assertEquals` được. Bạn test một feature dùng LLM thế nào?"
level: mid
access: free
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
---

## Trả lời ngắn

Tách hai phần: **code quanh LLM** test bằng **unit test mock model** như thường; **hành vi prompt + model** đo bằng **tỉ lệ đạt trên tập vàng** 100–300 case, và cổng merge **so với bản đang chạy**, không so với 100%.

```mermaid
flowchart TD
  P["PR đổi prompt, model"] --> G["Chạy tập vàng<br/>100–300 case"]
  G --> H["Kiểm cứng: schema, nguồn"]
  H --> R["So tham chiếu: số, mã"]
  R --> J["LLM-as-judge theo rubric"]
  J -->|"so bản đang chạy"| M["Cổng merge"]
```

**3 ý phải nói:**

1. **Code quanh LLM** (parse JSON, lỗi, timeout): unit test mock model; **hành vi**: tỉ lệ đạt trên tập vàng.
2. **Tập vàng** lấy từ log thật, sự cố, ca biên; đáp án do **người duyệt**.
3. Kiểm từ rẻ tới đắt: **kiểm cứng → so tham chiếu → judge → người chấm mẫu**; xem kết quả theo **slice**.

## 1. Vì sao test truyền thống bất lực?

| Tính chất | Hệ quả |
|---|---|
| Văn bản tự do | Cùng ý, nhiều cách viết |
| Không tất định | Cùng input, lần đúng lần sai |
| Thay đổi lan rộng | Sửa một câu prompt ảnh hưởng mọi nhóm câu hỏi |

Mock model thì **312 test vẫn xanh** trong khi **18%** câu trả lời hoàn tiền sai chính sách.

## 2. Tập vàng xây thế nào?

- Câu hỏi **thật từ log** (đã lọc PII), case từ **sự cố**, case **biên** do người viết.
- Mỗi case: câu hỏi, ngữ cảnh hoặc chính sách, đáp án hoặc tiêu chí, **slice** (nhóm câu hỏi).
- Đáp án **do người duyệt**; không sinh từ output hiện tại, nếu không tập vàng **khoá luôn lỗi đang có**.
- Giữ ~**20% làm tập ẩn** để không "học tủ".

## 3. Các tầng kiểm, từ rẻ tới đắt?

1. **Kiểm cứng**: JSON đúng schema, có trích nguồn, không chứa cụm cấm.
2. **So tham chiếu**: "14 ngày", "SKU-889".
3. **LLM-as-judge** với rubric có/không; Spring AI có `FactCheckingEvaluator`, `RelevancyEvaluator` cài interface `Evaluator`.
4. **Người chấm mẫu** để hiệu chỉnh judge.

Xem kết quả **theo slice**: con số tổng hay che một slice nhỏ giảm mạnh.

## Câu hỏi nối tiếp

- **Chạy khi nào?** Khi PR đổi prompt, model, cấu hình RAG, và hằng đêm.
- **Chênh 2 điểm có ý nghĩa không?** Chưa chắc (xem mục gập về nhiễu).
- **Bẫy:** "Embedding similarity với đáp án mẫu đủ để quyết định đạt." Câu sai một con số vẫn rất "giống".

::::deep[Nhiễu thống kê của tỉ lệ đạt]
Với 200 case và tỉ lệ thật 92%, độ lệch chuẩn ≈ √(0,92 × 0,08 / 200) ≈ 1,9 điểm, nên mỗi lần chạy có thể ra **89–95%**. Chênh 2 điểm giữa hai bản chưa nói lên gì. Để quyết định: chạy lặp vài lần, so **từng case** giữa hai bản (case nào đổi từ đạt sang trượt), và đặt ngưỡng cổng theo khoảng tin cậy chứ không theo một con số tuyệt đối.
::::
