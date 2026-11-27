---
title: "Output của LLM là văn bản tự do, không `assertEquals` được. Bạn test một feature dùng LLM thế nào?"
level: mid
access: free
order: 290
tags: [llm-evaluation, golden-set, testing, llm-as-judge]
posts: [danh-gia-output-llm]
related: [llm-as-judge-trust-and-calibration, prompt-regression-ci-gate-and-model-alias, llm-call-what-to-measure]
---

## Trả lời ngắn

Tách hai phần: code quanh LLM (parse JSON, xử lý lỗi, timeout) test bằng unit test mock model như thường; hành vi của prompt cộng model thì đo bằng tỉ lệ đạt trên một tập vàng 100-300 case. Mỗi case qua các tầng kiểm: kiểm cứng (schema, trích nguồn, độ dài), so tham chiếu (số, mã), rồi LLM-as-judge theo rubric cho phần còn lại. Cổng merge so với tỉ lệ của bản đang chạy, không so với 100%.

## Giải thích sâu

### Vì sao test truyền thống bất lực

| Tính chất | Hệ quả |
| --- | --- |
| Văn bản tự do | cùng ý, nhiều cách viết |
| Không tất định | cùng input, lần đúng lần sai |
| Thay đổi lan rộng | sửa một câu prompt ảnh hưởng mọi nhóm câu hỏi |

Mock model thì 312 test vẫn xanh trong khi 18% câu trả lời hoàn tiền sai chính sách.

### Tập vàng

- Câu hỏi thật từ log (đã lọc PII), case từ sự cố, case biên do người viết.
- Mỗi case: câu hỏi, ngữ cảnh hoặc chính sách, đáp án hoặc tiêu chí, slice.
- Đáp án do người duyệt; không sinh từ output hiện tại, nếu không tập vàng khoá luôn lỗi đang có.
- Giữ khoảng 20% làm tập ẩn để không "học tủ".

### Tầng kiểm, từ rẻ tới đắt

1. Kiểm cứng: JSON đúng schema, có trích nguồn, không chứa cụm cấm.
2. So tham chiếu: "14 ngày", "SKU-889".
3. LLM-as-judge với rubric có/không. Spring AI có `FactCheckingEvaluator` và `RelevancyEvaluator` cài interface `Evaluator`.
4. Người chấm mẫu để hiệu chỉnh judge.

Kết quả xem theo slice; con số tổng hay che mất một slice nhỏ giảm mạnh.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nhắc nhiễu: 200 case với tỉ lệ thật 92% thì mỗi lần chạy có thể ra 89-95%; chênh 2 điểm chưa nói lên gì.
- Nối tiếp: "Chạy khi nào?" → khi PR đổi prompt, model, cấu hình RAG, và hằng đêm.
- **Hiểu lầm thường gặp:** embedding similarity với đáp án mẫu đủ để quyết định đạt. Câu sai một con số vẫn rất "giống".
