---
title: "Functional và non-functional requirement khác nhau thế nào?"
level: junior
access: free
order: 10
tags: [requirements, nfr]
posts: [phong-van-system-design-quy-trinh-va-yeu-cau, pet-project-thuc-hanh]
related: [prioritize-nfr-wallet-vs-social-network, system-design-interview-first-10-minutes]
---

## Trả lời ngắn

**Functional requirement** (yêu cầu chức năng) mô tả hệ thống **làm gì**: chuyển tiền, rút gọn link, xem feed. **Non-functional requirement** (NFR, yêu cầu phi chức năng) mô tả làm **tốt đến đâu**: latency, availability, consistency, bảo mật, chi phí. Functional quyết định **API và data model**; NFR quyết định **kiến trúc**. NFR chỉ có giá trị khi **đo được**.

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

## Tóm tắt

- Functional: làm gì → API, data model.
- NFR: tốt đến đâu → kiến trúc.
- Mỗi NFR cần một con số và một cách đo.
- Idempotency, availability thêm sau thường phải làm lại kiến trúc.

## Câu hỏi nối tiếp

- **NFR nào quan trọng nhất cho hệ thống X?** Xếp hạng và giải thích vì sao, đừng liệt kê ngang hàng.
- **NFR xung đột nhau thì sao?** Chỉ ra (consistency vs availability, latency vs chi phí) và nói rõ hy sinh cái nào.
- **Bẫy:** "NFR là phần phụ làm sau." Thêm availability hay idempotency sau khi đã có kiến trúc thường phải làm lại từ đầu.

::::deep[Một NFR đo được gồm những phần nào]
Một NFR đầy đủ có bốn phần: **metric** (p95 latency, tỉ lệ request thành công), **ngưỡng** (< 200 ms, 99,95%), **điều kiện** (500 RPS, 10 triệu bản ghi, giờ cao điểm), và **cửa sổ đo** (mỗi tháng, mỗi 5 phút). Thiếu điều kiện tải thì "p95 < 200 ms" có thể đúng trên máy dev nhưng sai hoàn toàn trên production.
::::
