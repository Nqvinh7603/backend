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
    - "Mỗi lần gọi model viết một kiểu, nên bản tóm tắt đúng vẫn khác chuỗi mẫu và test đỏ dù không có lỗi."
    - "Tập vàng luôn có vài case khó hoặc nhiễu; đòi 100% thì không bản nào merge được, kể cả bản tốt hơn."
    - "Unit test mock model vẫn cần, nhưng chỉ kiểm code quanh LLM; prompt vừa sửa không hề được chạy."
---

## Trả lời ngắn

Code quanh LLM thì unit test với model giả. Prompt thì chạy trên tập vàng 100–300 case, đo tỉ lệ đạt rồi so với bản đang chạy.

```mermaid
flowchart TD
  P["PR đổi prompt, model"] --> G["Chạy tập vàng<br/>100–300 case"]
  G --> H["Kiểm cứng: schema, nguồn"]
  H --> R["So tham chiếu: số, mã"]
  R --> J["LLM-as-judge theo rubric"]
  J -->|"so bản đang chạy"| M["Cổng merge"]
```

**3 ý phải nói:**

1. Chỉ đòi không tệ hơn bản đang chạy.
2. Tập vàng lấy từ log thật, có người duyệt.
3. Kiểm cách rẻ trước, cách đắt sau.

## 1. Vì sao `assertEquals` không hợp với output LLM

Cùng một email khiếu nại, lần đầu model viết "Khách đòi hoàn 200.000 đồng vì giao thiếu", lần sau viết "Đơn giao thiếu, khách yêu cầu hoàn 200.000 đồng". `assertEquals` với câu nào thì câu kia cũng đỏ.

Nên kiểm thứ khác: có đủ số tiền, đúng lý do, và có bịa thêm gì không. Chấm nhiều case rồi lấy tỉ lệ.

## 2. Lấy tập vàng từ log thật

Lấy câu hỏi người dùng đã gửi thật (che dữ liệu cá nhân trước), các sự cố đã gặp và vài ca biên. Mỗi case ghi tiêu chí đạt, do người duyệt. Gắn nhãn ngôn ngữ, độ dài, loại câu hỏi, vì tỉ lệ chung có thể đứng yên trong khi riêng nhóm tiếng Anh tụt hẳn.

## 3. Thứ tự chấm: code, LLM-as-judge, người

1. Code kiểm JSON hợp lệ, đủ trường bắt buộc.
2. Code so với đáp án tham chiếu: đúng số tiền, đúng mã đơn, không có từ cấm.
3. Một LLM khác chấm theo rubric những thứ code không đọc được, như giọng văn.
4. Người đọc lại một phần nhỏ.

Case đã trượt ở bước 1 thì khỏi tốn tiền gọi LLM chấm.

## Câu hỏi nối tiếp

- **Đặt cổng merge ở mức nào?** So với bản đang chạy, cho dao động trong một ngưỡng nhỏ. Đòi 100% thì vài case khó sẽ chặn cả bản tốt hơn.
- **Unit test với model giả kiểm được gì?** Parse output, xử lý lỗi, timeout.
- **Bẫy:** Mock model trả về câu mẫu rồi assert câu mẫu đó. Prompt vừa sửa chưa hề được chạy, sửa hỏng cũng vẫn xanh.
