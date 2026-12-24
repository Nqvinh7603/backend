---
title: "Two-phase commit (2PC) hoạt động thế nào, và vì sao microservices ít dùng nó?"
level: mid
access: pro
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
  wrong:
    - "Participant không biết coordinator đã kịp quyết commit hay abort. Tự commit có thể trái với bên đã nhận lệnh khác."
    - "Đã trả YES là đã hứa commit được. Tự rollback trong khi bên khác có thể đã nhận lệnh commit là dữ liệu lệch nhau."
    - "2PC chuẩn không có bước bầu coordinator. Participant chỉ chờ, vì vậy nó bị gọi là giao thức blocking."
---

## Trả lời ngắn

**2PC**: coordinator hỏi mọi bên "sẵn sàng chưa"; tất cả YES thì commit, có NO thì rollback. Nhược điểm: **giữ khoá suốt hai pha** và **kẹt** khi coordinator chết sau khi mọi bên đã YES.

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

1. Giữ khoá qua nhiều vòng mạng.
2. Coordinator chết thì các bên kẹt.
3. Microservices dùng saga + outbox.

## 1. Hai pha diễn ra thế nào?

Giống đám cưới: chủ lễ hỏi cả hai "có đồng ý không". Cả hai đã nói "có" mà chủ lễ ngất trước khi tuyên bố, thì không ai dám tự coi là đã cưới hay chưa.

```text
Pha 1: coordinator → prepare → A, B   (mỗi bên ghi log, giữ lock, trả YES/NO)
Pha 2: tất cả YES → commit;  có NO → rollback
```

## 2. Vấn đề của 2PC là gì?

- **Kẹt**: bên đã YES không được tự quyết vì không biết bên kia nhận commit hay rollback; giữ khoá tới khi coordinator quay lại.
- **Giữ lock lâu**: contention cao làm throughput tụt mạnh.
- **Availability là tích**: mọi bên phải sống cùng lúc.
- REST, Kafka, phần lớn NoSQL **không hỗ trợ XA** (chuẩn 2PC).

## 3. Khi nào 2PC vẫn hợp lý?

- Hai tài nguyên nội bộ, tải thấp, cần atomicity tuyệt đối (DB + JMS cũ, qua JTA).
- Trong microservices: đặt luật nhất quán trong **một service**, phần còn lại dùng **saga + outbox**.

## Câu hỏi nối tiếp

- **Spanner, CockroachDB dùng 2PC sao vẫn ổn?** Kết hợp 2PC với Raft/Paxos nên coordinator không là điểm chết.
- **Dùng distributed transaction để tăng TPS?** Không: nó để giữ đúng, không để nhanh; tìm nút thắt thật trước.
- **Bẫy:** "2PC đảm bảo nhất quán trong mọi tình huống lỗi." Coordinator mất log vẫn để lại trạng thái lệch.
