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
---

## Trả lời ngắn

**Functional requirement** mô tả hệ thống **làm gì**; **non-functional requirement** (NFR) mô tả làm **tốt đến đâu**. Functional quyết định **API và data model**, NFR quyết định **kiến trúc**, và NFR chỉ có giá trị khi **đo được**.

```mermaid
flowchart TD
  R["Yêu cầu"] --> F["Functional: làm gì?"]
  R --> N["NFR: tốt đến đâu?"]
  F --> A["API, data model"]
  N --> K["Kiến trúc: cache,<br/>replication, queue"]
  N -->|"phải đo được"| M["p99 dưới 50 ms,<br/>99,99%"]
```

**3 ý phải nói:**

1. **Functional**: hệ thống **làm gì** (tạo link ngắn, redirect, chuyển tiền) → quyết định **API và data model**.
2. **NFR**: làm **tốt đến đâu** (latency, availability, consistency, bảo mật, chi phí) → quyết định **kiến trúc**.
3. Mỗi NFR cần **một con số và cách đo**; idempotency, availability thêm sau thường phải **làm lại kiến trúc**.

## 1. Hai loại khác nhau thế nào?

| | Functional | Non-functional |
|---|---|---|
| Câu hỏi | Làm gì? | Tốt đến đâu? |
| Ví dụ | Tạo link ngắn, redirect | p99 redirect < 50 ms, 99,99% |
| Ảnh hưởng | API, data model, use case | Cache, replication, sharding, queue |
| Kiểm chứng | Test chức năng | Load test, chaos test, SLO |

## 2. Vì sao NFR quyết định kiến trúc?

- Cùng yêu cầu "gửi tin nhắn":
  - **Chat nội bộ 100 người**: một Postgres là xong.
  - **100 triệu người online**: WebSocket gateway, sharding, message store kiểu wide-column.
- Kiến trúc là các quyết định **khó đảo ngược** (ranh giới service, kho dữ liệu, sync hay async), thường do NFR dẫn dắt; thiết kế là chi tiết bên trong (class, schema, API).

## 3. Biến NFR mơ hồ thành đo được thế nào?

- "Phải nhanh" → "**p95 < 200 ms ở 500 RPS với 10 triệu bản ghi**".
- "Luôn chạy" → "**99,95%/tháng, RPO 0, RTO 15 phút**".
- Có số thì mới review được thiết kế và viết được load test.

## 4. Ví dụ thiếu NFR

- API chuyển tiền luôn trả 200 nhưng thỉnh thoảng **trừ tiền hai lần**.
- Functional đúng, nhưng thiếu NFR về **correctness/idempotency**: request gửi lại (retry, mạng chập chờn) phải cho cùng kết quả.
- Đó là yêu cầu chất lượng, không phải tính năng mới.

## Câu hỏi nối tiếp

- **NFR nào quan trọng nhất cho hệ thống X?** Xếp hạng và giải thích vì sao, đừng liệt kê ngang hàng.
- **NFR xung đột nhau thì sao?** Chỉ ra (consistency vs availability, latency vs chi phí) và nói rõ hy sinh cái nào.
- **Architectural driver là gì?** Những yếu tố định hình kiến trúc: tính năng cốt lõi, quality attribute, constraint (ngân sách, công nghệ bắt buộc, luật) và mục tiêu kinh doanh; kiến trúc chủ yếu bị quyết định bởi quality attribute và constraint.
- **Bẫy:** "NFR là phần phụ làm sau." Thêm availability hay idempotency sau khi đã có kiến trúc thường phải làm lại từ đầu.

::::deep[Một NFR đo được gồm những phần nào]
Một NFR đầy đủ có bốn phần: **metric** (p95 latency, tỉ lệ request thành công), **ngưỡng** (< 200 ms, 99,95%), **điều kiện** (500 RPS, 10 triệu bản ghi, giờ cao điểm), và **cửa sổ đo** (mỗi tháng, mỗi 5 phút). Thiếu điều kiện tải thì "p95 < 200 ms" có thể đúng trên máy dev nhưng sai hoàn toàn trên production.
::::

::::deep[Bốn nhóm architectural driver, và giá của mỗi số 9]
- **Functional requirement quan trọng**: luồng cốt lõi (thanh toán, đặt chỗ).
- **Quality attribute**: hiệu năng, availability, bảo mật, khả năng mở rộng.
- **Constraint**: ngân sách, công nghệ bắt buộc, luật.
- **Mục tiêu kinh doanh**: time-to-market, chi phí vận hành.

| SLA | Mỗi năm | Mỗi tháng (30 ngày) |
|---|---|---|
| 99% | 3,65 ngày | 7,2 giờ |
| 99,9% | 8,76 giờ | 43,2 phút |
| 99,99% | 52,6 phút | 4,3 phút |

Mỗi số 9 thêm vào thường tăng chi phí đáng kể (multi-AZ, deploy không downtime, on-call), và chuỗi gọi nối tiếp là tích: ba service 99,9% chỉ còn khoảng 99,7%. SLI là thứ đo, SLO là mục tiêu nội bộ, SLA là cam kết hợp đồng có phạt; còn error budget thì được deploy nhanh, hết thì ưu tiên ổn định.
::::
