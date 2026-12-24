---
title: "Không ai đổi prompt hay code nhưng bản đánh giá đêm qua giảm từ 94% xuống 90%, riêng slice câu không dấu giảm 91% xuống 64%. Bạn chẩn đoán và đặt cổng CI thế nào?"
level: senior
access: pro_only
order: 630
subtopic: testing-llm
tags: [llm-evaluation, ci, regression-test, model-versioning]
posts: [danh-gia-output-llm]
related: [how-to-test-llm-output, llm-as-judge-trust-and-calibration, llm-cost-spike-investigation]
quiz:
  question: "Không ai đổi prompt hay code, nhưng điểm đánh giá đêm qua giảm 4 điểm. Trace cho thấy `gen_ai.response.model` mang ngày phát hành mới. Làm gì trước?"
  options:
    - "Ghim lại model theo phiên bản có ngày thay vì dùng alias"
    - "Sửa prompt cho tới khi điểm quay về như cũ"
    - "Hạ ngưỡng cổng CI xuống để pipeline xanh lại"
    - "Chạy lại đánh giá vài lần vì chắc chắn chỉ là nhiễu"
  answer: 0
  why: "Gọi qua alias như `-latest` thì provider tự chuyển sang bản mới: đó là một lần deploy bạn không làm. Ghim phiên bản có ngày trước, rồi đánh giá bản mới có chủ đích; sửa prompt hay hạ ngưỡng chỉ che vấn đề."
  wrong:
    - "Sửa prompt lúc này là chạy theo một model có thể lại đổi tiếp. Phải ghim phiên bản trước rồi mới đánh giá."
    - "Hạ ngưỡng làm pipeline xanh nhưng chất lượng người dùng nhận vẫn giảm; cổng CI mất tác dụng."
    - "Trace đã chỉ ra nguyên nhân: model trả về là một bản phát hành mới. Đó không phải nhiễu."
---

## Trả lời ngắn

Xem **`gen_ai.response.model`** trong trace: bản có ngày mới nghĩa là gọi **qua alias** và provider đã chuyển nó. Việc ngay: **ghim phiên bản có ngày**.

```mermaid
flowchart TD
  A["Một slice tụt,<br/>repo không đổi"] --> B["Xem gen_ai.response.model"]
  B -->|"bản ngày mới"| C["Alias đã chuyển"]
  C --> D["Ghim bản có ngày"]
  D --> E["Nâng model qua PR<br/>chạy tập vàng"]
```

**3 ý phải nói:**

1. Alias đổi là một lần deploy bạn không làm.
2. Cổng CI so với baseline theo từng slice.
3. Case sát ngưỡng chạy nhiều lần lấy đa số.

## 1. Vì sao nghi alias?

Giống đặt món "món đặc biệt hôm nay": tên không đổi mà món mỗi ngày một khác. Không ai đổi prompt hay code mà điểm giảm, trace lại hiện model có ngày phát hành mới, nghĩa là `-latest` đã trỏ sang bản khác.

```yaml
spring.ai.openai.chat.model: your-model-2026-10-15   # ghim bản có ngày, không dùng -latest
```

ID của Claude từ 4.6, như `claude-opus-5-6`, không có ngày nhưng đã là bản ghim, không phải alias.

## 2. Cổng CI thiết kế thế nào?

- So với baseline của bản đang chạy, không dùng ngưỡng tuyệt đối như 95%.
- Theo từng slice: "không slice nào giảm quá 3 điểm, tổng không giảm".
- Đổi model có chủ đích thì chạy đánh giá như một thay đổi thường.

## 3. Giảm nhiễu thế nào?

- Case sát ngưỡng chạy 2–3 lần, lấy đa số.
- Đánh giá ở cùng `temperature` với production.

## Câu hỏi nối tiếp

- **Cảnh báo gì cho chuyện này?** Khi model trả về khác model mong đợi.
- **Sửa prompt cho hợp model mới ngay có được không?** Ghim trước cho ổn định, rồi mới đánh giá bản mới.
- **Bẫy:** "Hạ ngưỡng cổng là xong." Chỉ che vấn đề; gốc là model đổi mà bạn không biết.
