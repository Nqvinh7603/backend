---
title: "Không ai đổi prompt hay code nhưng bản đánh giá đêm qua giảm từ 94% xuống 90%, riêng slice câu không dấu giảm 91% xuống 64%. Bạn chẩn đoán và đặt cổng CI thế nào?"
level: senior
access: pro
order: 530
subtopic: testing-llm
tags: [llm-evaluation, ci, regression-test, model-versioning]
posts: [danh-gia-output-llm]
related: [how-to-test-llm-output, llm-as-judge-trust-and-calibration, llm-cost-spike-investigation]
---

## Trả lời ngắn

Xem **`gen_ai.response.model`** trong trace trước: nếu đổi sang một bản có ngày mới thì cấu hình đang gọi model **qua alias** và provider đã chuyển alias. Việc ngay: **ghim lại phiên bản có ngày cụ thể**. Lâu dài: **luôn ghim model**, nâng model là **một PR có chạy tập vàng đầy đủ**, cổng merge **so với baseline theo từng slice**, và **cảnh báo khi model trả về khác giá trị mong đợi**.

## 1. Vì sao nghi alias?

- **Không có thay đổi trong repo**, nhưng **chỉ một slice giảm mạnh**: dấu hiệu model khác, không phải nhiễu.
- Alias như `-latest` hay tên không ngày **trỏ sang bản mới theo lịch của provider**: đó là **một lần deploy bạn không làm**.

## 2. Cổng CI thiết kế thế nào?

| Khi nào | Chạy gì |
|---|---|
| Mọi PR | Unit test code quanh LLM, mock model |
| PR đổi prompt, model, cấu hình RAG | Kiểm cứng trên toàn tập vàng, judge trên slice bị ảnh hưởng |
| Hằng đêm trên nhánh chính | Toàn tập vàng, mọi slice, có judge |

Quy tắc chặn: **"không slice nào giảm quá 3 điểm và tổng không giảm"** so với baseline, thay vì ngưỡng tuyệt đối 95%. Ngưỡng tuyệt đối làm nhiễu **chặn oan** PR không liên quan, và team học cách **chạy lại tới khi xanh**.

## 3. Giảm nhiễu thế nào?

- Chạy mỗi case **2–3 lần lấy đa số** khi tỉ lệ sát ngưỡng.
- Đánh giá ở **cùng `temperature`** với production.
- Chi phí: 200 case × 2 call × 3 lần ≈ **1.200 call** mỗi lần chạy, đủ rẻ để chạy đêm.

## Tóm tắt

- Chất lượng tụt mà repo không đổi: kiểm `gen_ai.response.model`.
- Luôn ghim model có ngày; nâng model qua PR có tập vàng.
- Cổng so với baseline theo slice, không ngưỡng tuyệt đối.
- Lặp case sát ngưỡng, cùng temperature với production.

## Câu hỏi nối tiếp

- **Gắn với observability thế nào?** Alert khi `gen_ai.response.model` khác giá trị ghim.
- **Feature rủi ro cao?** Chạy judge trên toàn tập cho mọi PR đổi prompt.
- **Bẫy:** "Không ai sửa code thì chất lượng không đổi." Alias model đổi là một lần deploy ngầm.

::::deep[Bổ sung tập vàng khi một slice mỏng]
Slice nhỏ (ví dụ câu hỏi tiếng Việt không dấu, chỉ 8 case) dao động mạnh: một case đổi là lệch 12 điểm, cổng hoặc chặn oan hoặc bỏ sót. Thêm case thật từ log cho slice đó (lọc PII, đáp án do người duyệt) tới vài chục case, hoặc gộp slice quá nhỏ khi đặt ngưỡng nhưng vẫn báo riêng để người xem.
::::
