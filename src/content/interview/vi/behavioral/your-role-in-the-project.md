---
title: "Vai trò của bạn trong dự án là gì, phần nào bạn tự làm?"
level: junior
access: pro
order: 220
subtopic: project-stories
tags: [project, ownership, behavioral]
posts: [du-an-miniwallet-vi-dien-tu, pet-project-api-va-trien-khai]
related: [introduce-your-recent-project, biggest-technical-challenge-star, code-review-purpose-pr-preparation]
quiz:
  question: "Hỏi về vai trò trong dự án, câu trả lời nào cho thấy rõ phần bạn làm?"
  options:
    - "Team em làm hết backend, em tham gia mọi thứ"
    - "Em là developer, làm theo task được giao trên Jira"
    - "Em hỗ trợ anh senior, anh ấy quyết định phần lớn"
    - "Em làm module chuyển tiền từ thiết kế tới deploy, team lo phần nạp tiền"
  answer: 3
  why: "Câu trả lời mạnh nêu tên phần mình sở hữu, đi tới đâu (thiết kế, code, test, deploy) và tách rõ với phần của người khác. \"Team em làm\" không cho người phỏng vấn biết bạn làm gì."
  wrong:
    - "Tham gia mọi thứ nghĩa là không rõ phần nào là của bạn. Người phỏng vấn không biết hỏi sâu vào đâu."
    - "Nghe thụ động: chỉ nhận task, không nói đã làm phần gì hay tự quyết được điều gì."
    - "Câu này nói về quyết định của anh senior, không phải của bạn, nên vẫn chưa thấy bạn làm được gì."
---

## Trả lời ngắn

Nêu vai trò và quy mô team, phần **bạn** giữ từ thiết kế tới chạy thật, rồi nói rõ phần nào người khác làm.

```mermaid
flowchart TD
  R["Vai trò + quy mô team"] --> O["Phần bạn sở hữu"]
  O --> E["Đi tới đâu: thiết kế, code, test, deploy"]
  E --> T["Phần của người khác"]
```

**3 ý phải nói:**

1. Dùng "em", không dùng "bọn em".
2. Phần sở hữu, đi tới tận deploy.
3. Nói rõ phần không phải của mình.

## 1. Nói rõ phần bạn tự làm

"Bọn em làm backend cho app ví" chưa nói rõ phần của bạn. Thử nói lại:

> "Em là backend developer trong team 5 người, có 2 backend. Em giữ module chuyển tiền, từ thiết kế bảng tới deploy. Phần nạp tiền do bạn còn lại làm, em chỉ review."

"Giữ" nghĩa là bạn quyết định cách làm và được gọi khi nó lỗi. Phần chỉ review hay sửa vài bug thì nói có tham gia.

## 2. Dự án bạn làm một mình

Nói thẳng, kèm cách tự kiểm như test và CI, rồi chọn một hai chỗ kỹ nhất:

> "MiniWallet em làm một mình, kỹ nhất ở hai chỗ. Một là luồng chuyển tiền: em thiết kế bảng, khoá dòng ví theo id và viết test 40 lệnh đồng thời. Hai là nhận IPN qua Kafka, xử lý IPN trùng và tới muộn. Phần JWT em làm theo tài liệu Spring Security."

## 3. Chuẩn bị giải thích quyết định kỹ thuật

Hỏi "vì sao khoá theo id?", người tự làm trả lời được: A chuyển cho B cùng lúc B chuyển cho A, mỗi bên khoá ví mình trước thì chờ nhau và deadlock. Khoá theo id thì ai cũng bắt đầu từ cùng một ví.

Phần nào bạn nhận cũng cần sẵn một quyết định như vậy.

## Câu hỏi nối tiếp

- **Quyết định kỹ thuật nào là của bạn?** Nêu một cái, kèm phương án đã bỏ và lý do.
- **Phần bạn làm từng lỗi trên production chưa?** Kể bạn phát hiện bằng gì và sửa thế nào.
- **Bẫy:** Nhận luôn phần người khác làm. Hỏi thêm hai câu là lộ, phần bạn làm thật bị nghi theo.
