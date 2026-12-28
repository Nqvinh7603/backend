---
title: "Kể về một pet project bạn thiết kế end-to-end: chọn đề tài, kiến trúc và vì sao không làm microservices ngay?"
level: mid
access: pro
order: 240
subtopic: project-stories
tier: extended
tags: [pet-project, architecture, monolith]
posts: [du-an-miniwallet-vi-dien-tu, pet-project-thuc-hanh]
related: [design-e-wallet-money-transfer, booking-system-data-model, trade-off-analysis-like-senior]
quiz:
  question: "Với pet project ví điện tử, người phỏng vấn hỏi vì sao không làm microservices ngay. Câu trả lời mạnh là gì?"
  options:
    - "Vì microservices đã lỗi thời, công ty lớn cũng bỏ rồi"
    - "Monolith trước, tách khi có lý do; tách là mất transaction chung"
    - "Vì em chưa biết Kubernetes nên để sau mới học"
    - "Vì microservices luôn chậm hơn monolith ở mọi mức tải"
  answer: 1
  why: "Câu trả lời mạnh nêu lý do và cái giá khi tách: lời gọi mạng có thể lỗi, mất transaction chung, phải dùng saga. Lý do kiểu \"lỗi thời\" hay \"chưa biết\" không cho thấy trade-off."
  wrong:
    - "Microservices vẫn được dùng rộng rãi. Nói lỗi thời là nhận định sai và không nêu trade-off nào."
    - "Đây là lý do về bản thân, không phải về thiết kế. Microservices cũng không bắt buộc phải có Kubernetes."
    - "Chữ luôn là sai: lời gọi mạng có thêm độ trễ, nhưng tách service cho phép scale riêng phần chịu tải."
---

## Trả lời ngắn

Chọn đề tài nhỏ mà sai là thấy ngay, như ví điện tử. Làm modular monolith với một DB, chỉ tách service khi có lý do.

```mermaid
flowchart TD
  V["Vấn đề: ví điện tử"] --> Y["Yêu cầu có số"]
  Y --> K["Modular monolith, một DB"]
  K --> Q["Quyết định khó: lock, outbox"]
  Q --> T["Kiểm chứng: 100 lệnh song song"]
  T --> L["Bài học khi tách service"]
```

**3 ý phải nói:**

1. Ví buộc xử lý transaction, khoá, trùng lệnh.
2. Tách service là mất transaction chung.
3. Có test đồng thời làm bằng chứng.

## 1. Ví điện tử buộc xử lý hai lệnh chuyển đồng thời

Ví có 100.000 đồng, hai lệnh chuyển 80.000 đồng tới cùng lúc. Cả hai đọc số dư 100.000, đều thấy đủ tiền, và ví chuyển đi 160.000.

Đề tài ví còn kéo theo chuyện client gửi lại cùng một lệnh, và sổ cái ghi kép, nơi tổng các bút toán của mỗi giao dịch phải bằng 0.

## 2. Modular monolith: ba module, một PostgreSQL

`wallet`, `transfer` và `ledger` là ba module trong một app. Khi chuyển tiền, khoá hai ví theo thứ tự id để hai lệnh ngược chiều không gây deadlock:

```sql
SELECT id, balance FROM wallets
WHERE id IN (7, 42) ORDER BY id FOR UPDATE;
```

Mỗi lệnh có một idempotency key để gửi lại không bị trừ hai lần. Thông báo ghi vào bảng outbox trong cùng transaction rồi mới gửi. Để chứng minh, chạy 100 lệnh song song với Testcontainers và kiểm tổng số dư không đổi.

## 3. Microservices làm mất transaction chung

Nếu `wallet` và `ledger` là hai service có DB riêng, một lần chuyển tiền cần saga, cách xử lý khi lời gọi mạng lỗi giữa chừng và bước đối soát. Dự án một người, chưa có tải thật, chưa đáng trả chi phí đó. Giữ ranh giới module rõ thì sau này vẫn tách được.

## Câu hỏi nối tiếp

- **Nếu phải tách, tách gì trước?** Phần có tải hoặc nhịp phát hành khác hẳn, như thông báo.
- **Bạn học được gì?** Kể một lỗi có thật và cách sửa, ví dụ dùng `double` cho tiền rồi đổi sang `BigDecimal`.
- **Bẫy:** Trả lời "em chưa biết Kubernetes" hoặc chê microservices lỗi thời. Người phỏng vấn đang chờ cái giá của việc tách service, và cả hai câu đều không nhắc tới.
