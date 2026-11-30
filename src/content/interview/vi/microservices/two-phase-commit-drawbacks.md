---
title: "Two-phase commit (2PC) hoạt động thế nào, và vì sao microservices ít dùng nó?"
level: mid
access: free
order: 410
subtopic: distributed-transactions
tags: [distributed-transaction, 2pc, xa]
posts: [distributed-transaction-saga-2pc-outbox]
related: [saga-orchestration-vs-choreography, kafka-dual-write-outbox, saga-isolation-semantic-lock-tcc]
---

## Trả lời ngắn

**2PC** (two-phase commit): coordinator gửi `prepare` tới mọi participant; tất cả trả lời yes thì gửi `commit`, có bên no hoặc timeout thì `rollback`. Nhược điểm: **giữ khoá suốt hai pha**, độ trễ theo bên **chậm nhất**, và **bị kẹt** (blocking) khi coordinator chết sau prepare. Microservices ít dùng vì Kafka, REST của đối tác **không hỗ trợ XA**, và nó buộc các service phải sống cùng nhau.

## 1. Hai pha diễn ra thế nào?

```text
Pha 1: coordinator → prepare → A, B   (mỗi bên ghi redo/undo, giữ lock, trả YES/NO)
Pha 2: tất cả YES → commit;  có NO → rollback
```

## 2. Vấn đề của 2PC là gì?

- **Blocking**: participant đã YES phải chờ quyết định; coordinator chết thì dòng bị khoá tới khi nó hồi phục (**in-doubt transaction**).
- **Khoá dài**: lock giữ qua ít nhất hai vòng mạng; tranh chấp cao làm throughput tụt mạnh.
- **Availability là tích**: mọi bên phải sống cùng lúc.
- **Hỗ trợ hạn chế**: XA có ở PostgreSQL (`PREPARE TRANSACTION`), MySQL, JMS; **không có** ở REST, phần lớn NoSQL, Kafka.

## 3. Khi nào 2PC vẫn hợp lý?

- Trong Java: **JTA** với Atomikos/Narayana.
- Hai resource trong **cùng hệ thống nội bộ**, tải thấp, cần atomicity tuyệt đối (ví dụ DB + JMS cũ).

## 4. "Dùng distributed transaction để tăng TPS"?

- Distributed transaction là để **giữ đúng** (atomicity), **không để nhanh**.
- Nó chỉ không làm chậm khi dữ liệu đã chia tốt, ít tranh chấp khoá.
- Tranh nhau cùng tài nguyên thì thêm node chỉ thêm vòng mạng và thời gian giữ khoá.
- Hỏi lại **nút thắt thật** (tranh chấp, I/O, CPU), rồi mới chọn shard, cache hay đổi thiết kế.

## Tóm tắt

- 2PC: prepare rồi commit/rollback.
- Giữ khoá lâu, chậm theo bên chậm nhất, kẹt khi coordinator chết.
- Không có XA ở REST, Kafka, phần lớn NoSQL.
- Microservices: đặt invariant trong một service, phần còn lại saga + outbox.

## Câu hỏi nối tiếp

- **3PC có giải quyết blocking không?** Giảm trong mô hình lý thuyết, nhưng không chịu được network partition; hầu như không dùng thực tế.
- **Spanner, CockroachDB dùng 2PC sao vẫn ổn?** Kết hợp 2PC với Paxos/Raft để coordinator không là điểm chết.
- **Bẫy:** "2PC đảm bảo nhất quán trong mọi tình huống lỗi." Coordinator mất log hoặc heuristic commit vẫn để lại trạng thái lệch.

::::deep[Heuristic commit là gì]
Khi participant chờ quyết định quá lâu (coordinator chết hẳn), một số hệ thống cho phép quản trị viên hoặc chính participant **tự quyết** commit hay rollback để nhả khoá: đó là heuristic decision. Nếu nó đoán khác quyết định thật của coordinator, hai bên lệch nhau và phải sửa tay. Đây là lý do "2PC đảm bảo atomicity" chỉ đúng khi coordinator và log của nó cuối cùng hồi phục.
::::
