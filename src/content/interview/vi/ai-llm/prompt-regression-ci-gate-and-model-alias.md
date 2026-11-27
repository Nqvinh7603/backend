---
title: "Không ai đổi prompt hay code nhưng bản đánh giá đêm qua giảm từ 94% xuống 90%, riêng slice câu không dấu giảm 91% xuống 64%. Bạn chẩn đoán và đặt cổng CI thế nào?"
level: senior
access: pro
order: 310
tags: [llm-evaluation, ci, regression-test, model-versioning]
posts: [danh-gia-output-llm]
related: [how-to-test-llm-output, llm-as-judge-trust-and-calibration, llm-cost-spike-investigation]
---

## Trả lời ngắn

Tôi xem `gen_ai.response.model` trong trace trước: nếu đổi sang một bản có ngày mới thì cấu hình đang gọi model qua alias và provider đã chuyển alias. Việc ngay là ghim lại phiên bản có ngày cụ thể. Về lâu dài: luôn ghim model, nâng model là một PR có chạy tập vàng đầy đủ, cổng merge so với baseline theo từng slice, và cảnh báo khi model trả về khác giá trị mong đợi.

## Giải thích sâu

### Vì sao là alias

- Không có thay đổi trong repo, nhưng chỉ một slice giảm mạnh: dấu hiệu model khác, không phải nhiễu.
- Alias như `-latest` hay tên không ngày trỏ sang bản mới theo lịch của provider. Đó là một lần deploy bạn không làm.

### Thiết kế cổng CI

| Khi nào | Chạy gì |
| --- | --- |
| Mọi PR | unit test code quanh LLM, mock model |
| PR đổi prompt, model, cấu hình RAG | kiểm cứng trên toàn bộ tập vàng, judge trên slice bị ảnh hưởng |
| Hằng đêm trên nhánh chính | toàn bộ tập vàng, mọi slice, có judge |

Quy tắc chặn: "không slice nào giảm quá 3 điểm và tổng không giảm" so với baseline, thay vì ngưỡng tuyệt đối 95%. Ngưỡng tuyệt đối làm nhiễu chặn oan PR không liên quan, và team học cách chạy lại cho tới khi xanh.

### Giảm nhiễu

- Chạy mỗi case 2-3 lần lấy đa số khi tỉ lệ sát ngưỡng.
- Đánh giá ở cùng `temperature` với production.
- Chi phí cỡ 200 case × 2 call × 3 lần là khoảng 1.200 call mỗi lần chạy; đủ rẻ để chạy đêm.

## Mẹo trả lời / Câu hỏi nối tiếp

- Gắn với observability: alert khi `gen_ai.response.model` khác giá trị ghim.
- Nối tiếp: "Feature rủi ro cao?" → chạy judge trên toàn tập cho mọi PR đổi prompt.
- Thêm case không dấu vào tập vàng nếu slice đó mỏng.
