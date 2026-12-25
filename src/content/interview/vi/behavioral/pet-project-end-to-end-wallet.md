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

Chọn nghiệp vụ **nhỏ nhưng không được sai**, như **ví điện tử**: nó buộc dùng đúng transaction, khoá, idempotency, outbox. Bắt đầu bằng **modular monolith** một DB, chỉ tách service khi có lý do.

```mermaid
flowchart TD
  V["Vấn đề: ví điện tử"] --> Y["Yêu cầu có số"]
  Y --> K["Modular monolith, một DB"]
  K --> Q["Quyết định khó: lock, outbox"]
  Q --> T["Kiểm chứng: 100 lệnh song song"]
  T --> L["Bài học khi tách service"]
```

**3 ý phải nói:**

1. Đề tài nhỏ mà không được sai.
2. Monolith trước, tách khi có lý do.
3. Có bằng chứng kiểm chứng.

## 1. Vì sao chọn ví điện tử?

Giống học lái xe ở bãi tập có đủ dốc, vạch, góc cua: nhỏ nhưng có mọi tình huống khó. Ví điện tử nhỏ nhưng buộc bạn xử lý chuyển tiền đồng thời, trừ trùng, sổ cái ghi kép tự kiểm tra được (tổng mọi bút toán bằng 0).

## 2. Kể kiến trúc thế nào?

- **Yêu cầu có số**: ví dụ 100 lệnh chuyển song song không lệch số dư, API p95 dưới 200 ms.
- **Modular monolith**: module `wallet`, `transfer`, `ledger` tách rõ trong một app, một PostgreSQL.
- **Quyết định khó**: khoá dòng ví theo thứ tự id để tránh deadlock; idempotency key cho mỗi lệnh chuyển; outbox để gửi thông báo.
- **Kiểm chứng**: test 100 lệnh song song bằng Testcontainers, kiểm tổng số dư không đổi.

## 3. Vì sao không microservices ngay?

Tách service là **mất transaction chung**: chuyển tiền giữa hai service phải dùng saga, xử lý lỗi mạng, đối soát. Với một người và chưa có tải thật, cái giá đó không đáng. Ranh giới module rõ thì sau này tách dễ.

## Câu hỏi nối tiếp

- **Nếu phải tách, tách gì trước?** Phần có tải hoặc nhịp phát hành khác hẳn, ví dụ thông báo.
- **Học được gì?** Nêu một sai lầm thật, ví dụ ban đầu dùng `double` cho tiền.
- **Bẫy:** trả lời "microservices lỗi thời rồi" hoặc "em chưa biết Kubernetes"; không cho thấy trade-off.
