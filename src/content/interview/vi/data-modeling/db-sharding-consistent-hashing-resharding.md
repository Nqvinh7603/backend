---
title: "Resharding thế nào khi tăng số shard, consistent hashing và virtual node giúp gì?"
level: senior
access: pro
order: 840
subtopic: partition-sharding
tags: [sharding, consistent-hashing, resharding]
posts: [sharding-chon-shard-key-va-resharding]
related: [shard-key-selection-cross-shard-queries, partition-vs-sharding]
---

## Trả lời ngắn

Với `hash % N`, **đổi N làm phần lớn key đổi chỗ**: 8 → 12 di chuyển khoảng 2/3 dữ liệu. Cách thực tế cho DB: **chia trước thành nhiều logical shard** (ví dụ 1.024), giữ **bản đồ logical → máy**, và chỉ di chuyển nguyên khối logical shard. **Consistent hashing** đặt node và key lên một vòng: thêm node chỉ di chuyển khoảng **1/(N+1)** số key.

## 1. Vì sao `hash % N` khó mở rộng?

| Đổi số máy | Tỉ lệ key phải đổi chỗ |
|---|---|
| 4 → 5 | ~80% |
| 8 → 12 | ~2/3 |
| Consistent hashing, N → N+1 | ~1/(N+1) |

## 2. Resharding 8 → 12 bằng logical shard thế nào?

1. `logical = hash(user_id) % 1024`; ban đầu mỗi máy giữ 128 logical shard.
2. Chọn khoảng 1/3 logical shard chuyển sang 4 máy mới; copy bằng **snapshot + CDC**.
3. Kiểm checksum, **cutover từng nhóm**: chặn ghi vài giây, chờ CDC đuổi kịp, đổi bản đồ, mở ghi.
4. Dọn dữ liệu cũ sau thời gian quan sát.

Vitess, Citus, DynamoDB/Cassandra đều dựa trên ý "**nhiều mảnh nhỏ hơn số máy**".

## 3. Consistent hashing chạy ra sao?

```java
TreeMap<Long, Node> ring = new TreeMap<>();
Node locate(String key) {
  var e = ring.ceilingEntry(hash(key));                     // node đầu tiên theo chiều kim đồng hồ
  return (e != null ? e : ring.firstEntry()).getValue();    // hết vòng thì quay về đầu
}
```

Node mới chiếm một đoạn vòng; chỉ key trong đoạn đó chuyển từ node kế tiếp sang. Gỡ node thì key dồn sang node kế tiếp: **không có vnode, node đó gánh gấp đôi**.

## 4. Virtual node giải quyết gì?

Mỗi node thật thành **nhiều điểm** trên vòng:

- **Tải đều hơn**: độ lệch giảm khoảng theo `1/√v` khi tăng số vnode `v`.
- **Node chết, phần dồn rải ra nhiều node**.
- **Node mạnh** nhận nhiều vnode hơn (trọng số).

Cái giá: bảng định tuyến N × v điểm; streaming và repair chạm nhiều máy. Cassandra từng mặc định 256 token/node, từ 4.0 còn 16 kèm thuật toán phân bổ token tốt hơn.

## Tóm tắt

- `hash % N` làm đổi chỗ phần lớn key khi thêm máy.
- Chia trước nhiều logical shard, di chuyển nguyên khối.
- Consistent hashing: thêm node chỉ di chuyển ~1/(N+1) key.
- Virtual node làm tải đều và rải phần dồn khi node chết.

## Câu hỏi nối tiếp

- **Chọn bao nhiêu logical shard?** Đủ lớn ngay từ đầu (lũy thừa của 2): rẻ lúc đầu, cứu bạn về sau.
- **Hot key thì sao?** Consistent hashing chia đều key, không chia đều tải khi một key nóng.
- **Có lựa chọn khác không?** Rendezvous hashing, đơn giản khi số node nhỏ.
- **Bẫy:** "Consistent hashing loại bỏ việc di chuyển dữ liệu." Nó chỉ giảm lượng phải di chuyển.
