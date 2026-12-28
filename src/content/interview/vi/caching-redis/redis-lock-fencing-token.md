---
status: hidden
title: "Redis lock có an toàn khi failover hay GC pause không? Redlock và fencing token giải quyết được gì?"
level: senior
access: pro
order: 440
subtopic: redis-patterns
tier: extended
tags: [distributed-lock, fencing-token, redlock]
posts: [redis-distributed-lock-review]
related: [redis-distributed-lock-basics, redis-replication-sentinel-cluster]
quiz:
  question: "Client A giữ Redis lock thì bị GC pause lâu hơn TTL; B lấy lock và ghi. A tỉnh dậy và ghi tiếp. Cái gì chặn được lần ghi của A?"
  options:
    - "Redlock trên 5 node Redis độc lập"
    - "Tăng TTL lên gấp đôi thời gian chạy trung bình"
    - "Nhả lock bằng Lua so token"
    - "Fencing token: storage từ chối token cũ hơn"
  answer: 3
  why: "Pause xảy ra sau khi đã lấy lock, nên không cơ chế nào phía Redis biết được; chỉ tài nguyên kiểm số token tăng dần mới chặn. Redlock giảm rủi ro failover, không chống được pause."
  wrong:
    - "Redlock giảm rủi ro mất lock khi failover. A bị pause sau khi đã lấy lock, và 5 node không biết điều đó."
    - "TTL dài hơn chỉ giảm xác suất. Một pause dài hơn TTL mới vẫn cho ra hai bên cùng ghi."
    - "Lua so token chỉ giúp A không xoá nhầm lock của B. Nó không chặn lệnh ghi của A vào storage."
---

## Trả lời ngắn

Không tuyệt đối: failover hay GC pause dài hơn TTL làm hai process cùng tưởng giữ lock. Muốn đúng thì nơi lưu phải từ chối token cũ (fencing token).

```mermaid
flowchart TD
  Q{"Làm trùng có sai nghiệp vụ?"} -->|"không, chỉ tốn"| R["Redis lock là đủ"]
  Q -->|"có"| D{"Dữ liệu nằm trong DB?"}
  D -->|"có"| DB["FOR UPDATE, cột version"]
  D -->|"không"| F["Fencing token"]
```

**3 ý phải nói:**

1. Lock Redis có thể mất.
2. Token tăng dần, token cũ bị từ chối.
3. Dữ liệu trong DB thì dùng lock DB.

## 1. GC pause làm client mất lock mà vẫn ghi đè

A lấy lock, nhận token 33, rồi JVM dừng vì GC lâu hơn TTL. Lock hết hạn, B lấy được với token 34 và ghi tồn kho. A chạy tiếp, không biết đã mất lock, và gửi lệnh ghi.

Redis không biết điều này. Chỉ nơi nhận lệnh ghi chặn được, bằng cách nhớ token lớn nhất đã gặp:

```sql
UPDATE inventory SET qty = :qty, fence = :token
WHERE sku = :sku AND fence < :token;   -- 0 dòng: token cũ, bị từ chối
```

Lúc A ghi thì `fence` đã là 34, điều kiện `34 < 33` sai nên không dòng nào đổi. Câu SQL này cho mỗi token ghi một lần; một lượt giữ lock cần ghi nhiều lần thì đổi thành `<=`.

## 2. Failover cũng làm hai bên cùng giữ lock

Redis chép dữ liệu sang replica bất đồng bộ. Master chết trước khi chép key lock thì replica lên thay không hề có lock đó, và client khác lấy được ngay. Redlock giảm rủi ro này, nhưng không giúp gì cho A ở mục 1.

## 3. Dữ liệu trong DB thì dùng `FOR UPDATE` hoặc `version`

Tồn kho nằm ngay trong DB thì chọn `SELECT ... FOR UPDATE` hoặc cột `version`: lock và dữ liệu chung một transaction nên không có khoảng hở. Để dành Redis lock cho việc làm trùng chỉ tốn công, như cron nên chạy ở một instance.

## Câu hỏi nối tiếp

- **Redlock là gì?** Lấy lock trên đa số trong 5 Redis độc lập; giảm rủi ro failover, không chống được pause.
- **Lấy token tăng dần ở đâu cho chắc?** ZooKeeper hoặc etcd (có số revision tăng dần).
- **Bẫy:** Tăng TTL chỉ làm lỗi hiếm hơn. Một lần pause dài hơn TTL mới vẫn cho hai bên cùng ghi.
