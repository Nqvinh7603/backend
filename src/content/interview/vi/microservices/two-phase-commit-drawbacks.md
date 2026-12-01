---
title: "Two-phase commit (2PC) hoạt động thế nào, và vì sao microservices ít dùng nó?"
level: mid
access: free
order: 410
subtopic: distributed-transactions
tags: [distributed-transaction, 2pc, xa]
posts: [distributed-transaction-saga-2pc-outbox]
related: [saga-orchestration-vs-choreography, kafka-dual-write-outbox, saga-isolation-semantic-lock-tcc]
quiz:
  question: "Coordinator 2PC chết ngay sau khi mọi participant đã trả YES cho `prepare`. Các participant ở trạng thái nào?"
  options:
    - "Tự commit sau timeout vì mọi bên đã đồng ý"
    - "Tự rollback ngay, dữ liệu về như cũ, không mất gì"
    - "Kẹt in-doubt, vẫn giữ khoá tới khi coordinator quay lại"
    - "Tự bầu một participant làm coordinator mới để commit tiếp"
  answer: 2
  why: "Sau khi trả YES, participant không được tự quyết vì không biết bên khác nhận commit hay rollback, nên giữ khoá chờ. Đây là điểm kẹt chính khiến 2PC ít được dùng trong microservices."
---

## Trả lời ngắn

**2PC**: coordinator gửi `prepare` tới mọi participant; tất cả YES thì `commit`, có NO hoặc timeout thì `rollback`. Nhược điểm: **giữ khoá suốt hai pha**, chậm theo bên **chậm nhất**, và **kẹt** khi coordinator chết sau prepare; Kafka, REST **không hỗ trợ XA**.

```mermaid
sequenceDiagram
  Coordinator->>A: prepare
  Coordinator->>B: prepare
  A-->>Coordinator: YES, giữ lock
  B-->>Coordinator: YES, giữ lock
  Note over A,B: Coordinator chết lúc này thì kẹt
  Coordinator->>A: commit
  Coordinator->>B: commit
```

**3 ý phải nói:**

1. **2PC**: coordinator gửi **prepare**, tất cả YES thì **commit**, có NO hoặc timeout thì **rollback**.
2. Nhược điểm: **giữ khoá suốt hai pha**, chậm theo bên **chậm nhất**, **kẹt** (in-doubt transaction) khi coordinator chết sau prepare.
3. REST, Kafka, phần lớn NoSQL **không có XA**; microservices đặt invariant trong một service, phần còn lại **saga + outbox**.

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

## Câu hỏi nối tiếp

- **3PC có giải quyết blocking không?** Giảm trong mô hình lý thuyết, nhưng không chịu được network partition; hầu như không dùng thực tế.
- **Spanner, CockroachDB dùng 2PC sao vẫn ổn?** Kết hợp 2PC với Paxos/Raft để coordinator không là điểm chết.
- **Bẫy:** "2PC đảm bảo nhất quán trong mọi tình huống lỗi." Coordinator mất log hoặc heuristic commit vẫn để lại trạng thái lệch.

::::deep[Heuristic commit là gì]
Khi participant chờ quyết định quá lâu (coordinator chết hẳn), một số hệ thống cho phép quản trị viên hoặc chính participant **tự quyết** commit hay rollback để nhả khoá: đó là heuristic decision. Nếu nó đoán khác quyết định thật của coordinator, hai bên lệch nhau và phải sửa tay. Đây là lý do "2PC đảm bảo atomicity" chỉ đúng khi coordinator và log của nó cuối cùng hồi phục.
::::
