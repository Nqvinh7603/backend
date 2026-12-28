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

Xem `gen_ai.response.model` trong trace. Ra bản có ngày mới hơn nghĩa là bạn gọi qua alias và provider đã chuyển nó. Ghim lại bản có ngày trước.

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

## 1. Ghim phiên bản model

Đặt trace của hai đêm cạnh nhau. Prompt giống hệt, commit giống hệt, chỉ `gen_ai.response.model` là khác: đêm qua nó mang ngày phát hành mới hơn. Code gọi tên `-latest`, và cái tên đó giờ trỏ sang bản mới.

Đưa production về bản cũ trước đã:

```yaml
spring.ai.openai.chat.model: your-model-2026-10-15   # ghim bản có ngày, không dùng -latest
```

ID của Claude từ 4.6, như `claude-opus-5-6`, không có ngày nhưng đã là bản ghim sẵn.

## 2. So điểm với baseline theo từng slice

Tổng điểm đêm qua đúng 90% nên qua được cổng 90%, trong khi slice câu không dấu mất 27 điểm. Vì vậy hãy so với baseline của bản đang chạy, và so từng slice: không slice nào giảm quá 3 điểm, tổng không giảm.

Cổng chạy trên PR nên chỉ bắt được thay đổi đi qua PR. Muốn nâng model thì sửa dòng cấu hình trên trong một PR để tập vàng chạy lại. Provider tự đổi thì phải nhờ bản đánh giá hằng đêm và cảnh báo.

## 3. Chạy lại case sát ngưỡng, lấy đa số

Có case lần này đậu, lần sau rớt dù không ai đổi gì. Cho case sát ngưỡng chạy 3 lần lấy đa số, và đánh giá bằng đúng tham số của production, kể cả `temperature`.

## Câu hỏi nối tiếp

- **Đặt cảnh báo gì để biết sớm?** Báo khi model trả về khác model mong đợi.
- **Sửa prompt cho hợp model mới luôn được không?** Ghim trước, rồi sửa prompt và đánh giá bản mới trong PR riêng.
- **Bẫy:** Hạ ngưỡng thì pipeline xanh lại ngay, nhưng người gõ không dấu vẫn nhận câu trả lời tệ, và lần sau model đổi bạn cũng không hay.
