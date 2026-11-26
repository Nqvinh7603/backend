---
title: "Two-phase commit (2PC) hoạt động thế nào, và vì sao microservices ít dùng nó?"
level: mid
access: free
order: 140
tags: [distributed-transaction, 2pc, xa]
posts: [distributed-transaction-saga-2pc-outbox]
related: [saga-orchestration-vs-choreography, kafka-dual-write-outbox, saga-isolation-semantic-lock-tcc]
---

## Trả lời ngắn

Coordinator gửi `prepare` tới mọi participant; tất cả trả lời yes thì gửi `commit`, có bên no hoặc timeout thì `rollback`. Nhược điểm: giữ khoá suốt hai pha, độ trễ theo bên chậm nhất, và bị kẹt (blocking) khi coordinator chết sau prepare. Microservices ít dùng vì Kafka, REST API của đối tác không hỗ trợ XA, và nó buộc các service sống cùng nhau, trái với mục tiêu tự chủ.

## Giải thích sâu

```text
Pha 1: coordinator -> prepare -> A, B   (mỗi bên ghi redo/undo, giữ lock, trả YES/NO)
Pha 2: tất cả YES -> commit;  có NO -> rollback
```

Vấn đề:
- **Blocking**: participant đã YES phải chờ quyết định; coordinator chết thì dòng bị khoá tới khi nó hồi phục (in-doubt transaction).
- **Khoá dài**: lock giữ qua ít nhất hai vòng mạng; tranh chấp cao làm throughput tụt mạnh.
- **Availability là tích**: mọi bên phải sống cùng lúc.
- **Hỗ trợ hạn chế**: XA có ở PostgreSQL (`PREPARE TRANSACTION`), MySQL, JMS; không có ở REST, phần lớn NoSQL, Kafka.

Trong Java: JTA với Atomikos/Narayana. Hợp lý khi hai resource trong cùng hệ thống nội bộ, tải thấp, cần atomicity tuyệt đối (ví dụ DB + JMS cũ).

### "Dùng distributed transaction để tăng TPS"?

Distributed transaction là để giữ đúng (atomicity), không để nhanh. Nó chỉ không làm chậm khi dữ liệu đã chia tốt và ít tranh chấp khoá; nếu các giao dịch tranh nhau cùng tài nguyên, thêm node chỉ thêm vòng mạng và thời gian giữ khoá. Hỏi lại nút thắt thật (tranh chấp, I/O, CPU) rồi mới chọn shard, cache hay đổi thiết kế.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "3PC có giải quyết blocking không?" → giảm trong mô hình lý thuyết, nhưng không chịu được network partition, hầu như không dùng thực tế.
- Phân biệt: các DB phân tán (Spanner, CockroachDB) dùng 2PC kết hợp Paxos/Raft để coordinator không là điểm chết.
- Ý Senior: thay vì 2PC, đặt ranh giới để invariant quan trọng nằm trong một service, phần còn lại dùng saga + outbox.
- **Hiểu lầm thường gặp:** 2PC đảm bảo nhất quán trong mọi tình huống lỗi. Coordinator mất log hoặc heuristic commit vẫn để lại trạng thái lệch.
