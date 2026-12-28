---
title: "Consistent hashing là gì: vì sao `hash % N` vỡ khi thêm node, virtual node để làm gì?"
level: mid
access: free
order: 250
subtopic: building-blocks
tier: extended
tags: [consistent-hashing, partitioning, cache-cluster, scaling]
posts: [consistent-hashing-chia-du-lieu-khi-scale]
related: [db-sharding-consistent-hashing-resharding, load-balancer-how-it-works, redis-replication-sentinel-cluster]
quiz:
  question: "Cụm cache 4 node chia key bằng `hash(key) % 4`. Thêm node thứ 5 thì chuyện gì xảy ra?"
  options:
    - "Khoảng 80% key đổi node, cache miss ồ ạt dồn xuống DB"
    - "Chỉ khoảng 20% key chuyển sang node mới, phần còn lại giữ nguyên"
    - "Không key nào đổi chỗ vì hash của key không đổi"
    - "Node mới nằm trống cho tới khi các key cũ hết TTL"
  answer: 0
  why: "Với `% N`, đổi N từ 4 lên 5 làm phần lớn key (~4/5) đổi node, nên cache gần như trống lại. Chỉ dời ~1/N key là tính chất của consistent hashing, không phải của modulo."
  wrong:
    - "Đó là consistent hashing. Với `% N`, đổi N làm hầu hết key có số dư khác."
    - "Hash không đổi, nhưng số chia đổi từ 4 sang 5 nên số dư đổi theo."
    - "Công thức mới dùng ngay, nên khoảng 1/5 key trỏ tới node mới từ lượt đọc đầu tiên."
---

## Trả lời ngắn

Consistent hashing đặt node và key lên một vòng số, mỗi key thuộc về node đầu tiên phía sau nó. Thêm một node chỉ dời khoảng 1/N số key.

| Cách chia | Thêm node thứ 5 vào 4 node |
| --- | --- |
| `hash % N` | ~80% key đổi node |
| Vòng hash | ~20% key đổi node |
| Vòng + virtual node | ~20%, chia đều mọi node |

**3 ý phải nói:**

1. `% N` đổi N là gần hết key đổi chỗ.
2. Vòng hash: chỉ dời đoạn cạnh node mới.
3. Virtual node làm tải đều.

## 1. `hash % N` làm khoảng 80% key đổi node khi N từ 4 lên 5

Key `user:42` đang nằm ở node 1 của cụm cache 4 node. Thêm node thứ 5 thì nó sang node 2:

```java
Math.floorMod("user:42".hashCode(), 4); // node 1
Math.floorMod("user:42".hashCode(), 5); // node 2: đổi node
```

Node 2 chưa có key này nên lần đọc tới bị cache miss. Trong 20 giá trị hash liên tiếp, 16 giá trị đổi node như vậy, tức 80%, và phần lớn tải đọc dồn xuống DB.

## 2. Vòng hash chỉ dời key ở đoạn ngay trước node mới

Các giá trị hash từ 0 tới 2^32 − 1 nối đầu với cuối thành vòng. Hash key rồi lấy node đầu tiên phía sau, trong Java là `TreeMap.ceilingEntry`; hết vòng thì quay về `firstEntry`.

Node mới chỉ nhận key trong đoạn từ node đứng trước tới nó. Các đoạn khác giữ nguyên.

## 3. Virtual node chia đều key và tải của node chết

Cụm ít node thì vị trí dễ lệch, một node có thể giữ nửa số key. Vì vậy mỗi node thật được đặt ở 100–200 điểm trên vòng, máy mạnh gấp đôi thì gấp đôi số điểm.

Khi một node chết, tải của nó chia cho nhiều node khác.

## Câu hỏi nối tiếp

- **Hệ thống nào dùng?** Cassandra, DynamoDB. Redis Cluster dùng 16.384 slot cố định, cùng mục đích.
- **Dùng cho DB?** Được, nhưng còn phải chuyển dữ liệu; xem [resharding](https://steelreed.com/interview/data-modeling/db-sharding-consistent-hashing-resharding/).
- **Bẫy:** Consistent hashing không chữa được hot key. Key đó vẫn nằm trên một node, và node đó vẫn quá tải.
