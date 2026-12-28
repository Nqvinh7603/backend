---
title: "Functional và non-functional requirement khác nhau thế nào?"
level: junior
access: free
order: 120
subtopic: approach
tags: [requirements, nfr]
posts: [phong-van-system-design-quy-trinh-va-yeu-cau, pet-project-thuc-hanh, kien-truc-phan-mem-thuc-dung-architectural-driver]
related: [prioritize-nfr-wallet-vs-social-network, system-design-interview-first-10-minutes, architecture-tradeoffs-with-business, avoid-overengineering-ddd-clean]
quiz:
  question: "Yêu cầu nào là non-functional requirement và được viết đúng cách?"
  options:
    - "p99 redirect dưới 100 ms ở 10K QPS"
    - "Người dùng tạo được link ngắn từ một URL dài"
    - "Hệ thống phải thật nhanh và dễ mở rộng"
    - "Người dùng chuyển được tiền giữa hai ví"
  answer: 0
  why: "NFR nói hệ thống làm tốt đến đâu và phải có con số đo được. Thật nhanh, dễ mở rộng là NFR nhưng không đo được; tạo link và chuyển tiền là functional."
  wrong:
    - "Câu này mô tả hệ thống làm gì, tức là functional requirement."
    - "Đúng là NFR, nhưng thật nhanh và dễ mở rộng không có con số nên không kiểm được đã đạt hay chưa."
    - "Chuyển tiền là một tính năng người dùng thực hiện, nên là functional. Nó không nói hệ thống làm tốt đến đâu."
---

## Trả lời ngắn

Functional requirement nói hệ thống làm gì, từ đó ra API và data model. Non-functional requirement (NFR) nói hệ thống làm tốt đến đâu, chi phối kiến trúc và phải đo được.

```mermaid
flowchart TD
  R["Yêu cầu"] --> F["Functional: làm gì?"]
  R --> N["NFR: tốt đến đâu?"]
  F --> A["API, data model"]
  N --> K["Kiến trúc: cache,<br/>replication, queue"]
  N -->|"phải đo được"| M["p99 dưới 50 ms,<br/>99,99%"]
```

**3 ý phải nói:**

1. Functional: làm gì.
2. NFR: tốt đến đâu, có con số.
3. NFR thêm sau thường phải làm lại.

## 1. Tách functional và NFR trong đề rút gọn link

Đề có hai dòng: người dùng tạo được link ngắn từ URL dài, và redirect có p99 dưới 100 ms ở 10K QPS.

Dòng đầu là functional. Đọc xong bạn viết được `POST /links` và bảng `links`. Dòng sau là NFR, và chính nó khiến bạn cân nhắc cache với read replica. Nếu chỉ có vài request mỗi phút thì một app và một DB đã đủ, dù tính năng y hệt.

## 2. Viết NFR bằng con số đo được

"Phải nhanh" thì không load test được, vì không ai biết bao nhiêu là đạt. Viết thành p95 dưới 200 ms ở 500 RPS thì chạy test xong là có câu trả lời.

"Luôn chạy" cũng vậy. Viết thành 99,95% mỗi tháng thì mọi người hiểu là tháng 30 ngày được ngừng tối đa 21,6 phút.

## 3. API chuyển tiền thiếu yêu cầu idempotency

Tiền sang đúng ví, API trả 200, test chức năng đều xanh. Lên production, client bị timeout nên gửi lại, và tài khoản bị trừ hai lần. Yêu cầu bị bỏ sót là idempotency: gửi lại cùng một lệnh thì kết quả vẫn như gửi một lần.

## Câu hỏi nối tiếp

- **NFR nào quan trọng nhất?** Tuỳ hệ thống. Hãy xếp hạng và nêu lý do, ví dụ ví điện tử đặt tính đúng của số dư lên đầu.
- **Hai NFR xung đột thì sao?** Nói rõ bạn hy sinh cái nào, ví dụ khi mạng đứt thì giữ consistency hay availability.
- **Bẫy:** Để NFR lại làm sau rất tốn. Thêm idempotency khi API đã chạy là phải sửa client, API lẫn bảng dữ liệu.
