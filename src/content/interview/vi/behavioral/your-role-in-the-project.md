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

Người hỏi muốn biết **bạn** làm gì, không phải team. Nêu **vai trò, quy mô team**, **phần bạn sở hữu** từ thiết kế tới chạy thật, và phần **người khác làm**.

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

## 1. Tách phần mình khỏi phần team

- **Vai trò**: "backend developer trong team 5 người, 2 backend".
- **Sở hữu**: phần bạn quyết định và chịu trách nhiệm khi nó lỗi.
- **Tham gia**: phần bạn review, sửa bug, nhưng người khác dẫn.
- Làm một mình thì nói vậy, kèm cách tự kiểm (test, CI).

## 2. Câu trả lời mẫu với MiniWallet

"MiniWallet em làm một mình nên em chịu mọi phần, nhưng em đầu tư sâu nhất ở hai chỗ. Một là luồng chuyển tiền: em thiết kế bảng, khoá dòng ví theo thứ tự id và viết test 40 lệnh đồng thời. Hai là nhận IPN từ cổng thanh toán qua Kafka, xử lý IPN trùng và tới muộn. Phần JWT em dựa nhiều vào tài liệu Spring Security, em chưa tự thiết kế."

## 3. Lỗi hay gặp

- "Bọn em làm" suốt câu trả lời: nghe như bạn đứng ngoài.
- Nhận hết công về mình: câu hỏi nối tiếp sẽ lộ ngay.
- Chỉ kể task, không kể quyết định.

## Câu hỏi nối tiếp

- **Quyết định kỹ thuật nào là của bạn?** Nêu một, kèm phương án đã bỏ và lý do.
- **Phần bạn làm lỗi trên production thì sao?** Kể bạn phát hiện bằng gì và sửa thế nào.
- **Bẫy:** nhận cả phần người khác làm; hỏi sâu hai câu là lộ.
