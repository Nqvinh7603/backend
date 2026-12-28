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

Chọn một hai quyết định cụ thể. Nói vì sao lúc đó hợp lý, giờ biết thêm gì, làm khác đi thì được gì và mất gì.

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

## 1. Kafka trong một dự án một người

MiniWallet tách payment và notification qua Kafka từ khá sớm, vì người làm muốn học event-driven. Về sau mới thấy giá phải trả: test chạy chậm, lỗi khó debug.

Quyết định như vậy đáng đem ra kể, vì nó để lại hậu quả chỉ ra được. Còn "em sẽ viết lại bằng framework mới" chỉ cho biết bạn thích gì.

## 2. Nói cả cái giá của cách mới

Câu mẫu với MiniWallet:

> "Có hai chỗ em sẽ đổi. Chỗ đầu là Kafka: lúc đó em muốn học event-driven, nhưng một mình chạy Kafka làm test chậm và khó debug. Giờ em sẽ dùng outbox trong một app trước, chấp nhận hai phần phải deploy chung, khi nào cần mới tách. Chỗ thứ hai là metric: em thêm sau cùng nên lúc tìm nút thắt toàn phải đoán. Em vẫn giữ PostgreSQL và cách khoá dòng ví."

Đoạn "chấp nhận hai phần phải deploy chung" rất nên có. Thiếu nó, người phỏng vấn sẽ hỏi ngay cách mới dở ở đâu.

Câu cuối về PostgreSQL cho thấy bạn đã xem lại cả những quyết định vẫn đúng.

## Câu hỏi nối tiếp

- **Sao lúc đó không làm vậy luôn?** Nói thật lúc đó bạn chưa biết điều gì, hoặc đang ưu tiên điều gì. Không cần bào chữa.
- **Quyết định nào bạn vẫn bảo vệ?** Nêu một cái kèm bằng chứng, ví dụ test chuyển tiền đồng thời vẫn ra đúng số dư.
- **Bẫy:** Đổ cho team cũ. Người phỏng vấn sẽ nghĩ tới ngày bạn kể về họ y như thế. Trả lời "không đổi gì" thì họ hiểu là bạn chưa từng nhìn lại.
