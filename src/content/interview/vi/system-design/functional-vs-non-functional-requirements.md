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

Functional requirement mô tả hệ thống làm gì: người dùng chuyển tiền, rút gọn link, xem feed. Non-functional requirement (NFR) mô tả hệ thống làm việc đó tốt đến đâu: latency, availability, consistency, bảo mật, chi phí. Functional quyết định API và data model; NFR quyết định kiến trúc. Một NFR chỉ có giá trị khi đo được.

## Giải thích sâu

Hai hệ thống cùng functional requirement "gửi tin nhắn" có thể có kiến trúc hoàn toàn khác nhau: chat nội bộ 100 người chạy một Postgres là xong, còn 100 triệu người online cần WebSocket gateway, sharding và message store kiểu wide-column. Chính NFR tạo ra khác biệt đó.

| | Functional | Non-functional |
|---|---|---|
| Câu hỏi | Làm gì? | Tốt đến đâu? |
| Ví dụ | Tạo link ngắn, redirect | p99 redirect < 50 ms, 99,99% |
| Ảnh hưởng | API, data model, use case | Cache, replication, sharding, queue |
| Kiểm chứng | Test chức năng | Load test, chaos test, SLO |

Biến NFR mơ hồ thành đo được: "phải nhanh" thành "p95 < 200 ms ở 500 RPS với 10 triệu bản ghi"; "luôn chạy" thành "99,95%/tháng, RPO 0, RTO 15 phút". Có số thì mới review được thiết kế và viết được load test.

Một ví dụ kinh điển: API chuyển tiền luôn trả 200 nhưng thỉnh thoảng trừ tiền hai lần. Functional đúng, nhưng thiếu NFR về correctness/idempotency: request gửi lại (retry, mạng chập chờn) phải cho cùng kết quả. Đó là yêu cầu chất lượng, không phải tính năng mới.

Kiến trúc là các quyết định khó đảo ngược (ranh giới service, kho dữ liệu, sync hay async), thường do NFR dẫn dắt; thiết kế là chi tiết bên trong từng phần (class, schema, API).

## Mẹo trả lời / Câu hỏi nối tiếp

- Luôn gắn mỗi NFR với một con số và một cách đo (metric, ngưỡng, điều kiện tải).
- Nối tiếp hay gặp: "NFR nào quan trọng nhất cho hệ thống X?", câu trả lời tốt là xếp hạng và giải thích vì sao.
- Ý ghi điểm Senior: chỉ ra NFR xung đột nhau (consistency vs availability, latency vs chi phí) và nói rõ mình hy sinh cái nào.
- **Hiểu lầm thường gặp:** NFR là "phần phụ" làm sau. Thực ra thêm availability hay idempotency sau khi đã có kiến trúc thường phải làm lại từ đầu.
