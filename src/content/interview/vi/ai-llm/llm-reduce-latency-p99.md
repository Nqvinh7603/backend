---
title: "Tính năng LLM có p99 là 9 giây: giảm độ trễ bằng cách nào?"
level: senior
access: pro
order: 60
tags: [llm, latency, streaming, prompt-caching]
posts: [chi-phi-va-do-tre-llm-api, goi-llm-tu-backend]
related: [llm-streaming-sse-vs-async-job, prompt-caching-prefix-cache-miss]
---

## Trả lời ngắn

**Độ trễ ≈ thời gian tới token đầu + số token ra × thời gian mỗi token.** Token ra **sinh tuần tự**, nên **giảm token ra** là đòn bẩy rõ nhất (yêu cầu ngắn, giới hạn token, schema gọn). Sau đó: **stream** để chữ đầu tới sớm, **cache prompt** để giảm thời gian tới token đầu với prompt dài, **bớt token vào**, và **model nhỏ hơn** cho tác vụ hẹp nếu chất lượng vẫn đạt.

## 1. Có những đòn bẩy nào?

| Đòn bẩy | Tác động | Cái giá |
|---|---|---|
| Ít token ra | Gần tuyến tính: 1.000 token ở 50 token/s là 20 s | Có thể thiếu ý |
| Stream | Chữ đầu sớm, tổng không đổi | Khó retry giữa chừng |
| Cache prompt | Giảm thời gian tới token đầu với prefix dài | Phải giữ prefix ổn định |
| Ít token vào | Ít đoạn RAG, tóm tắt lịch sử | Mất ngữ cảnh |
| Model nhỏ hơn | Nhanh hơn mỗi token | Phải đo chất lượng |
| Song song hoá | Chia tài liệu, gọi song song | Tốn rate limit |

## 2. Đo cho đúng thế nào?

- Tách **thời gian tới token đầu** và **thời gian sinh**.
- p99 thường do **vài request có output rất dài**.
- **Vòng gọi tool cộng dồn**: mỗi vòng là một lần gọi model nữa; giảm số vòng hoặc **gọi tool song song**.

## 3. Tác vụ vẫn quá lâu?

- Tác vụ **trên 30 s**: đừng ép xuống, chuyển thành **job bất đồng bộ** (202 + poll hoặc webhook).

## Tóm tắt

- Độ trễ chủ yếu do số token ra.
- Giảm token ra, stream, cache prompt, bớt token vào.
- Model nhỏ hơn chỉ khi đo chất lượng vẫn đạt.
- Trên 30 s thì làm async.

## Câu hỏi nối tiếp

- **Đổi model nhỏ, kiểm chất lượng thế nào?** Tập vàng chạy trên cả hai model, so điểm trước khi đổi.
- **Độ trễ cảm nhận khác tổng thời gian thế nào?** Người dùng thấy chữ đầu sau 500 ms thì chờ được 10 s; stream cải thiện cảm nhận, không cải thiện tổng.
- **Bẫy:** "Prompt ngắn hơn là nhanh hơn nhiều." Token vào ảnh hưởng thời gian tới token đầu; tổng thời gian chủ yếu do token ra.

::::deep[Vì sao token ra là nút thắt]
Model xử lý toàn bộ token vào **song song** trong một lượt (prefill), nhưng sinh token ra **từng cái một** (decode), mỗi token phụ thuộc token trước. 2.000 token vào có thể prefill trong vài trăm ms, còn 1.000 token ra ở 50 token/s mất 20 giây. Vì vậy yêu cầu output gọn (JSON schema chặt, "trả lời tối đa 3 câu", `max_tokens`) thường giảm độ trễ nhiều hơn mọi tối ưu khác.
::::
