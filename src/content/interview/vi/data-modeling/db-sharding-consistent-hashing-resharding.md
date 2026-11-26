---
title: "Resharding thế nào khi tăng số shard, consistent hashing và virtual node giúp gì?"
level: senior
access: pro
order: 1270
tags: [sharding, consistent-hashing, resharding]
posts: [sharding-chon-shard-key-va-resharding]
related: [shard-key-selection-cross-shard-queries, partition-vs-sharding]
---

## Trả lời ngắn

Với `hash % N`, đổi N làm phần lớn key đổi chỗ: 8 → 12 di chuyển khoảng 2/3 dữ liệu, 4 → 5 khoảng 80%. Cách thực tế cho DB: chia trước thành nhiều logical shard (ví dụ 1.024), bản đồ logical → vật lý, và chỉ di chuyển nguyên khối logical shard. Consistent hashing đặt node và key lên một vòng hash; thêm node chỉ di chuyển khoảng 1/(N+1) số key, lấy từ node kế tiếp. Virtual node chia mỗi node thật thành nhiều điểm để tải đều và phần dồn khi node chết rải ra nhiều node.

## Giải thích sâu

### Resharding 8 → 12 bằng logical shard

1. Thêm hàm `logical = hash(user_id) % 1024`; bản đồ ban đầu: 128 logical shard mỗi máy.
2. Chọn ~1/3 logical shard chuyển sang 4 máy mới; copy bằng snapshot + CDC.
3. Kiểm tra checksum, cutover từng nhóm: chặn ghi vài giây, chờ CDC đuổi kịp, đổi bản đồ, mở ghi.
4. Dọn dữ liệu cũ sau thời gian quan sát.

Vitess, Citus và DynamoDB/Cassandra đều dựa trên ý tưởng "nhiều mảnh nhỏ hơn số máy".

### Consistent hashing

```java
TreeMap<Long, Node> ring = new TreeMap<>();
Node locate(String key) {
  var e = ring.ceilingEntry(hash(key));
  return (e != null ? e : ring.firstEntry()).getValue();
}
```

Node mới chiếm một đoạn vòng; key trong đoạn đó trước thuộc node kế tiếp theo chiều kim đồng hồ, mọi key khác giữ nguyên. Gỡ node thì key dồn sang node kế tiếp — không có vnode, node đó gánh gấp đôi.

### Virtual node

Ít điểm mỗi node thì các đoạn rất lệch, có node giữ gấp 2–3 lần node khác; độ lệch giảm khoảng theo `1/√v` khi tăng số vnode `v`. Node mạnh nhận nhiều vnode hơn (trọng số). Cái giá: bảng định tuyến N × v điểm, mỗi node là hàng xóm của nhiều node nên streaming và repair chạm nhiều máy. Cassandra từng mặc định 256 token/node; từ 4.0 giảm còn 16 kèm thuật toán phân bổ token tốt hơn.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý Senior: chọn số logical shard đủ lớn ngay từ đầu (lũy thừa của 2) — rẻ lúc đầu, cứu bạn về sau.
- Theo dõi hot key: consistent hashing chia đều key, không chia đều tải nếu một key nóng.
- Rendezvous hashing là lựa chọn khác, đơn giản khi số node nhỏ.
- **Hiểu lầm thường gặp:** consistent hashing loại bỏ việc di chuyển dữ liệu — nó chỉ giảm lượng phải di chuyển.
