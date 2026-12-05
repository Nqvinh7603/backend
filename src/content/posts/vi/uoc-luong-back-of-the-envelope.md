---
title: "Ước lượng back-of-the-envelope: con số phải thuộc và cách tính nhanh"
description: "Ước lượng trong system design để làm gì, các con số cần thuộc (giây trong ngày, kích thước kiểu dữ liệu, bảng số 9 của availability, latency), mẹo gom luỹ thừa 10, Little's Law, quy tắc 72, và bài URL shortener tính lại từng bước kèm chỗ hay bị tính thừa, rồi dùng con số để ra quyết định số server, cache, sharding."
date: 2026-11-18
area: system-design
level: mid
access: pro
kind: practice
series: system-design
tags: [system-design, estimation, capacity-planning, littles-law, interview]
---

Ước lượng biến "hệ thống lớn" thành "100 lần ghi và 10K lần đọc mỗi giây, 50 TB trong 4 năm". Bài này gom các con số cần thuộc, mẹo tính nhẩm, và làm lại bài URL shortener để thấy mỗi con số dẫn tới quyết định nào. Nên đọc trước [quy trình phỏng vấn system design](/posts/phong-van-system-design-quy-trinh-va-yeu-cau).

:::summary
```mermaid
flowchart LR
  A["Giả định và nói ra"] --> B["Quy về mỗi giây"]
  B --> C["Nhân hệ số đỉnh"]
  C --> D["Little's Law: thread, connection"]
  D --> E["Dung lượng, cache, băng thông"]
  E --> F["Quyết định"]
```

- Mục đích: biết hệ thống **cỡ nào** để quyết định sharding, cache, số server; cần đúng **bậc độ lớn**.
- 1 ngày ≈ 10⁵ giây, nên **1 triệu/ngày ≈ 12/giây**; luôn quy về "mỗi giây" trước.
- Gom luỹ thừa 10: M × K = G; viết đơn vị cạnh mọi con số.
- **Little's Law**: request đang xử lý = throughput × thời gian xử lý; ra số thread, connection, server.
- Bẫy hay gặp: tính theo **trung bình** mà quên **đỉnh** (thường gấp 2–10 lần).

**Đọc tiếp nếu:** bạn sắp gặp phần "ước lượng" trong phỏng vấn system design.
:::

::::sheet
### Ước lượng để làm gì
Ước lượng cho biết hệ thống **cỡ nào**: tìm bottleneck, quyết định cache, số server, có cần sharding. Không cần chính xác, cần đúng **bậc độ lớn**.

- Định mục tiêu: cần chịu bao nhiêu QPS
- Đánh giá: một database có chịu nổi không
- Tìm bottleneck: đọc, ghi, băng thông hay dung lượng
- Quyết định có cần partition, sharding

### Những con số phải thuộc
1 ngày ≈ 10⁵ giây, nên **1 triệu/ngày ≈ 12/giây**. Gom luỹ thừa 10: **M × K = G** (một triệu bản ghi 1 KB là 1 GB).

| Availability | Chết mỗi năm |
| --- | --- |
| 99,9% | ~8,8 giờ |
| 99,99% | ~52 phút |
| 99,999% | ~5,3 phút |

### Quy trình tính nhẩm
Viết đơn vị cạnh mọi con số, quy về **mỗi giây** trước, rồi nhân hệ số **đỉnh** (giờ cao điểm 2–3 lần, flash sale 10–100 lần).

```mermaid
flowchart TD
  A["Giả định và nói ra"] --> B["Quy về mỗi giây"]
  B --> C["Nhân hệ số đỉnh"]
  C --> D["Dung lượng, RAM, băng thông"]
  C --> E["Little's Law: thread, connection"]
  D --> F["Quyết định: cache, server, sharding"]
  E --> F
```

### Little's Law
**L = λ × W**: số request đang xử lý = tốc độ đến × thời gian xử lý. Ra số thread, connection, server.

```text
2.000 query/s × 5 ms  = 10 connection bận
2.000 query/s × 50 ms = 100 connection
→ DB chậm 10 lần làm cạn pool
30K QPS × 20 ms = 600 request cùng lúc
```

### Ví dụ URL shortener
Đề: 10 triệu ghi/ngày, đọc:ghi 100:1, giữ 4 năm. Mỗi bản ghi **~1,1 KB**; mỗi con số dẫn tới một quyết định.

| Đại lượng | Kết quả |
| --- | --- |
| Ghi / đọc | 100 TPS / 10K QPS, đỉnh ×3 |
| Lưu 4 năm | ~17,6 TB, ×3 bản sao ≈ 53 TB |
| Cache 20% | ~2,2 GB, một node Redis |
| Độ dài mã | 7 ký tự base62 |

### Ghi nhớ
- 300 TPS ghi: chưa cần sharding vì ghi.
- 53 TB mới là lý do chia dữ liệu.
- Quy tắc 72: tăng 25%/năm thì ~2,9 năm gấp đôi.
- Chữ Việt có dấu UTF-8 thường 2–3 byte, không phải 1.
### Điểm phỏng vấn
- 1 triệu request/ngày là bao nhiêu/giây? → Khoảng 12, đỉnh 30–40.
- 99,99% được chết bao lâu? → ~52 phút/năm, cần failover tự động.
- Ước thừa hay ước sát? → Thừa cho thứ khó đổi, sát cho thứ dễ thêm.
### Lỗi thường gặp
- Tính theo trung bình mà quên đỉnh, thường gấp 2–10 lần.
- Nhầm KB với MB vì không viết đơn vị cạnh con số.
- Tính cache theo link mới thay vì link đang được đọc nhiều.
::::

::::lab
**Nhiệm vụ:** Ước lượng MiniWallet cho 1 triệu người dùng (Phase 5, `wallet-service`), rồi đo byte thật mỗi dòng ledger và throughput một instance.

**Tự viết:** bảng ước lượng, SQL đo kích thước, phần so sánh · **Được nhờ agent:** script k6, lệnh chạy Postgres/Redis, câu `generate_series`.

1. Tính trên giấy: 30% hoạt động/ngày, 2 lần chuyển/người → transfer/ngày, TPS, peak ×10, ledger/năm ở 40 byte/dòng.
2. Chèn 500.000 `transfer` và 1.000.000 `ledger_entry` bằng `generate_series`, rồi `VACUUM ANALYZE`.
3. Lấy `pg_total_relation_size` chia số dòng, tách heap và index; tính lại dung lượng một năm.
4. Bắn k6 50 VU, 20 giây vào `POST /transfers` (10.000 tài khoản); ghi req/s, p95.
5. Đặt ước lượng cạnh số đo, giải thích chỗ lệch.

### Kết quả phải thấy
```text
   relname    |  rows   | heap  | indexes | total  | bytes_per_row
 ledger_entry | 1000000 | 65 MB | 60 MB   | 125 MB |           131
 transfer     |  500000 | 37 MB | 11 MB   | 47 MB  |            99
k6 50 VUs: http_reqs 808/s  p(50)=50.87ms p(95)=126.85ms  http_req_failed 0.00%
estimate: 600k transfers/day, peak 70 TPS, ledger 438M rows/year x 40 B = 17.5 GB
measured: ledger 131 B/row = 57 GB/year (+ transfer 22 GB); 1 instance ~800 TPS = 11x peak
```

### Thử phá
Xoá index `ledger_entry (account_id, id)` cho gần 40 byte: vẫn 90 byte/dòng (header tuple, line pointer, `numeric`, primary key), còn lịch sử một tài khoản từ Bitmap Index Scan 0,35 ms thành Parallel Seq Scan 15,8 ms ở 1 triệu dòng.

### Agent hỏi lại bạn
- 40 byte ước lượng thành 131 byte đo: phần nào nằm ở index?
- 800 TPS đo trên laptop đủ để nói "chưa cần shard"?
- Peak ×10 lấy từ đâu? Ngày lương về thì sao?
::::

## 1. Vấn đề

Một team tính URL shortener chịu **10K QPS đọc** rồi chọn 2 instance và một database. Đỉnh chiến dịch là 30K QPS. Đêm đầu tiên pool connection cạn, p99 lên 8 giây; họ đã tính theo trung bình.

## 2. Ý chính

Đi chợ cho đám cưới không đếm từng hạt gạo, nhưng phải biết 300 hay 3.000 khách: thuê nhà hàng hay dựng rạp. Ước lượng không cho con số đúng; nó cho bậc độ lớn đúng để quyết định những thứ đắt.

| Con số phải thuộc | Giá trị dùng để nhẩm |
| --- | --- |
| Giây trong 1 ngày / 1 năm | 10⁵ / 3 × 10⁷ |
| 1 triệu / 1 tỉ sự kiện mỗi ngày | ~12 / ~12K mỗi giây |
| `int` / `long`, `timestamp` / UUID | 4 / 8 / 16 byte |
| 99,9% / 99,99% / 99,999% availability | ~8,8 giờ / ~52 phút / ~5 phút chết mỗi năm |
| K, M, G, T, P | 10³, 10⁶, 10⁹, 10¹², 10¹⁵ (M × K = G) |

### 2.1 Mẹo tính nhanh

- **Quy về mỗi giây** trước, rồi mới ra dung lượng và băng thông.
- **Nhân hệ số đỉnh**: giờ cao điểm 2–3 lần, flash sale 10–100 lần.
- **Thiếu thì giả định và nói ra**: "giả định mỗi bản ghi 1 KB".
- **Little's Law** `L = λ × W`: 2.000 query/giây × 5 ms = 10 query cùng lúc; latency lên 50 ms là cần 100 connection.

### 2.2 Từ con số tới quyết định

| Con số (URL shortener) | Quyết định |
| --- | --- |
| 30K QPS đọc ở đỉnh | Redis trúng 90% còn ~3K QPS; một primary + 1–2 replica |
| 300 TPS ghi | một database chính dư sức, chưa cần sharding vì ghi |
| ~50 TB sau 4 năm (kể cả 3 bản sao) | lý do thật để chia dữ liệu |
| 30K × 20 ms = 600 request cùng lúc | 100 request/instance → 6, cộng dự phòng → 7–8 instance |

Ước thừa cho thứ **khó đổi** (khoá shard, độ dài mã); ước sát cho thứ **dễ thêm** (instance stateless, node cache).

## 3. Trong Java

```java
long writesPerDay   = 10_000_000L;
long secondsPerDay  = 100_000L;                          // làm tròn 86.400
long writeQps       = writesPerDay / secondsPerDay;      // 100
long readQpsPeak    = writeQps * 100 * 3;                // đọc:ghi 100:1, đỉnh x3 = 30.000
long recordBytes    = 1_100;                             // URL 1 KB + mã + user_id + 3 timestamp
long storageBytes   = recordBytes * writesPerDay * 365 * 4 * 3;  // 4 năm, 3 bản sao ≈ 48 TB
double latencySec   = 0.020;
double inFlight     = readQpsPeak * latencySec;          // Little's Law: 600 request cùng lúc
long instances      = (long) Math.ceil(inFlight / 100) + 1;     // 100/instance + 1 dự phòng = 7
double codes        = Math.pow(62, 7);                   // 3,5 × 10¹²: 7 ký tự base62 là dư
```

Ngôn ngữ khác: phép tính giống hệt; quan trọng là đơn vị nằm trong tên biến.

::::deep[Latency nên thuộc]
| Thao tác | Bậc độ lớn |
| --- | --- |
| Đọc L1 cache | ~1 ns |
| Đọc RAM | ~100 ns |
| Đọc 4 KB ngẫu nhiên từ SSD NVMe | ~10–100 µs |
| Round trip trong cùng datacenter | ~0,5 ms |
| Query đơn giản trên PostgreSQL có index | ~1 ms |
| Round trip Hà Nội – Singapore | ~30–50 ms |

Việc nặng CPU: số thread ≈ số core. Việc chờ I/O: số thread ≈ số core × (1 + thời gian chờ / thời gian tính), cũng là Little's Law áp cho một CPU.
::::

## 4. Làm việc với AI

**Giao cho AI:** dựng bảng ước lượng từ giả định của bạn, kiểm phép nhân luỹ thừa, đổi đơn vị.

**Tự kiểm trong ước lượng AI đưa ra:**

- [ ] Mọi con số có đơn vị; không lẫn KB với MB, bit với byte.
- [ ] Có hệ số đỉnh, không chỉ trung bình.
- [ ] Giả định ghi rõ (kích thước bản ghi, tỉ lệ đọc:ghi, thời gian giữ dữ liệu).
- [ ] Mỗi con số dẫn tới một quyết định cụ thể.

## 5. Bài tập

### Bài 1: Vị trí tài xế

500K tài xế online giờ cao điểm, mỗi tài xế gửi vị trí 4 giây một lần (lat, lng, thời điểm, id). Tính QPS ghi, băng thông vào, dung lượng lịch sử 30 ngày. AI đề xuất "ghi thẳng vào PostgreSQL". Bạn nghĩ sao?

::::deep[Lời giải Bài 1]
- **QPS ghi**: 5 × 10⁵ ÷ 4 = **125K/giây** ở đỉnh.
- **Một bản ghi**: 4 trường × 8 B = 32 B; gói tin thực tế ~200 B.
- **Băng thông vào**: 125K × 200 B = 25 MB/s.
- **30 ngày**: trung bình ~1/3 đỉnh → ~40K/giây × 10⁵ × 30 × 32 B ≈ 3,5–4 TB, chưa tính index và bản sao.

125K ghi/giây vượt xa một PostgreSQL. Tách: **vị trí hiện tại** trong Redis (GEO), ghi đè; **lịch sử** qua Kafka rồi ghi theo lô vào kho phân tích. Database giao dịch chỉ nhận sự kiện nghiệp vụ như "đã lấy hàng".
::::

### Bài 2: Pool connection

1.500 request/giây ở đỉnh, mỗi request 2 query, p50 = 4 ms, p99 = 40 ms, 6 instance. Pool mỗi instance bao nhiêu?

::::deep[Lời giải Bài 2]
- λ = 1.500 × 2 = 3.000 query/giây toàn cụm.
- Theo p50: 3.000 × 0,004 = 12 connection bận; theo p99: 3.000 × 0,04 = 120.
- Chia 6 instance: 2 tới 20 mỗi instance. Chọn **10–15**, kèm timeout lấy connection vài trăm ms để lỗi nhanh.
- Phía database: 6 × 15 = 90, sát `max_connections` mặc định 100 của PostgreSQL; thêm instance thì cần PgBouncer.
::::

## Tóm tắt

- 1 ngày ≈ 10⁵ giây; 1 triệu/ngày ≈ 12/giây.
- Luôn nhân hệ số đỉnh, không thiết kế theo trung bình.
- Little's Law ra số connection, thread, instance.
- Viết đơn vị cạnh mọi con số, nói rõ giả định.
- Ước thừa thứ khó đổi, ước sát thứ dễ thêm.

Đọc thêm: [Thiết kế URL shortener](/posts/thiet-ke-url-shortener).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| back-of-the-envelope | /bæk əv ði ˈen.və.loʊp/ | ước lượng nhanh trên giấy nháp | "Let me do a quick back-of-the-envelope estimate." |
| order of magnitude | /ˈɔːr.dɚ əv ˈmæɡ.nə.tuːd/ | bậc độ lớn | "I only need the right order of magnitude here." |
| peak traffic | /piːk ˈtræf.ɪk/ | tải đỉnh | "I'll assume peak traffic is three times the average." |
| read-to-write ratio | /riːd tə raɪt ˈreɪ.ʃi.oʊ/ | tỉ lệ đọc:ghi | "With a 100 to 1 read-to-write ratio, reads dominate." |
| replication factor | /ˌrep.ləˈkeɪ.ʃən ˈfæk.tɚ/ | số bản sao | "With a replication factor of three, we need about 50 terabytes." |
| headroom | /ˈhed.ruːm/ | khoảng dư | "Seven characters give us plenty of headroom." |
| capacity planning | /kəˈpæs.ə.t̬i ˈplæn.ɪŋ/ | lập kế hoạch dung lượng | "Capacity planning tells us when we'll need to partition." |
| throughput | /ˈθruː.pʊt/ | lưu lượng xử lý | "The write throughput is only a hundred per second." |
| round up | /raʊnd ʌp/ | làm tròn lên | "I'll round a day up to ten to the fifth seconds." |
| rule of thumb | /ruːl əv θʌm/ | quy tắc kinh nghiệm | "As a rule of thumb, one Redis node handles about 100K ops per second." |
