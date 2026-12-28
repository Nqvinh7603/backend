---
title: "Định lý CAP nói gì, chữ C trong CAP khác ACID ra sao, và quorum R + W > N giúp gì?"
level: mid
access: pro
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
  wrong:
    - "Hai node cùng nhận lệnh trừ trên số dư cũ thì một khoản tiền bị tiêu hai lần, đồng bộ lại cũng không đòi được."
    - "Partition là sự cố mạng, không tắt được. Khi nó xảy ra, CAP buộc chọn C hoặc A."
    - "Feed cũ vài giây thì không sao, còn số dư sai là mất tiền thật. Availability không phải lúc nào cũng thắng."
---

## Trả lời ngắn

Khi mạng giữa các node bị đứt (partition), hệ phân tán phải chọn: trả dữ liệu mới nhất hoặc báo lỗi (CP), hay luôn trả lời dù có thể cũ (AP). Chọn theo từng luồng.

```mermaid
flowchart TD
  P{"Có network partition?"}
  P -->|"Có, cần đúng"| CP["CP: từ chối phía thiểu số"]
  P -->|"Có, cần trả lời"| AP["AP: trả lời, có thể cũ"]
  P -->|"Không"| EL["PACELC: latency hay consistency"]
```

**3 ý phải nói:**

1. Partition chắc chắn xảy ra.
2. Số dư ví CP, feed AP.
3. C trong CAP khác C trong ACID.

## 1. Ví điện tử chọn CP, feed chọn AP khi có network partition

Ba node cùng giữ số dư ví là 100.000 đồng, rồi node A mất kết nối với B và C. Một lệnh trừ 80.000 tới A, một lệnh trừ 80.000 khác tới B. Nếu cả hai cùng nhận, khách tiêu 160.000 từ 100.000 đồng.

Hệ CP (như etcd) cho A từ chối ghi vì A thuộc phía thiểu số, chỉ B và C làm tiếp. Khách gặp lỗi nhưng tiền vẫn đúng, nên số dư ví chọn cách này. Feed hay giỏ hàng chọn AP (như Cassandra): node nào cũng trả lời, mạng nối lại thì đồng bộ sau. Người dùng thấy bài cũ vài giây cũng không sao.

## 2. Quorum R + W > N để lần đọc gặp lần ghi mới nhất

```text
N bản sao, ghi chờ W node, đọc hỏi R node
R + W > N → tập đọc và tập ghi giao nhau ít nhất 1 node
N=3, W=2, R=2 → mất 1 node vẫn đọc ghi được
```

Ghi xong ở A và B, đọc hỏi B và C thì B có bản mới; client so version và lấy bản đó. Với W=1, R=1, ghi vào A mà đọc từ C thì ra dữ liệu cũ.

## 3. Chữ C trong CAP khác chữ C trong ACID

C của CAP nói về các bản sao: đọc ở node nào cũng thấy lần ghi mới nhất. C của ACID nói về ràng buộc dữ liệu: transaction xong thì `CHECK (balance >= 0)` vẫn đúng.

## Câu hỏi nối tiếp

- **Không có partition thì sao?** Theo PACELC, vẫn phải chọn giữa latency và consistency.
- **Hệ CA có tồn tại không?** Chỉ khi chạy một node.
- **Bẫy:** Nói CAP là chọn 2 trong 3 là thiếu chính xác. Partition tự xảy ra, bạn chỉ được chọn C hay A lúc đó.
