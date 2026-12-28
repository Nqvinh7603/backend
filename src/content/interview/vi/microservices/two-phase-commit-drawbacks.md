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

Coordinator hỏi mọi bên đã sẵn sàng chưa; tất cả YES thì commit, có một NO thì rollback. 2PC giữ khoá suốt hai pha và kẹt nếu coordinator chết giữa chừng.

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

## 1. Hai pha prepare và commit của 2PC

Trừ tiền ở DB A, cộng ở DB B, hai việc phải cùng xong hoặc cùng huỷ. Commit A trước rồi B lỗi thì mất tiền. 2PC chèn thêm một pha hỏi:

```text
Pha 1: coordinator → prepare → A, B   (mỗi bên ghi log, giữ lock, trả YES/NO)
Pha 2: tất cả YES → commit;  có NO → rollback
```

Trả YES là hứa sẽ commit được khi có lệnh, kể cả sau khi khởi động lại.

## 2. Coordinator chết làm participant kẹt in-doubt

Khi coordinator chết, A không biết B đã nhận lệnh gì. Tự commit hay tự rollback đều có thể trái với B, nên A chỉ biết chờ (in-doubt). Trong lúc đó dòng số dư vẫn bị khoá, giao dịch khác muốn sửa phải chờ.

Không có sự cố thì khoá vẫn bị giữ qua hai vòng mạng, nhiều người cùng sửa một dòng thì throughput giảm mạnh. Mọi bên cũng phải cùng sống mới commit được.

## 3. Khi nào vẫn nên dùng 2PC

Hai tài nguyên nội bộ, tải thấp, cần đúng tuyệt đối, như một DB với hàng đợi JMS cũ qua JTA.

Giữa các microservice thì khó hơn, vì REST, Kafka và phần lớn NoSQL không hỗ trợ XA, chuẩn chung của 2PC. Nên gom dữ liệu phải đúng cùng lúc vào một service để dùng transaction thường, phần còn lại nối bằng saga và outbox.

## Câu hỏi nối tiếp

- **Sao Spanner, CockroachDB dùng 2PC vẫn ổn?** Trạng thái coordinator được nhân bản bằng Paxos hoặc Raft, một máy chết có máy khác làm tiếp.
- **Distributed transaction có tăng TPS không?** Không, nó làm chậm đi để giữ đúng. Muốn nhanh thì tìm nút thắt trước.
- **Bẫy:** Coordinator mất luôn log thì phải có người quyết tay từng giao dịch, quyết sai là hai DB lệch nhau.
