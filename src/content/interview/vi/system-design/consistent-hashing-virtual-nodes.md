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

**Consistent hashing** (băm nhất quán) đặt node và key lên **một vòng số**; key thuộc node gần nhất phía sau. Thêm node chỉ dời **~1/N key**.

| Cách chia | Thêm node thứ 5 vào 4 node |
| --- | --- |
| `hash % N` | ~80% key đổi node |
| Vòng hash | ~20% key đổi node |
| Vòng + virtual node | ~20%, chia đều mọi node |

**3 ý phải nói:**

1. `% N` đổi N là gần hết key đổi chỗ.
2. Vòng hash: chỉ dời đoạn cạnh node mới.
3. Virtual node làm tải đều.

## 1. Vì sao `hash % N` vỡ khi resize?

Giống chia thư theo "số nhà chia 4 lấy dư": thêm người đưa thư thứ 5 thì gần như nhà nào cũng đổi người phụ trách. Với cache, đó là **cache miss** (không tìm thấy trong cache) hàng loạt dồn xuống DB.

```java
Math.floorMod("user:42".hashCode(), 4); // node 1
Math.floorMod("user:42".hashCode(), 5); // node 2: đổi node
```

## 2. Vòng hash chạy thế nào?

- **Vòng**: không gian hash 0 … 2^32, nối đầu với cuối.
- **Tìm node**: hash key, đi tới node đầu tiên phía sau (`TreeMap.ceilingEntry`).
- **Thêm node**: chỉ nhận key của đoạn ngay trước nó.

## 3. Virtual node giải quyết gì?

Ít node thì vị trí lệch, một node có thể ôm nửa số key. Mỗi node thật được đặt **100–200 điểm ảo**; máy mạnh gấp đôi thì gấp đôi điểm. Node chết thì tải chia cho nhiều node.

## Câu hỏi nối tiếp

- **Ai dùng?** Cassandra, DynamoDB; Redis Cluster dùng 16.384 slot cố định, cùng mục đích.
- **Dùng cho DB?** Còn phải chuyển dữ liệu; xem [resharding](https://steelreed.com/interview/data-modeling/db-sharding-consistent-hashing-resharding/).
- **Bẫy:** "Consistent hashing chống hot key." Không; một key nóng vẫn nằm trên một node.
