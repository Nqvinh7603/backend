---
title: "Replication, Sentinel và Redis Cluster hoạt động thế nào, khi nào chọn cái nào?"
level: senior
access: pro
order: 180
tags: [redis, replication, sentinel, cluster]
posts: [redis-persistence-replication-cluster]
related: [redis-persistence-rdb-aof, redis-lock-fencing-token, redis-latency-hot-key-big-key]
---

## Trả lời ngắn

Replication của Redis là bất đồng bộ: master trả OK trước khi replica nhận được, nên failover có thể mất các lệnh ghi gần nhất. Sentinel giám sát một master và các replica, tự failover khi đa số sentinel đồng ý master chết; hợp khi dữ liệu vừa một node. Redis Cluster chia keyspace thành 16384 slot trên nhiều master, vừa scale ghi vừa tự failover; đổi lại client phải hiểu cluster và thao tác nhiều key bị giới hạn trong một slot.

## Giải thích sâu

### Sentinel

Cần ít nhất 3 sentinel trên 3 máy/zone khác nhau. Một sentinel thấy master không phản hồi quá `down-after-milliseconds` thì đánh dấu SDOWN; đủ `quorum` sentinel đồng ý thì thành ODOWN; sentinel được bầu làm leader (cần đa số) chọn replica tốt nhất (priority, offset lớn nhất), promote và cấu hình lại các node khác. Client hỏi sentinel để biết master hiện tại.

### Cluster

- Slot = `CRC16(key) mod 16384`. Mỗi master giữ một dải slot, có replica riêng.
- 16384 slot vì bitmap slot trong gói heartbeat chỉ 2 KB; 65536 slot cần 8 KB mỗi gói, quá nặng, trong khi cluster thực tế không vượt khoảng 1000 node.
- Hash tag: chỉ phần trong `{}` được hash, `{order:42}:items` và `{order:42}:total` cùng slot, nên dùng chung được `MULTI`, Lua, `MGET`. Lạm dụng tag gây lệch tải.
- `MOVED`: slot đã thuộc node khác vĩnh viễn, client cập nhật bảng slot. `ASK`: slot đang migrate, chỉ chuyển hướng tạm cho một request (gửi `ASKING` trước), không cập nhật bảng.
- Atomic slot migration (Redis 8.4 `CLUSTER MIGRATION`, Valkey 9.0 `CLUSTER MIGRATESLOTS`) chép cả slot rồi trao quyền một lần, nên client gần như chỉ gặp `MOVED` ở cuối; `ASK` và `TRYAGAIN` còn ở cách chuyển từng key cũ.

| | Sentinel | Cluster |
|---|---|---|
| Dữ liệu | Vừa một node | Lớn hơn một node |
| Scale ghi | Không | Có |
| Multi-key | Tự do | Chỉ cùng slot |
| Database số | Có (`SELECT`) | Chỉ db 0 (Valkey 9.0 cho nhiều db) |

## Mẹo trả lời / Câu hỏi nối tiếp

- Split-brain: master cũ bị cô lập vẫn nhận ghi; giảm thiểu bằng `min-replicas-to-write 1` và `min-replicas-max-lag 10`.
- Hỏi tiếp: replica đọc có thể trả dữ liệu cũ, đừng dùng cho đọc-sau-ghi.
- Ý Senior: managed service (ElastiCache, MemoryDB) đổi chi phí vận hành lấy tiền; MemoryDB có transaction log bền.
- **Hiểu lầm thường gặp:** có replica là không mất dữ liệu khi failover. Replication async vẫn mất cửa sổ ghi cuối.
