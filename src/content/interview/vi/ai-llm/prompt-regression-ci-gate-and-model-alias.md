---
title: "Không ai đổi prompt hay code nhưng bản đánh giá đêm qua giảm từ 94% xuống 90%, riêng slice câu không dấu giảm 91% xuống 64%. Bạn chẩn đoán và đặt cổng CI thế nào?"
level: senior
access: pro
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
---

## Trả lời ngắn

Xem **`gen_ai.response.model`** trong trace trước: đổi sang bản có ngày mới nghĩa là cấu hình gọi **qua alias** và provider đã chuyển alias. Việc ngay là **ghim lại phiên bản có ngày**.

```mermaid
flowchart TD
  A["Một slice tụt,<br/>repo không đổi"] --> B["Xem gen_ai.response.model"]
  B -->|"bản ngày mới"| C["Alias đã chuyển"]
  C --> D["Ghim bản có ngày"]
  D --> E["Nâng model qua PR<br/>chạy tập vàng"]
```

**3 ý phải nói:**

1. Alias như `-latest` **trỏ sang bản mới theo lịch provider**: đó là **một lần deploy bạn không làm**; luôn ghim model, cảnh báo khi model trả về khác mong đợi.
2. Cổng merge **so với baseline theo slice** ("không slice nào giảm quá 3 điểm, tổng không giảm"), không ngưỡng tuyệt đối 95%.
3. Giảm nhiễu: case sát ngưỡng chạy **2–3 lần lấy đa số**, đánh giá ở **cùng `temperature`** với production.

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

## Câu hỏi nối tiếp

- **Gắn với observability thế nào?** Alert khi `gen_ai.response.model` khác giá trị ghim.
- **Feature rủi ro cao?** Chạy judge trên toàn tập cho mọi PR đổi prompt.
- **Bẫy:** "Không ai sửa code thì chất lượng không đổi." Alias model đổi là một lần deploy ngầm.

::::deep[Bổ sung tập vàng khi một slice mỏng]
Slice nhỏ (ví dụ câu hỏi tiếng Việt không dấu, chỉ 8 case) dao động mạnh: một case đổi là lệch 12 điểm, cổng hoặc chặn oan hoặc bỏ sót. Thêm case thật từ log cho slice đó (lọc PII, đáp án do người duyệt) tới vài chục case, hoặc gộp slice quá nhỏ khi đặt ngưỡng nhưng vẫn báo riêng để người xem.
::::
