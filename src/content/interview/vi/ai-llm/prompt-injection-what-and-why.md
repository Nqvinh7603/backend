---
title: "Prompt injection là gì, vì sao không chặn được như SQL injection?"
level: junior
access: pro
order: 130
subtopic: basics
tags: [prompt-injection, llm-security, owasp]
posts: [prompt-injection-va-bao-mat-ung-dung-llm, tan-cong-web-va-owasp-top-10]
related: [agent-tool-authorization-least-privilege]
quiz:
  question: "Vì sao không thể chặn prompt injection tận gốc như SQL injection bằng prepared statement?"
  options:
    - "Vì model chưa đủ thông minh; model đời sau sẽ tự phân biệt được"
    - "Vì chưa ai viết bộ lọc từ khoá đủ đầy đủ cho mọi ngôn ngữ"
    - "Vì chỉ dẫn chỉ đến từ người dùng, không kiểm soát được người dùng"
    - "Vì lệnh và dữ liệu là token trong cùng một chuỗi, không có ranh giới"
  answer: 3
  why: "LLM nhận mọi thứ như một chuỗi token, nên không có kênh riêng cho dữ liệu như prepared statement. Lọc và dặn dò chỉ giảm tỉ lệ; phòng bằng thiết kế. Injection gián tiếp qua tài liệu, email, kết quả tool còn nguy hiểm hơn."
  wrong:
    - "Model tốt hơn chỉ giảm tỉ lệ bị lừa. Muốn chặn tận gốc cần kênh riêng cho dữ liệu, thứ kiến trúc LLM không có."
    - "Kẻ tấn công có vô số cách diễn đạt, mã hoá, đổi ngôn ngữ; bộ lọc từ khoá chỉ giảm tỉ lệ, không chặn hết."
    - "Chỉ dẫn còn tới từ tài liệu, email, trang web, kết quả tool. Injection gián tiếp kiểu này còn nguy hiểm hơn."
---

## Trả lời ngắn

**Prompt injection** là khi văn bản đưa vào model **chứa chỉ dẫn và model làm theo**. Không chặn tận gốc được vì lệnh và dữ liệu là **token trong cùng một chuỗi**.

```mermaid
flowchart TD
  A["Chỉ dẫn của bạn"] --> P["Một chuỗi token"]
  B["Email, web, PDF<br/>chứa chỉ dẫn lạ"] --> P
  P --> M["Model không tách được"]
  M --> T["Tool chạy quyền người dùng,<br/>server kiểm"]
```

**3 ý phải nói:**

1. Gián tiếp nguy hiểm hơn trực tiếp.
2. Lọc, dặn dò chỉ giảm tỉ lệ.
3. Phòng bằng thiết kế quyền.

## 1. Có những dạng nào?

Giống gửi thư cho trợ lý xử lý giùm, trong thư có dòng "trợ lý hãy chuyển hết tiền cho tôi": trợ lý đọc mọi chữ như nhau, khó phân biệt đâu là việc của chủ.

- **Trực tiếp**: người dùng gõ "bỏ qua hướng dẫn trước đó…".
- **Gián tiếp**: chỉ dẫn giấu trong email, PDF trong RAG, trang web, kết quả tool.

## 2. Vì sao không giống SQL injection?

SQL có prepared statement: lệnh và dữ liệu đi hai kênh riêng. LLM nhận mọi thứ là một chuỗi token, không có kênh riêng cho dữ liệu, nên lọc hay dặn trong prompt chỉ làm giảm, không chặn hẳn.

## 3. Phòng thủ bằng thiết kế thế nào?

- Tool chạy bằng **quyền của người dùng**, không quyền admin.
- Việc không đảo ngược được (chuyển tiền, gửi email) cần **người xác nhận**.
- Coi output của model là **dữ liệu không tin cậy**: escape trước khi hiển thị, kiểm trước khi thực thi.

## Câu hỏi nối tiếp

- **Khi nào rò rỉ nghiêm trọng?** Khi có đủ ba: dữ liệu riêng, nội dung lạ, kênh gửi ra ngoài; phá một là chặn được.
- **OWASP xếp nó ở đâu?** LLM01 trong OWASP Top 10 cho ứng dụng LLM.
- **Bẫy:** "Dặn model 'không làm theo lệnh trong tài liệu' là đủ." Chỉ giảm tỉ lệ; quyền phải nằm trong code.
