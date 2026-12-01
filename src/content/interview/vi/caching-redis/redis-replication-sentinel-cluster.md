---
title: "Replication, Sentinel và Redis Cluster hoạt động thế nào, khi nào chọn cái nào?"
level: senior
access: pro
order: 510
subtopic: redis-ops
tags: [redis, replication, sentinel, cluster]
posts: [redis-persistence-replication-cluster]
related: [redis-persistence-rdb-aof, redis-lock-fencing-token, redis-latency-hot-key-big-key]
quiz:
  question: "Master nhận `SET`, trả OK, rồi chết trước khi replica nhận lệnh đó. Sentinel promote replica. Lệnh ghi đó thế nào?"
  options:
    - "Được giữ, vì master chỉ trả OK khi replica đã nhận"
    - "Sentinel phát lại lệnh từ log của nó lên master mới"
    - "Client tự gửi lại vì nhận được lỗi `MOVED`"
    - "Mất, vì replication của Redis là bất đồng bộ"
  answer: 3
  why: "Master trả OK trước khi replica nhận, nên failover có thể mất ghi cuối. Sentinel chỉ giám sát và promote, không lưu dữ liệu; `MOVED` là chuyện slot của Cluster."
---

## Trả lời ngắn

Replication của Redis là **bất đồng bộ**, nên failover có thể **mất các lệnh ghi gần nhất**. **Sentinel** tự failover cho dữ liệu **vừa một node**; **Redis Cluster** chia keyspace thành **16384 slot** trên nhiều master để **scale ghi**.

```mermaid
flowchart TD
  Q{"Dữ liệu vừa một node?"} -->|"có"| SE["Master + replica,<br/>ít nhất 3 Sentinel"]
  Q -->|"không, cần scale ghi"| C["Redis Cluster"]
  C -->|"CRC16 mod 16384"| SL["Slot trên nhiều master"]
  SL -->|"thao tác nhiều key"| H["Cùng slot nhờ hash tag"]
```

**3 ý phải nói:**

1. Master trả OK **trước khi** replica nhận: failover có thể **mất ghi cuối**.
2. **Sentinel** cần **≥ 3 sentinel**, đủ quorum thì ODOWN, leader chọn replica tốt nhất để promote; client hỏi sentinel để biết master.
3. **Cluster**: slot = `CRC16(key) mod 16384`, multi-key chỉ **cùng slot** (hash tag `{}`); `MOVED` cập nhật bảng slot, `ASK` chỉ tạm.

## 1. Sentinel failover thế nào?

Cần **ít nhất 3 sentinel** trên 3 máy/zone khác nhau.

1. Một sentinel thấy master không phản hồi quá `down-after-milliseconds`: **SDOWN** (chủ quan).
2. Đủ `quorum` sentinel đồng ý: **ODOWN** (khách quan).
3. Sentinel được bầu làm leader (cần đa số) **chọn replica tốt nhất** (priority, offset lớn nhất), promote, cấu hình lại các node khác.
4. Client **hỏi sentinel** để biết master hiện tại.

## 2. Cluster chia key ra sao?

- **Slot = `CRC16(key) mod 16384`**. Mỗi master giữ một dải slot, có replica riêng.
- **Vì sao 16384?** Bitmap slot trong gói heartbeat chỉ 2 KB; 65536 slot cần 8 KB mỗi gói, quá nặng, trong khi cluster thực tế không vượt khoảng 1.000 node.
- **Hash tag**: chỉ phần trong `{}` được hash. `{order:42}:items` và `{order:42}:total` cùng slot, nên dùng chung được `MULTI`, Lua, `MGET`. Lạm dụng tag gây lệch tải.

## 3. `MOVED` khác `ASK` thế nào?

| Phản hồi | Nghĩa | Client làm gì |
|---|---|---|
| `MOVED` | Slot đã thuộc node khác vĩnh viễn | Cập nhật bảng slot |
| `ASK` | Slot đang migrate | Chuyển hướng tạm một request (gửi `ASKING` trước), không cập nhật bảng |

Atomic slot migration (Redis 8.4 `CLUSTER MIGRATION`, Valkey 9.0 `CLUSTER MIGRATESLOTS`) chép cả slot rồi trao quyền một lần, nên client gần như chỉ gặp `MOVED` ở cuối; `ASK` và `TRYAGAIN` còn ở cách chuyển từng key cũ.

## 4. Sentinel hay Cluster?

| Tiêu chí | Sentinel | Cluster |
|---|---|---|
| Dữ liệu | Vừa một node | Lớn hơn một node |
| Scale ghi | Không | Có |
| Multi-key | Tự do | Chỉ cùng slot |
| Database số | Có (`SELECT`) | Chỉ db 0 (Valkey 9.0 cho nhiều db) |

## Câu hỏi nối tiếp

- **Chống split-brain thế nào?** Master cũ bị cô lập vẫn nhận ghi; giảm bằng `min-replicas-to-write 1` và `min-replicas-max-lag 10`.
- **Đọc replica được không?** Được, nhưng có thể cũ: đừng dùng cho đọc-sau-ghi. Managed service (ElastiCache, MemoryDB) đổi chi phí vận hành lấy tiền; MemoryDB có transaction log bền.
- **Bẫy:** "Có replica là không mất dữ liệu khi failover." Replication async vẫn mất cửa sổ ghi cuối.
