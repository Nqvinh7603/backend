---
title: "Định lý CAP nói gì, chữ C trong CAP khác ACID ra sao, và quorum R + W > N giúp gì?"
level: mid
access: free
order: 430
subtopic: scale-reliability
tags: [cap, consistency, distributed-systems]
posts: [nguyen-tac-scalability-performance-availability]
related: [prioritize-nfr-wallet-vs-social-network, availability-99-5-to-99-95]
quiz:
  question: "Khi có network partition, luồng trừ số dư ví điện tử nên chọn hành vi nào?"
  options:
    - "AP: node nào cũng nhận ghi, mạng lành thì đồng bộ lại"
    - "Bỏ qua partition, vì CAP cho chọn đủ cả C, A lẫn P"
    - "AP như feed, vì availability luôn quan trọng hơn hết"
    - "CP: thà trả lỗi còn hơn trừ tiền dựa trên số dư cũ"
  answer: 3
  why: "Partition chắc chắn xảy ra, nên chọn C hay A theo từng luồng. Số dư ví sai là mất tiền thật, nên chọn CP; feed thì chấp nhận AP vì dữ liệu cũ vài giây không gây hại."
---

## Trả lời ngắn

Khi có **network partition**, hệ phân tán phải chọn **Consistency** (đọc thấy bản mới nhất, hoặc lỗi) hay **Availability** (node còn sống đều trả lời). Partition không tránh được, nên câu hỏi thật là **CP hay AP lúc sự cố**, cho từng luồng.

```mermaid
flowchart TD
  P{"Có network partition?"}
  P -->|"Có, cần đúng"| CP["CP: từ chối phía thiểu số"]
  P -->|"Có, cần trả lời"| AP["AP: trả lời, có thể cũ"]
  P -->|"Không"| EL["PACELC: latency hay consistency"]
```

**3 ý phải nói:**

1. Không phải "chọn 2 trong 3": **partition chắc chắn xảy ra**, chọn C hay A **theo từng luồng** (số dư ví CP, feed AP).
2. **PACELC**: lúc bình thường vẫn đổi **latency lấy consistency**; quorum **R + W > N** cho đọc thấy bản mới nhất (có điều kiện).
3. **C trong CAP** là linearizability giữa các bản sao, khác **C trong ACID** (dữ liệu thoả ràng buộc nghiệp vụ).

## 1. CP và AP khác nhau ra sao?

| | CP | AP |
|---|---|---|
| Khi partition | Từ chối đọc/ghi ở phía thiểu số | Vẫn trả lời, có thể dữ liệu cũ |
| Ví dụ | ZooKeeper, etcd, số dư ví | Cassandra (mặc định), DNS, feed, giỏ hàng |
| Đổi lại | Mất availability tạm thời | Phải hoà giải xung đột sau |

Một hệ thống chọn **khác nhau theo dữ liệu**: số dư CP, lịch sử giao dịch hay thông báo AP.

## 2. Không có partition thì sao? (PACELC)

- **PACELC**: khi không partition (Else), vẫn phải đổi **Latency** lấy **Consistency**.
- Ví dụ: replication đồng bộ sang region khác cho consistency, nhưng mỗi lần ghi tốn thêm hàng chục ms.

## 3. Quorum hoạt động thế nào?

```text
N bản sao, ghi chờ W node, đọc hỏi R node
R + W > N  → tập đọc và tập ghi luôn giao nhau ít nhất 1 node
N=3, W=2, R=2 (QUORUM) → mất 1 node vẫn đọc ghi được
W=1, R=1   → nhanh nhất, chỉ eventual consistency
```

## 4. C trong CAP khác C trong ACID thế nào?

- **CAP-C**: linearizability, mọi bản sao trông như một.
- **ACID-C**: dữ liệu thoả ràng buộc nghiệp vụ: constraint, foreign key, `CHECK (balance >= 0)`.
- Một hệ thống có thể linearizable mà vẫn vi phạm nghiệp vụ, và ngược lại.

## Câu hỏi nối tiếp

- **Quorum có đảm bảo linearizable tuyệt đối không?** Chưa (xem mục gập).
- **Hệ thống CA có tồn tại không?** Chỉ một node đơn; đã qua mạng thì phải chịu P.
- **Bẫy:** "Chọn 2 trong 3." Nói đúng là "khi partition xảy ra, chọn C hay A cho từng luồng".

::::deep[Vì sao quorum vẫn chưa phải linearizable]
R + W > N chỉ đảm bảo giao nhau **nếu** phiên bản được so đúng. Các trường hợp phá vỡ: **sloppy quorum** và **hinted handoff** (ghi tạm sang node ngoài tập N khi node chính chết), **last-write-wins** dựa trên timestamp khi đồng hồ các node lệch nhau, và đọc/ghi chồng nhau khi một lần ghi mới thành công ở một phần node. Muốn linearizable thật cần giao thức đồng thuận như Raft/Paxos (etcd, ZooKeeper).
::::
