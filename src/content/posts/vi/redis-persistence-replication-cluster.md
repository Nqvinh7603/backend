---
title: "Redis: persistence, replication, Sentinel và Cluster"
description: "Redis giữ dữ liệu qua restart bằng RDB, AOF hay cả hai; replication bất đồng bộ mất gì khi failover; Sentinel bầu master mới ra sao; Cluster chia 16.384 hash slot, chuyển hướng MOVED/ASK và giới hạn lệnh nhiều key. Kèm cách chọn chế độ triển khai."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [redis-persistence, aof, rdb, redis-replication, redis-sentinel, redis-cluster]
---

> Cụm bài **Redis**: [1. Redis bên trong: vì sao nhanh](/posts/redis-ben-trong-vi-sao-nhanh) · **2. Persistence, replication, Sentinel và Cluster** · [3. Chọn cấu trúc dữ liệu cho bài toán thật](/posts/redis-cau-truc-du-lieu-thuc-te)

Một Redis chạy trên RAM có hai câu hỏi phải trả lời trước khi lên production: **restart thì còn gì** (persistence) và **máy chết thì sao** (replication, failover). Câu thứ ba đến khi dữ liệu hoặc lượng ghi vượt một máy: **chia thế nào** (Cluster). Bài này đi qua cả ba, với trọng tâm là những gì có thể mất và vì sao, vì đó là thứ phỏng vấn senior hay đào.

Đọc trước [phần 1](/posts/redis-ben-trong-vi-sao-nhanh) nếu chưa rõ event loop đơn luồng và vì sao `fork()` lại quan trọng.

## 1. Persistence: RDB, AOF và hybrid

### 1.1. RDB: chụp nhanh toàn bộ

RDB là một file nhị phân chứa toàn bộ dataset tại một thời điểm. Có hai cách tạo:

- `SAVE`: luồng chính tự ghi file, **chặn mọi lệnh** cho đến khi xong. Gần như không bao giờ dùng trên production.
- `BGSAVE`: Redis `fork()` ra tiến trình con; con ghi snapshot từ bản sao bộ nhớ của nó, cha tiếp tục phục vụ.

Lịch tự động theo cấu hình `save`. Mặc định Redis 7 là `save 3600 1 300 100 60 10000`: chụp nếu trong 1 giờ có ít nhất 1 thay đổi, trong 5 phút có 100, hoặc trong 1 phút có 10.000.

```mermaid
flowchart LR
  M[Tiến trình chính] -->|fork| C[Tiến trình con]
  M -->|tiếp tục nhận lệnh ghi| MEM[Trang bộ nhớ bị sửa được copy]
  C -->|đọc snapshot bộ nhớ tại lúc fork| F[dump.rdb.tmp]
  F -->|rename nguyên tử| R[dump.rdb]
```

`fork()` dùng **copy-on-write**: cha và con chia sẻ các trang bộ nhớ, chỉ trang nào bị cha sửa sau khi fork mới bị copy. Ghi càng nhiều trong lúc snapshot, bộ nhớ càng tăng; trường hợp xấu nhất gần gấp đôi.

Ưu điểm: file gọn, nạp lại nhanh (đọc tuần tự, không phải chạy lại lệnh), tiện cho backup và chuyển sang nơi khác. Nhược điểm: **mất mọi thay đổi kể từ lần chụp gần nhất** (có thể vài phút), và mỗi lần chụp là một lần `fork()` nặng.

:::pitfall[`fork()` của một instance lớn chặn luồng chính, và copy-on-write có thể gây OOM]{level=senior}
`fork()` phải copy bảng trang (page table) của tiến trình, việc này chạy trên luồng chính và tỷ lệ với dung lượng RAM: cỡ 10–20 ms mỗi GB trên máy ảo, nên instance 50 GB có thể dừng hàng trăm ms mỗi lần `BGSAVE` hoặc rewrite AOF. Thêm vào đó, trong lúc con đang ghi, mọi trang cha sửa đều bị copy; nếu `maxmemory` đặt sát RAM máy thì OOM killer có thể giết Redis. Theo dõi `latest_fork_usec` trong `INFO persistence`, tắt Transparent Huge Pages (nó làm copy-on-write copy từng trang 2 MB), chừa 30–50% RAM, và giữ mỗi instance vừa phải (vài chục GB trở xuống).
:::

### 1.2. AOF: ghi lại từng lệnh

AOF (append-only file) ghi nối đuôi mọi lệnh ghi. Thứ tự là **chạy lệnh trước, ghi log sau**: lệnh chạy xong trên bộ nhớ thì mới được đưa vào buffer AOF, rồi buffer được `write()` ra file và `fsync()` theo chính sách.

```mermaid
flowchart LR
  CMD[Lệnh ghi] --> EXE[Chạy trên bộ nhớ]
  EXE --> BUF[AOF buffer]
  BUF -->|write trước khi trả lời vòng sau| OS[Page cache của OS]
  OS -->|fsync theo appendfsync| DISK[(Disk)]
```

Ghi log **sau** khi chạy có hai cái lợi mà slide nhắc tới: không phải kiểm tra cú pháp lệnh trước khi ghi (lệnh sai đã bị từ chối khi chạy nên không bao giờ vào log), và việc ghi log không làm chậm chính lệnh đó. Cái giá: nếu chết giữa lúc lệnh đã chạy và log chưa ghi thì mất lệnh đó.

`appendfsync` quyết định mức an toàn:

| Giá trị | Ý nghĩa | Mất tối đa khi máy chết |
| --- | --- | --- |
| `always` | fsync sau mỗi vòng event loop có lệnh ghi | gần như không (vài lệnh trong vòng hiện tại) |
| `everysec` (mặc định) | fsync mỗi giây ở luồng nền | khoảng 1 giây, có thể tới 2 giây nếu disk chậm |
| `no` | để OS tự flush (Linux thường ~30 giây) | vài chục giây |

Lưu ý phân biệt: **tiến trình Redis chết** (bị kill, crash) thì dữ liệu đã `write()` vào page cache vẫn còn, OS sẽ ghi xuống. Chỉ khi **cả máy chết** (mất điện, kernel panic) thì phần chưa `fsync` mới mất.

AOF lớn dần theo thời gian, nên Redis **rewrite** định kỳ (`BGREWRITEAOF`, tự động theo `auto-aof-rewrite-percentage 100` và `auto-aof-rewrite-min-size 64mb`): tiến trình con ghi lại trạng thái hiện tại thành ít lệnh nhất (1.000 lần `INCR` thành một `SET`). Từ Redis 7, AOF là **multi-part**: một file base, các file incr, và một manifest, trong thư mục `appendonlydir`; rewrite chỉ tạo base mới và mở incr mới, không còn phải giữ buffer rewrite trong bộ nhớ như trước.

Nhược điểm AOF: file to hơn RDB, nạp lại chậm hơn (phải chạy lại lệnh), và với `always` hoặc disk nghẽn, việc ghi có thể làm chậm luồng chính.

:::pitfall[Disk chậm làm AOF `everysec` chặn luồng chính, không chỉ mất 1 giây dữ liệu]{level=senior}
Với `everysec`, `fsync` chạy ở luồng nền. Nhưng nếu lần `fsync` trước chưa xong sau 2 giây (disk nghẽn, cùng disk với rewrite AOF hay backup), luồng chính sẽ **chờ** khi `write()` tiếp, và log ghi "Asynchronous AOF fsync is taking too long (disk is busy?)". Lúc đó latency mọi lệnh tăng vọt. Đặt AOF trên disk riêng, cân nhắc `no-appendfsync-on-rewrite yes` (chấp nhận mất nhiều hơn khi đang rewrite), và cảnh báo trên `aof_delayed_fsync` trong `INFO persistence`.
:::

### 1.3. Hybrid: RDB ở đầu, AOF ở đuôi

Từ Redis 4.0 có `aof-use-rdb-preamble`, mặc định `yes` từ 5.0. Khi rewrite AOF, phần base được ghi ở **định dạng RDB** (nhanh, gọn), các lệnh mới sau đó nối tiếp dạng AOF. Khi khởi động, Redis nạp phần RDB rồi chạy lại phần lệnh còn lại.

Được cả hai: nạp nhanh gần như RDB, mất dữ liệu ít như AOF. Nhược điểm slide nêu: file không còn đọc được bằng mắt (phần đầu là nhị phân), và bản Redis trước 4.0 không đọc được. Ngày nay nhược điểm thứ hai gần như không còn ý nghĩa.

:::tradeoff[Chọn chế độ persistence theo vai trò của Redis]{level=senior}
- **Cache thuần** (mất thì nạp lại từ DB): tắt cả hai (`save ""`, `appendonly no`), hoặc chỉ RDB thưa để khởi động lại không bị "cache lạnh". Không trả giá `fork()` cho dữ liệu không cần.
- **Dữ liệu mất vài phút chấp nhận được** (bảng xếp hạng tính lại được, số liệu thống kê): RDB.
- **Dữ liệu cần bền** (session, hàng đợi, bộ đếm hạn mức, khoá): AOF `everysec` + hybrid preamble, cộng RDB định kỳ để backup ra ngoài. Mất tối đa khoảng 1 giây khi cả máy chết.
- **Không được mất một lệnh ghi nào**: Redis không phải công cụ đúng. Kể cả `appendfsync always`, replication vẫn bất đồng bộ nên failover có thể mất dữ liệu (mục 2). Dùng database có commit đồng bộ, hoặc dịch vụ như MemoryDB (ghi log đa vùng trước khi trả lời).
:::

## 2. Replication

### 2.1. Cách hoạt động

Một **master** nhận mọi lệnh ghi; các **replica** (slide gọi là slave, tên cũ đã đổi từ 5.0) nhận bản sao. Quy trình:

1. Replica kết nối, gửi `PSYNC <replid> <offset>`.
2. Lần đầu hoặc tụt quá xa: **full sync**. Master tạo RDB (từ Redis 7 mặc định `repl-diskless-sync yes`: stream thẳng qua socket thay vì ghi file), gửi cho replica, trong lúc đó gom các lệnh mới vào buffer, gửi tiếp sau khi replica nạp xong.
3. Sau đó master **stream từng lệnh ghi** cho replica, bất đồng bộ.
4. Đứt kết nối ngắn: **partial sync**. Master giữ một **replication backlog** (mặc định `repl-backlog-size 1mb`) chứa các lệnh gần nhất; nếu offset replica còn nằm trong backlog thì chỉ gửi phần thiếu.

Ưu điểm: mở rộng **đọc** (đọc từ replica), có bản dự phòng nóng. Nhược điểm: **không nhất quán** (replica trễ một chút), và bản thân replication không tự failover: master chết thì ai lên thay? Đó là việc của Sentinel hoặc Cluster.

:::pitfall[Backlog replication 1 MB mặc định làm replica full sync lại mỗi lần mạng chập chờn]{level=senior}
Với lượng ghi 5 MB/giây, backlog 1 MB chỉ giữ được 0,2 giây lệnh. Replica mất kết nối 1 giây là offset rơi khỏi backlog, phải full sync: master `fork()`, gửi cả dataset qua mạng, replica xoá dữ liệu cũ và nạp lại. Nếu trong lúc full sync lượng lệnh tích luỹ vượt `client-output-buffer-limit replica` (mặc định 256 MB / 64 MB trong 60 giây), master cắt kết nối và vòng lặp full sync bắt đầu lại, không bao giờ xong. Đặt `repl-backlog-size` bằng lượng ghi mỗi giây nhân số giây mất kết nối muốn chịu được (thường hàng trăm MB), và nới buffer replica.
:::

### 2.2. Bất đồng bộ nghĩa là có thể mất dữ liệu

Master trả lời client **trước khi** replica nhận lệnh. Nếu master chết ngay sau khi trả "OK" và một replica được đưa lên làm master, lệnh đó mất, dù client đã thấy thành công.

```mermaid
sequenceDiagram
  participant C as Client
  participant M as Master
  participant R as Replica
  C->>M: SET order:1 paid
  M-->>C: OK
  Note over M: master chết trước khi gửi lệnh
  Note over R: replica được bầu làm master mới
  C->>R: GET order:1
  R-->>C: nil
```

Hai công cụ giảm rủi ro, không loại bỏ:

- `WAIT numreplicas timeout`: client chặn đến khi lệnh ghi trước đó được ít nhất N replica xác nhận. Biến lệnh quan trọng thành "gần đồng bộ", nhưng replica xác nhận là đã nhận chứ chưa chắc đã fsync, và nếu timeout thì lệnh vẫn đã chạy trên master.
- `min-replicas-to-write N` + `min-replicas-max-lag S`: master **từ chối ghi** nếu có ít hơn N replica có độ trễ ≤ S giây. Giới hạn cửa sổ mất dữ liệu khi master bị cô lập (split brain).

### 2.3. Đọc từ replica

Đọc từ replica trải tải đọc nhưng có thể thấy dữ liệu cũ vài ms đến vài giây. Đúng cho dữ liệu chấp nhận trễ (danh mục sản phẩm, bảng xếp hạng); sai cho "đọc lại ngay thứ mình vừa ghi" (read-your-writes) như hồ sơ người dùng vừa sửa. Trong Lettuce chọn bằng `ReadFrom.REPLICA_PREFERRED` hoặc `ReadFrom.UPSTREAM`.

## 3. Sentinel: tự động failover

Sentinel là các tiến trình riêng (thường 3 hoặc 5, đặt trên máy khác nhau) làm ba việc:

1. **Giám sát** master và replica bằng `PING`.
2. **Tự động failover**: khi một sentinel không thấy master trả lời quá `down-after-milliseconds`, nó đánh dấu **subjectively down** (SDOWN). Khi đủ **quorum** sentinel cùng đồng ý, master thành **objectively down** (ODOWN). Các sentinel bầu một **leader** (cần đa số tuyệt đối, kiểu Raft), leader chọn replica tốt nhất (ưu tiên `replica-priority`, rồi offset replication lớn nhất, rồi run ID nhỏ nhất), gửi `REPLICAOF NO ONE` cho nó, và cấu hình các replica còn lại theo master mới.
3. **Service discovery**: client không hard-code địa chỉ master mà hỏi sentinel `SENTINEL get-master-addr-by-name mymaster`. Client Redis (Lettuce, Jedis) hỗ trợ sẵn và tự chuyển khi failover.

```mermaid
flowchart TB
  S1[Sentinel 1] -.giám sát.-> M[Master]
  S2[Sentinel 2] -.giám sát.-> M
  S3[Sentinel 3] -.giám sát.-> M
  M -->|replication| R1[Replica 1]
  M -->|replication| R2[Replica 2]
  APP[Ứng dụng] -->|hỏi master hiện tại| S1
  APP -->|đọc, ghi| M
```

Ưu điểm: giải quyết failover tự động, master mới lên trong vài giây đến vài chục giây. Nhược điểm: vẫn **bất đồng bộ** nên failover có thể mất lệnh ghi; thêm các tiến trình phải vận hành; và mọi lệnh ghi vẫn dồn vào **một master**, không mở rộng được ghi hay dung lượng.

:::pitfall[Hai sentinel không bao giờ đủ để failover an toàn]{level=senior}
Bầu leader cần **đa số** sentinel đang sống, không chỉ quorum. Với 2 sentinel, mất 1 máy (thường chính là máy chạy master và một sentinel) thì sentinel còn lại là 1/2, không phải đa số, nên không failover được, đúng lúc cần nhất. Dùng ít nhất 3 sentinel trên 3 máy (hay 3 vùng sẵn sàng) độc lập. Thêm nữa, khi master cũ bị cô lập mạng nhưng vẫn sống, nó vẫn nhận ghi từ client cùng phía, và các ghi đó mất khi nó quay lại làm replica; cấu hình `min-replicas-to-write 1` để nó tự ngừng nhận ghi.
:::

## 4. Redis Cluster: chia dữ liệu ra nhiều master

### 4.1. Hash slot

Cluster chia keyspace thành **16.384 hash slot**. Mỗi key thuộc slot `CRC16(key) mod 16384`, và mỗi master giữ một tập slot. Với ba master chia đều:

```mermaid
flowchart TB
  K1["CRC16(key2) mod 16384 = 4998"] --> M1["Master 1: slot 0-5460"]
  K2["CRC16(key1) mod 16384 = 9189"] --> M2["Master 2: slot 5461-10922"]
  K3["CRC16(foo) mod 16384 = 12182"] --> M3["Master 3: slot 10923-16383"]
  M1 --> S1[Replica 1]
  M2 --> S2[Replica 2]
  M3 --> S3[Replica 3]
```

Mỗi master có replica riêng. Các node nói chuyện với nhau qua **cluster bus** (cổng = cổng dữ liệu + 10000) bằng giao thức gossip: trao đổi ai sống ai chết, ai giữ slot nào. Khi đa số master thấy một master không trả lời quá `cluster-node-timeout`, replica của nó tự đứng ra xin bầu và lên thay. Không cần Sentinel.

Vì sao 16.384 mà không phải 65.536 (CRC16 cho tới 65.536 giá trị)? Mỗi gói heartbeat mang một bitmap slot của node gửi; 16.384 bit = 2 KB, còn 65.536 bit = 8 KB, quá nặng cho gói gửi liên tục. Và Cluster được thiết kế cho tối đa khoảng 1.000 master, 16.384 slot là đủ mịn.

Vì sao slot mà không phải consistent hashing? Slot cho phép **di chuyển từng slot** một cách tường minh (resharding, cân bằng), và trạng thái "slot nào ở đâu" là một bảng nhỏ mọi node và client đều cache được.

### 4.2. Client tìm đúng node: MOVED và ASK

Client gửi lệnh tới node bất kỳ. Nếu node đó không giữ slot của key:

- `-MOVED 3999 10.0.0.2:6379`: slot đã chuyển hẳn sang node khác. Client **cập nhật bảng slot** và gửi lại. Client tốt (Lettuce, Jedis `JedisCluster`) tự tải bảng slot lúc khởi động bằng `CLUSTER SHARDS` và gửi đúng node ngay từ đầu.
- `-ASK 3999 10.0.0.3:6379`: slot **đang di chuyển** dở dang; key này đã sang node mới. Client gửi `ASKING` rồi lệnh tới node mới **một lần**, không cập nhật bảng.

### 4.3. Lệnh nhiều key và hash tag

Lệnh đụng nhiều key (`MGET`, `SUNION`, `RENAME`, transaction `MULTI`, script Lua) chỉ chạy được khi **mọi key cùng một slot**; nếu không, Redis trả `CROSSSLOT Keys in request don't hash to the same slot`.

**Hash tag** giải quyết: nếu key chứa `{...}` không rỗng, chỉ phần trong ngoặc được băm. Mình viết lại hàm băm của Redis bằng Java để kiểm tra:

```java
static int slot(String key) {
    int open = key.indexOf('{');
    if (open >= 0) {
        int close = key.indexOf('}', open + 1);
        if (close > open + 1) key = key.substring(open + 1, close); // chỉ băm phần trong {}
    }
    return crc16(key.getBytes(StandardCharsets.UTF_8)) & 16383;     // = mod 16384
}
```

```text
crc16("123456789") = 0x31C3     (đúng giá trị chuẩn CRC16-XMODEM trong tài liệu Redis)
foo                  -> 12182
user_profile:34      -> 11933
user_session:34      -> 12053
user_profile:{34}    -> 9745
user_session:{34}    -> 9745
{}user:34            -> 3665    (ngoặc rỗng: băm cả key)
```

Không có tag, hai key của user 34 nằm ở hai slot (có thể hai node), nên `MGET user_profile:34 user_session:34` lỗi. Có tag `{34}`, cả hai cùng slot 9745.

:::pitfall[Hash tag quá thô dồn cả dữ liệu vào một slot]{level=senior}
Hash tag là công cụ để **gom vài key liên quan**, không phải để làm multi-key cho tiện. Đặt tag theo thứ có rất nhiều key (`{tenant:big-customer}`, `{2026-11-18}`) là dồn hàng triệu key và toàn bộ traffic của chúng vào **một slot trên một node**: node đó đầy bộ nhớ và quá tải trong khi node khác rảnh, và không thể chia nhỏ slot. Chọn tag ở mức một thực thể (một user, một giỏ hàng, một chuyến bay), và nếu cần gom theo nhóm lớn thì thiết kế lại để không cần lệnh nhiều key.
:::

### 4.4. Những thứ Cluster không cho

- Chỉ database 0, không có `SELECT`.
- Lệnh nhiều key, transaction, Lua chỉ trong một slot.
- `KEYS`/`SCAN` chỉ trên từng node; muốn duyệt toàn bộ phải lặp qua mọi master.
- Pub/sub thường phát tới mọi node (từ 7.0 có **sharded pub/sub** `SPUBLISH` để giới hạn theo slot).
- Client phải hỗ trợ cluster; một số thư viện cũ hoặc proxy không hỗ trợ.

Ưu điểm: failover tự động, mở rộng cả **đọc lẫn ghi** và dung lượng bằng cách thêm master, không phụ thuộc một master. Nhược điểm: vẫn bất đồng bộ (mất ghi khi failover), vận hành phức tạp hơn (resharding, cân bằng slot), và các giới hạn trên.

## 5. Chọn chế độ triển khai

Slide khuyến nghị Cluster. Mình nghĩ nên chọn theo nhu cầu:

:::tradeoff[Một node, master-replica, Sentinel hay Cluster]{level=senior}
- **Một node** (có thể kèm RDB): môi trường dev, cache phụ mà mất cũng không sao. Rẻ nhất, không HA.
- **Master + replica, failover thủ công**: muốn bản dự phòng nóng và trải đọc, chấp nhận vài phút gián đoạn khi chuyển tay.
- **Sentinel**: dữ liệu vừa một máy (vài chục GB), lượng ghi vừa một luồng chạy lệnh, cần failover tự động. Giữ được mọi lệnh nhiều key, `SELECT`, Lua tuỳ ý. Đây là lựa chọn hợp lý cho đa số hệ thống vừa và nhỏ.
- **Cluster**: dữ liệu hoặc lượng ghi vượt một node, hoặc muốn instance nhỏ để `fork()` nhanh. Phải thiết kế key với hash tag, chấp nhận giới hạn lệnh nhiều key.
- **Managed** (ElastiCache, Memorystore, Azure Cache): bỏ được phần lớn vận hành; vẫn phải hiểu các khái niệm trên để chọn cấu hình và hiểu sự cố.
- Không chế độ nào biến Redis thành kho **không mất dữ liệu**: replication luôn bất đồng bộ.
:::

## Bài tập

### Bài 1: chọn persistence và chế độ cho ba Redis

Đề: một hệ thống đặt vé có ba nhu cầu Redis: (a) cache kết quả tìm chuyến bay, 8 GB; (b) session đăng nhập của 2 triệu user, 3 GB, mất session thì user phải đăng nhập lại; (c) giữ ghế tạm 10 phút trước khi thanh toán, 200 MB, mất thì có thể bán trùng ghế. Chọn persistence, chế độ HA và eviction cho từng cái.

Lời giải:

- **(a) Cache tìm kiếm**: không persistence (hoặc RDB thưa để tránh cache lạnh), `allkeys-lru`, Sentinel hoặc một master + replica. Mất hết chỉ làm DB nóng lên một lúc; nên có cơ chế chống stampede khi khởi động lại.
- **(b) Session**: AOF `everysec` + hybrid, `noeviction` (không được tự bỏ session để nhường chỗ), Sentinel 3 node. Mất 1 giây session mới khi máy chết là chấp nhận được (user đăng nhập lại).
- **(c) Giữ ghế**: Redis **không nên** là nguồn sự thật. Ghế phải được giữ trong database bằng câu lệnh có điều kiện hoặc `SELECT ... FOR UPDATE` (xem [giữ ghế đồng thời](/posts/dat-ve-may-bay-giu-ghe-dong-thoi)); Redis chỉ làm lớp chắn nhanh phía trước hoặc bộ hẹn giờ hết hạn. Lý do: failover bất đồng bộ có thể làm mất một bản ghi giữ ghế vừa ghi, và hai người cùng mua một ghế. Nếu vẫn dùng Redis, tách instance riêng, `noeviction`, AOF, `min-replicas-to-write 1`, và DB vẫn kiểm tra lần cuối.

### Bài 2: tính kích thước backlog

Đề: master ghi trung bình 8 MB/giây lệnh replication, lúc cao điểm 20 MB/giây. Mạng giữa hai vùng có thể chập chờn tới 30 giây. Đặt `repl-backlog-size` bao nhiêu?

Lời giải: để partial sync vẫn được sau 30 giây ở cao điểm cần 20 MB × 30 = 600 MB, cộng biên an toàn thành khoảng 1 GB. Backlog chỉ cấp phát một lần trên master (dùng chung cho mọi replica) nên 1 GB là chi phí chấp nhận được so với một lần full sync dataset hàng chục GB. Đồng thời nới `client-output-buffer-limit replica` để full sync (nếu vẫn xảy ra) không bị cắt giữa chừng, và theo dõi `master_repl_offset` so với offset của replica để cảnh báo trễ.

## Câu hỏi phỏng vấn

### Mid

:::interview[RDB và AOF khác nhau thế nào?]{level=mid}
RDB là snapshot nhị phân toàn bộ dataset, tạo bằng `BGSAVE` (fork tiến trình con), nạp lại nhanh, file gọn, nhưng mất thay đổi từ lần chụp cuối. AOF ghi nối đuôi từng lệnh ghi, `fsync` theo `appendfsync` (mặc định mỗi giây), mất tối đa khoảng 1 giây nhưng file to và nạp chậm hơn, cần rewrite định kỳ. Hybrid (mặc định từ 5.0 khi bật AOF) ghi phần base dạng RDB rồi nối lệnh dạng AOF.
:::

:::interview[`BGSAVE` có chặn Redis không?]{level=mid}
Phần ghi file thì không, vì tiến trình con làm. Nhưng bản thân `fork()` chặn luồng chính trong lúc copy bảng trang, tỷ lệ với dung lượng RAM (hàng chục đến hàng trăm ms với instance lớn). Copy-on-write còn làm bộ nhớ tăng theo lượng ghi trong lúc snapshot. `SAVE` thì chặn hoàn toàn.
:::

:::interview[Replication trong Redis đồng bộ hay bất đồng bộ? Hệ quả là gì?]{level=mid}
Bất đồng bộ: master trả lời client trước khi replica nhận lệnh. Hệ quả: đọc từ replica có thể thấy dữ liệu cũ, và khi master chết rồi replica được đưa lên, các lệnh ghi đã trả "OK" nhưng chưa sang replica bị mất. `WAIT` và `min-replicas-to-write` giảm rủi ro nhưng không biến nó thành đồng bộ thật.
:::

:::interview[Hash tag trong Redis Cluster là gì?]{level=mid}
Phần `{...}` không rỗng trong key: chỉ phần đó được băm CRC16 để chọn slot. Dùng để đặt các key liên quan (`user_profile:{34}`, `user_session:{34}`) vào cùng một slot, nhờ đó chạy được lệnh nhiều key, transaction và Lua trên chúng. Đặt tag quá thô sẽ dồn nhiều key vào một node.
:::

### Senior

:::interview[Sentinel failover diễn ra thế nào? Cần bao nhiêu sentinel?]{level=senior}
Mỗi sentinel ping master; quá `down-after-milliseconds` không trả lời thì đánh dấu SDOWN. Đủ quorum đồng ý thì thành ODOWN. Sentinel bầu leader cần đa số, leader chọn replica (priority, offset lớn nhất, run ID), promote nó, cấu hình replica còn lại và thông báo cho client qua service discovery. Cần ít nhất 3 sentinel trên 3 máy độc lập để vẫn có đa số khi mất một máy.
:::

:::interview[Vì sao Redis Cluster có 16.384 slot?]{level=senior}
Heartbeat giữa các node mang bitmap slot; 16.384 bit là 2 KB, còn 65.536 bit là 8 KB, quá nặng khi gửi liên tục. Cluster nhắm tối đa khoảng 1.000 master nên 16.384 slot đủ mịn để chia đều. Slot cũng cho phép di chuyển dữ liệu từng phần tường minh khi resharding.
:::

:::interview[MOVED và ASK khác nhau thế nào?]{level=senior}
MOVED: slot đã thuộc node khác vĩnh viễn; client cập nhật bảng slot và từ đó gửi thẳng tới node mới. ASK: slot đang được di chuyển, key cụ thể này đã sang node đích; client gửi `ASKING` rồi lệnh tới node đích chỉ cho lần này, không cập nhật bảng slot vì slot vẫn chính thức thuộc node nguồn đến khi chuyển xong.
:::

:::interview[Khi nào chọn Sentinel thay vì Cluster?]{level=senior}
Khi dữ liệu vừa một node và lượng ghi vừa một luồng chạy lệnh: Sentinel cho failover tự động mà vẫn giữ mọi lệnh nhiều key, nhiều database và Lua không giới hạn slot, client đơn giản hơn. Chọn Cluster khi cần mở rộng ghi hoặc dung lượng vượt một node, hoặc muốn instance nhỏ để fork nhanh, và chấp nhận thiết kế key bằng hash tag.
:::

:::interview[Redis có thể dùng làm kho dữ liệu chính được không?]{level=senior}
Được với dữ liệu chấp nhận mất một chút (khoảng 1 giây với AOF everysec, nhiều hơn khi failover do replication bất đồng bộ) và vừa RAM. Không phù hợp cho dữ liệu cần đảm bảo không mất lệnh ghi đã xác nhận (tiền, tồn kho) hay cần truy vấn phức tạp, quan hệ, transaction nhiều bảng. Khi đó Redis là cache hoặc lớp tăng tốc phía trước database; hoặc dùng dịch vụ có log bền như MemoryDB.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| snapshot | /ˈsnæpʃɒt/ | ảnh chụp dữ liệu tại một thời điểm | "RDB takes a point-in-time snapshot in a forked child process." |
| append-only file | /əˈpend ˈəʊnli faɪl/ | file chỉ ghi nối đuôi | "The append-only file is fsynced once per second by default." |
| fsync | /ˈef sɪŋk/ | ép dữ liệu xuống disk | "Losing the process is fine; losing the machine loses what wasn't fsynced." |
| copy-on-write | /ˈkɒpi ɒn raɪt/ | chép trang khi bị ghi | "Heavy writes during a snapshot inflate memory through copy-on-write." |
| replication backlog | /ˌreplɪˈkeɪʃn ˈbæklɒɡ/ | bộ đệm lệnh để đồng bộ một phần | "A bigger backlog turns a full resync into a partial one." |
| full resync | /fʊl riːˈsɪŋk/ | đồng bộ lại toàn bộ | "A full resync forks the master and ships the whole dataset." |
| failover | /ˈfeɪləʊvə/ | chuyển sang node dự phòng | "Sentinel promotes the most up-to-date replica during failover." |
| quorum | /ˈkwɔːrəm/ | số phiếu tối thiểu để đồng ý | "Quorum marks the master down, but electing a leader needs a majority." |
| split brain | /splɪt breɪn/ | hai node cùng tưởng mình là master | "min-replicas-to-write limits writes lost to a split brain." |
| hash slot | /hæʃ slɒt/ | ô băm của Cluster | "Every key maps to one of 16,384 hash slots." |
| resharding | /riːˈʃɑːdɪŋ/ | chia lại dữ liệu giữa các node | "During resharding, clients may get ASK redirects." |
| redirect | /ˌriːdəˈrekt/ | chuyển hướng | "A MOVED redirect tells the client to refresh its slot map." |
| hash tag | /hæʃ tæɡ/ | phần `{}` quyết định slot | "We use a hash tag per user so multi-key commands work." |
| gossip protocol | /ˈɡɒsɪp ˈprəʊtəkɒl/ | giao thức lan truyền trạng thái | "Cluster nodes exchange health and slot ownership over a gossip protocol." |

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
