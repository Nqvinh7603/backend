---
title: "Nếu làm lại dự án đó, bạn sẽ thay đổi gì?"
level: senior
access: pro
order: 280
subtopic: project-stories
tags: [trade-off, retrospective, behavioral]
posts: [phan-tich-trade-off-nhu-senior, du-an-miniwallet-vi-dien-tu]
related: [pet-project-end-to-end-wallet, trade-off-analysis-like-senior, blameless-postmortem-action-items]
quiz:
  question: "Hỏi \"làm lại thì đổi gì\", câu trả lời nào ở mức senior?"
  options:
    - "Không đổi gì, mọi quyết định đều đúng"
    - "Viết lại hết bằng công nghệ mới nhất"
    - "Lỗi do team cũ yếu, em sẽ thay cách làm"
    - "Một quyết định cụ thể, vì sao lúc đó hợp lý, giờ biết thêm gì"
  answer: 3
  why: "Senior nhìn lại quyết định trong bối cảnh lúc đó, nêu thông tin mới làm đổi lựa chọn. \"Không đổi gì\" là thiếu tự phản biện; đổ lỗi team cũ cho thấy bạn khó làm việc chung."
  wrong:
    - "Dự án nào cũng có quyết định đáng xem lại. Nghe như bạn thiếu tự phản biện hoặc chưa nhìn lại."
    - "Chạy theo công nghệ mới không nêu ra vấn đề cụ thể nào cần sửa, và viết lại hết hiếm khi đáng giá."
    - "Người phỏng vấn nghe ra đổ lỗi và khó làm việc chung. Câu hỏi là về quyết định của bạn."
---

## Trả lời ngắn

Chọn **một hai quyết định cụ thể**: **vì sao lúc đó hợp lý**, **giờ biết thêm gì**, **làm khác thế nào, giá bao nhiêu**. Nói về quyết định, không chê người.

```mermaid
flowchart TD
  D["Quyết định cũ"] --> C["Bối cảnh lúc đó"]
  C --> N["Dữ kiện mới biết"]
  N --> X["Làm khác thế nào, giá bao nhiêu"]
```

**3 ý phải nói:**

1. Tôn trọng bối cảnh lúc ra quyết định.
2. Dữ kiện mới làm đổi lựa chọn.
3. Cách làm mới cũng có giá.

## 1. Chọn gì để kể

- Quyết định **có hậu quả đo được**: chậm, khó sửa, tốn tiền vận hành.
- Không chọn "viết lại bằng công nghệ mới": đó là sở thích, không phải bài học.
- Có quyết định bạn **vẫn giữ** thì nói luôn, cho thấy bạn cân bằng.

## 2. Câu trả lời mẫu với MiniWallet

"Có hai chỗ em sẽ đổi. Một: em tách payment và notification qua Kafka khá sớm. Lúc đó em muốn học event-driven, nhưng với một người, chạy Kafka làm test chậm và khó debug; giờ em sẽ dùng outbox trong một app trước, tách khi cần. Hai: em thêm metric sau cùng, nên lúc tìm nút thắt phải đoán. Em giữ nguyên PostgreSQL và khoá dòng ví."

## Câu hỏi nối tiếp

- **Sao lúc đó không làm vậy?** Nói thật thông tin thiếu lúc đó, không tự bào chữa.
- **Quyết định nào bạn vẫn bảo vệ?** Nêu một cái và bằng chứng nó đúng.
- **Bẫy:** đổ lỗi cho team cũ hoặc trả lời "không đổi gì cả".
