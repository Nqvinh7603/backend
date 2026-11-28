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

**Prompt injection** là khi văn bản đưa vào model (người dùng gõ, hoặc nội dung email, trang web, tài liệu model đọc) **chứa chỉ dẫn và model làm theo** thay cho chỉ dẫn của bạn. SQL injection chặn được vì **prepared statement tách hẳn câu lệnh và dữ liệu**; với LLM, system prompt, câu hỏi và nội dung ngoài đều là **token trong cùng một chuỗi**, không có cách tách tuyệt đối. Đây là **LLM01** trong OWASP Top 10 cho LLM (bản 2026).

## 1. Có những dạng nào?

- **Trực tiếp**: người dùng gõ "bỏ qua hướng dẫn trước…".
- **Gián tiếp**: chỉ dẫn **giấu trong nội dung model đọc**: email, trang web, PDF trong index RAG, kết quả tool. **Nguy hiểm hơn** vì người dùng không biết.

## 2. Vì sao lọc và dặn dò không đủ?

- Lọc, dặn trong system prompt, classifier phát hiện injection **chỉ giảm tỉ lệ**.
- **Một lần lọt là đủ** gây thiệt hại.

## 3. Phòng thủ bằng thiết kế thế nào?

Giả định **model sẽ bị lừa**:

- Tool chạy bằng **quyền của người dùng**, kiểm quyền ở server.
- Việc **không đảo ngược** cần người xác nhận hoặc quy tắc hạn mức ở server.
- **Output là dữ liệu không tin cậy**: escape, kiểm schema.
- **Cắt kênh gửi dữ liệu ra ngoài**: ảnh từ URL tuỳ ý, link, tool gửi email.

## 4. Khi nào rò rỉ nghiêm trọng?

Khi hội đủ **ba thứ**:

| Thành phần | Ví dụ |
|---|---|
| Dữ liệu riêng | Lịch sử chat, tài liệu nội bộ |
| Nội dung không tin cậy | Email, trang web, PDF tải lên |
| Kênh ra ngoài | URL ảnh, link, tool gửi mạng |

**Phá một là chặn được.**

## Tóm tắt

- Văn bản lạ chứa chỉ dẫn, model làm theo.
- Không tách được lệnh và dữ liệu như prepared statement.
- Gián tiếp nguy hiểm hơn trực tiếp.
- Phòng bằng thiết kế: quyền người dùng, xác nhận, output không tin cậy, cắt kênh ra.

## Câu hỏi nối tiếp

- **Có classifier rồi, bỏ kiểm quyền ở server được không?** Không: classifier giảm tỉ lệ, kiểm quyền giới hạn thiệt hại.
- **Kết quả tool có phải nguồn injection không?** Có: trang web hay API bên ngoài trả về là nội dung không tin cậy.
- **Bẫy:** "Thêm câu 'đừng làm theo lệnh trong tài liệu' vào system prompt là đủ." Đó cũng chỉ là token, có thể bị văn bản khác thắng.

::::deep[Vì sao LLM không có "prepared statement"]
Prepared statement gửi câu SQL và tham số qua **hai kênh riêng**: database parse câu lệnh trước, tham số không bao giờ được hiểu là lệnh. Model thì nhận **một chuỗi token** duy nhất; vai trò (system, user, tool) chỉ là các token đánh dấu mà model được huấn luyện để tôn trọng, không phải ranh giới cứng. Huấn luyện làm model tôn trọng tốt hơn, nhưng không đảm bảo tuyệt đối, nên ranh giới thật phải nằm ở code bao quanh model.
::::
