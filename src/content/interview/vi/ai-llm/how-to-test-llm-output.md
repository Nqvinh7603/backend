---
title: "Output của LLM là văn bản tự do, không `assertEquals` được. Bạn test một feature dùng LLM thế nào?"
level: mid
access: free
order: 410
subtopic: testing-llm
tags: [llm-evaluation, golden-set, testing, llm-as-judge]
posts: [danh-gia-output-llm]
related: [llm-as-judge-trust-and-calibration, prompt-regression-ci-gate-and-model-alias, llm-call-what-to-measure]
---

## Trả lời ngắn

Tách hai phần: **code quanh LLM** (parse JSON, xử lý lỗi, timeout) test bằng **unit test mock model** như thường; **hành vi của prompt + model** thì đo bằng **tỉ lệ đạt trên một tập vàng** 100–300 case. Mỗi case qua các tầng: **kiểm cứng** (schema, trích nguồn, độ dài), **so tham chiếu** (số, mã), rồi **LLM-as-judge** theo rubric. Cổng merge **so với tỉ lệ của bản đang chạy**, không so với 100%.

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

## Tóm tắt

- Code quanh LLM: unit test thường; hành vi: tỉ lệ đạt trên tập vàng.
- Tập vàng từ log thật, sự cố, ca biên; đáp án do người duyệt.
- Kiểm cứng → so tham chiếu → judge → người chấm mẫu.
- Cổng merge so với bản đang chạy, xem theo slice.

## Câu hỏi nối tiếp

- **Chạy khi nào?** Khi PR đổi prompt, model, cấu hình RAG, và hằng đêm.
- **Chênh 2 điểm có ý nghĩa không?** Chưa chắc (xem mục gập về nhiễu).
- **Bẫy:** "Embedding similarity với đáp án mẫu đủ để quyết định đạt." Câu sai một con số vẫn rất "giống".

::::deep[Nhiễu thống kê của tỉ lệ đạt]
Với 200 case và tỉ lệ thật 92%, độ lệch chuẩn ≈ √(0,92 × 0,08 / 200) ≈ 1,9 điểm, nên mỗi lần chạy có thể ra **89–95%**. Chênh 2 điểm giữa hai bản chưa nói lên gì. Để quyết định: chạy lặp vài lần, so **từng case** giữa hai bản (case nào đổi từ đạt sang trượt), và đặt ngưỡng cổng theo khoảng tin cậy chứ không theo một con số tuyệt đối.
::::
