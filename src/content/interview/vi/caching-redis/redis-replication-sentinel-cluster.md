---
title: "Replication, Sentinel và Redis Cluster hoạt động thế nào, khi nào chọn cái nào?"
level: senior
access: max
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
  wrong:
    - "Master trả OK ngay sau khi tự ghi xong, không đợi replica xác nhận."
    - "Sentinel chỉ giám sát và promote. Nó không lưu lệnh ghi nào để phát lại."
    - "Client đã nhận OK nên không có lý do gửi lại. `MOVED` là chuyển hướng slot của Cluster, không liên quan Sentinel."
---

## Trả lời ngắn

Replication bất đồng bộ nên failover có thể mất ghi cuối. Dữ liệu vừa một node thì dùng Sentinel tự đổi master; không vừa thì Cluster chia key ra nhiều node.

```mermaid
flowchart TD
  Q{"Dữ liệu vừa một node?"} -->|"có"| SE["Master + replica,<br/>ít nhất 3 Sentinel"]
  Q -->|"không"| C["Redis Cluster"]
  C -->|"CRC16 mod 16384"| SL["Slot trên nhiều master"]
```

**3 ý phải nói:**

1. Có replica vẫn có thể mất ghi cuối.
2. Sentinel cần ít nhất 3 máy.
3. Cluster: nhiều key cùng lệnh phải cùng slot.

## 1. Replication bất đồng bộ có thể mất ghi cuối

Master chạy xong `SET` là trả OK luôn, rồi mới gửi lệnh sang replica. Master chết đúng lúc đó thì replica lên thay không có lệnh `SET` kia. Client không hề biết.

## 2. Sentinel chọn master mới khi master chết

Sentinel đứng ngoài canh master, không giữ dữ liệu. Khi master chết:

1. Một sentinel thấy master im lặng quá lâu.
2. Đủ số sentinel đồng ý (quorum) thì coi master đã chết.
3. Một sentinel được bầu làm trưởng, chọn replica tốt nhất để lên master.
4. Client hỏi sentinel để biết master hiện tại.

Đặt trên ba máy thì mất một máy vẫn còn đa số.

## 3. Redis Cluster chia slot và lỗi `CROSSSLOT`

Cluster có 16.384 slot, mỗi master giữ một dải, slot của key là `CRC16(key) mod 16384`. `MGET` hay script Lua chỉ chạy khi các key cùng slot, khác slot là lỗi `CROSSSLOT`.

Cách chữa là hash tag: Redis chỉ băm phần trong ngoặc nhọn, nên `{order:42}:items` và `{order:42}:total` về chung một slot. `MOVED` là slot đã sang hẳn node khác, `ASK` là đang chuyển dở, chỉ đổi hướng lần gọi đó.

Cluster tự failover, không cần Sentinel. Nhưng dữ liệu còn vừa một node thì cứ dùng Sentinel cho đỡ lo chuyện slot.

## Câu hỏi nối tiếp

- **Chống split-brain thế nào?** `min-replicas-to-write 1` để master bị cô lập ngừng nhận ghi.
- **Đọc từ replica được không?** Được, nhưng có thể cũ; đừng dùng khi cần đọc ngay sau ghi.
- **Bẫy:** Coi replica là bảo hiểm mất dữ liệu. Replica chưa nhận kịp mà failover thì lệnh ghi cuối vẫn mất.
