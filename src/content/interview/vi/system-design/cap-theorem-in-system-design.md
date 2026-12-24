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

Khi **mạng giữa các node bị đứt** (partition), hệ phân tán chọn **Consistency** (đúng bản mới nhất, hoặc lỗi) hay **Availability** (luôn trả lời). Chọn **CP hay AP** theo từng luồng.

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

## 1. CP và AP khác nhau ra sao?

Giống hai chi nhánh ngân hàng mất liên lạc: hoặc tạm ngừng rút tiền (CP), hoặc vẫn cho rút và đối chiếu sau (AP).

| | CP | AP |
|---|---|---|
| Khi partition | Từ chối ở phía thiểu số | Vẫn trả lời, có thể dữ liệu cũ |
| Ví dụ | etcd, số dư ví | Cassandra, feed, giỏ hàng |

Số dư ví sai là mất tiền thật: **thà trả lỗi**. Feed cũ vài giây thì không sao.

## 2. Quorum giúp gì?

```text
N bản sao, ghi chờ W node, đọc hỏi R node
R + W > N → tập đọc và tập ghi giao nhau ít nhất 1 node
N=3, W=2, R=2 → mất 1 node vẫn đọc ghi được
```

## 3. C trong CAP khác C trong ACID thế nào?

- **CAP-C**: mọi bản sao trông như một.
- **ACID-C**: dữ liệu thoả constraint nghiệp vụ, ví dụ `CHECK (balance >= 0)`.

## Câu hỏi nối tiếp

- **Không có partition thì sao?** PACELC: vẫn đổi latency lấy consistency.
- **Hệ CA có tồn tại không?** Chỉ một node đơn.
- **Bẫy:** "Chọn 2 trong 3." Đúng là: khi partition, chọn C hay A cho từng luồng.
