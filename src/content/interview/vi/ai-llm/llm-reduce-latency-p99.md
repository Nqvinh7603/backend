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

Độ trễ ≈ thời gian tới token đầu + số token ra × thời gian mỗi token. Token ra sinh tuần tự nên giảm token ra là đòn bẩy rõ nhất (yêu cầu ngắn, giới hạn token, schema gọn). Sau đó: stream để chữ đầu tới sớm, cache prompt để giảm thời gian tới token đầu với prompt dài, bớt token vào, và model nhỏ hơn cho tác vụ hẹp nếu chất lượng vẫn đạt.

## Giải thích sâu

| Đòn bẩy | Tác động | Cái giá |
| --- | --- | --- |
| Ít token ra | gần tuyến tính: 1.000 token ở 50 token/s là 20 s | có thể thiếu ý |
| Stream | chữ đầu sớm, tổng không đổi | khó retry giữa chừng |
| Cache prompt | giảm thời gian tới token đầu với prefix dài | phải giữ prefix ổn định |
| Ít token vào | ít đoạn RAG, tóm tắt lịch sử | mất ngữ cảnh |
| Model nhỏ hơn | nhanh hơn mỗi token | phải đo chất lượng |
| Song song hoá | chia tài liệu, gọi song song | tốn rate limit |

- Đo đúng: tách thời gian tới token đầu và thời gian sinh; p99 thường do vài request có output rất dài.
- Vòng gọi tool cộng dồn độ trễ: mỗi vòng là một lần gọi model nữa; giảm số vòng hoặc gọi tool song song.
- Tác vụ trên 30 s: đừng ép xuống, chuyển thành job bất đồng bộ.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Đổi sang model nhỏ để nhanh hơn, kiểm chất lượng thế nào?" → bộ test tập vàng chạy trên cả hai model, so điểm trước khi đổi.
- Ý ghi điểm: phân biệt độ trễ cảm nhận (thời gian tới chữ đầu) với tổng thời gian.
