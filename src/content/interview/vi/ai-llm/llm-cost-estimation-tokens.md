---
title: "Ước lượng chi phí của một tính năng dùng LLM thế nào?"
level: mid
access: free
order: 40
tags: [llm, token, cost, estimation]
posts: [chi-phi-va-do-tre-llm-api, uoc-luong-back-of-the-envelope]
related: [prompt-caching-prefix-cache-miss, llm-reduce-latency-p99]
---

## Trả lời ngắn

Chi phí = token vào × giá vào + token ra × giá ra, nhân với số tác vụ mỗi ngày. Đo token bằng API đếm token hoặc trường `usage` trong phản hồi, không ước theo số ký tự. Tính theo **tác vụ hoàn thành**: cộng cả retry, các vòng gọi tool và lần gọi lại khi output không đạt.

## Giải thích sâu

Ví dụ: chatbot gửi kèm 20.000 token tài liệu, 50.000 câu hỏi/ngày → 1 tỉ token vào/ngày. Ở giá giả định 3 USD/1 triệu token là 3.000 USD/ngày chỉ riêng phần vào.

- Token vào gồm system prompt, định nghĩa tool, tài liệu RAG, lịch sử hội thoại, câu hỏi. Lịch sử phình dần theo số lượt.
- Token ra thường đắt hơn token vào nhiều lần (4–8× ở các provider lớn, tháng 11/2026) và quyết định độ trễ.
- Mỗi vòng gọi tool gửi lại toàn bộ context.
- Tiếng Việt thường tốn nhiều token hơn tiếng Anh cho cùng nội dung; đổi model có thể đổi tokenizer.

Đòn bẩy theo thứ tự: cache prompt, batch cho việc không gấp, bớt token vào và ra, rồi mới đổi sang model nhỏ hơn có đo chất lượng.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Làm sao chặn một người dùng đốt hoá đơn?" → hạn mức token theo người dùng hoặc tenant, kiểm trước khi gọi (Redis `INCRBY` theo ngày).
- Ý ghi điểm: để giá trong cấu hình vì bảng giá đổi vài tháng một lần.
