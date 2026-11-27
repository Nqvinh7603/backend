---
title: "Bạn tin LLM-as-judge tới mức nào, và làm sao biết judge của mình đáng tin?"
level: senior
access: pro
order: 300
tags: [llm-as-judge, llm-evaluation, bias, calibration]
posts: [danh-gia-output-llm]
related: [how-to-test-llm-output, prompt-regression-ci-gate-and-model-alias, llm-prompt-content-logging-pii]
---

## Trả lời ngắn

Tôi chỉ dùng judge làm cổng merge sau khi đã hiệu chỉnh: hai người gán nhãn đạt/trượt cho 50-100 câu trả lời, chạy judge trên cùng tập, đo tỉ lệ khớp. Dưới khoảng 80% thì sửa rubric trước. Judge có thiên lệch đã biết: thích câu dài, thích câu của chính model mình, nghiêng theo vị trí khi so A/B, thang điểm trôi; nên dùng rubric có/không, model khác họ và chấm hai thứ tự.

## Giải thích sâu

### Bốn thiên lệch và cách giảm

| Thiên lệch | Giảm bằng |
| --- | --- |
| Thích câu dài | tiêu chí "ngắn gọn", giới hạn độ dài ở tầng kiểm cứng |
| Thích chính mình | judge khác họ với model sinh câu trả lời |
| Vị trí | chấm cả hai thứ tự, chỉ tính khi cùng kết luận |
| Thang điểm trôi | câu hỏi có/không theo từng tiêu chí, không thang 1-10 |

### Đưa đúng dữ liệu cho judge

`FactCheckingEvaluator` của Spring AI kiểm "claim" (`responseContent`) có được "document" (`userText`) ủng hộ không. Một lỗi hay gặp:

```java
new EvaluationRequest(answer, List.of(), answer)   // câu trả lời tự ủng hộ chính nó
new EvaluationRequest(c.policyText(), List.of(), answer)  // đúng: so với chính sách
```

Bản đầu luôn xanh. Cách bắt: thêm case đối chứng có câu trả lời sai cố định và assert judge trả `isPass() == false`. Harness đánh giá cũng cần một test đỏ trước.

### Duy trì

- Chạy lại hiệu chỉnh mỗi khi đổi model judge.
- Ghim phiên bản model judge; alias đổi ngầm làm điểm trôi.
- Ghi lý do của judge cho các case trượt để người đọc nhanh.

## Mẹo trả lời / Câu hỏi nối tiếp

- Có thể nêu Cohen's kappa thay cho tỉ lệ khớp thô khi lớp đạt/trượt lệch nhiều.
- Nối tiếp: "Judge cùng model rẻ hơn?" → rẻ hơn nhưng thiên lệch tự ưu tiên; ít nhất phải đo khớp với người.
- **Hiểu lầm thường gặp:** prompt judge "câu trả lời này có tốt không, cho điểm 1-10" là đủ.
