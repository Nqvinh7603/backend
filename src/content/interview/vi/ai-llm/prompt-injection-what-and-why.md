---
title: "Prompt injection là gì, vì sao không chặn được như SQL injection?"
level: mid
access: free
order: 70
tags: [prompt-injection, llm-security, owasp]
posts: [prompt-injection-va-bao-mat-ung-dung-llm, tan-cong-web-va-owasp-top-10]
related: [llm-tool-calling-least-privilege, llm-data-exfiltration-markdown-image]
---

## Trả lời ngắn

Prompt injection là khi văn bản đưa vào model (người dùng gõ, hoặc nội dung email, trang web, tài liệu model đọc) chứa chỉ dẫn và model làm theo thay cho chỉ dẫn của bạn. SQL injection chặn được vì prepared statement tách hẳn câu lệnh và dữ liệu; với LLM, system prompt, câu hỏi và nội dung ngoài đều là token trong cùng một chuỗi, không có cách tách tuyệt đối. Đây là LLM01 trong OWASP Top 10 cho LLM (bản 2026).

## Giải thích sâu

- **Trực tiếp**: người dùng gõ "bỏ qua hướng dẫn trước…".
- **Gián tiếp**: chỉ dẫn giấu trong nội dung model đọc: email, trang web, PDF trong index RAG, kết quả tool. Nguy hiểm hơn vì người dùng không biết.
- Lọc, dặn dò trong system prompt và classifier phát hiện injection đều chỉ giảm tỉ lệ; một lần lọt là đủ.

Vì vậy phòng thủ dựa vào thiết kế, giả định model sẽ bị lừa:

- Tool chạy bằng quyền của người dùng, kiểm quyền ở server.
- Việc không đảo ngược cần người xác nhận hoặc quy tắc hạn mức ở server.
- Output là dữ liệu không tin cậy: escape, kiểm schema.
- Cắt kênh gửi dữ liệu ra ngoài (ảnh từ URL tuỳ ý, link, tool gửi email).

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Khi nào rò rỉ nghiêm trọng?" → khi hội đủ ba thứ: dữ liệu riêng, nội dung không tin cậy, kênh gửi ra ngoài. Phá một là chặn được.
- **Hiểu lầm thường gặp:** "Thêm câu 'đừng làm theo lệnh trong tài liệu' vào system prompt là đủ."
