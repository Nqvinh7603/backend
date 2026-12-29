---
title: "Ước lượng back-of-the-envelope: con số phải thuộc và cách tính nhanh"
description: "Một team chọn 2 instance cho 10.000 lượt đọc mỗi giây và sập ngay đêm đầu. Làm lại phép tính của họ từng bước, từ số link mỗi ngày tới số máy, số connection và lúc nào mới cần chia dữ liệu."
date: 2026-11-18
area: system-design
level: mid
access: pro
kind: practice
series: system-design
tags: [system-design, estimation, capacity-planning, littles-law, interview]
---

:::summary
Ước lượng để biết hệ thống cỡ nào, sai vài chục phần trăm không sao, sai mười lần thì hỏng. Quy mọi thứ về mỗi giây với một ngày coi như 100.000 giây, nhân thêm hệ số giờ cao điểm, rồi lấy số request mỗi giây nhân thời gian xử lý để ra số connection và số máy.
:::

::::sheet
### Back-of-the-envelope dùng để làm gì
Ước lượng nhanh cho biết hệ thống lớn cỡ nào để chọn cache, số server và sharding. Kết quả chỉ cần đúng **bậc độ lớn**.

- Hệ thống cần chịu bao nhiêu QPS
- Một database có chịu nổi không
- Bottleneck là đọc, ghi, băng thông hay dung lượng
- Có cần partition, sharding không

### Các con số cần thuộc khi ước lượng
Một ngày có 86.400 giây, làm tròn thành 10⁵ cho dễ nhẩm. 1 triệu request mỗi ngày là khoảng 12 mỗi giây. Một triệu bản ghi 1 KB chiếm 1 GB.

| Availability | Thời gian ngừng mỗi năm |
| --- | --- |
| 99,9% | ~8,8 giờ |
| 99,99% | ~52 phút |
| 99,999% | ~5,3 phút |

### Các bước ước lượng QPS và dung lượng
Quy mọi thứ về mỗi giây, rồi nhân **hệ số đỉnh**. Giờ cao điểm thường gấp 2–3 lần, flash sale gấp 10–100 lần. Luôn viết đơn vị cạnh con số.

```mermaid
flowchart TD
  A["Giả định và nói ra"] --> B["Quy về mỗi giây"]
  B --> C["Nhân hệ số đỉnh"]
  C --> D["Dung lượng, RAM, băng thông"]
  C --> E["Little's Law: thread, connection"]
  D --> F["Quyết định: cache, server, sharding"]
  E --> F
```

### Tính số connection bằng Little's Law
**Little's Law** (L = λ × W) nói rằng số request đang xử lý bằng số request đến mỗi giây nhân thời gian xử lý.

```text
2.000 query/s × 5 ms  = 10 connection bận
2.000 query/s × 50 ms = 100 connection
→ DB chậm 10 lần làm cạn pool
30K QPS × 20 ms = 600 request cùng lúc
```

### Ví dụ ước lượng cho URL shortener
Đề cho 10 triệu link mới mỗi ngày, tỉ lệ đọc:ghi 100:1, giữ 4 năm. Mỗi bản ghi khoảng 1,1 KB.

| Đại lượng | Kết quả |
| --- | --- |
| Ghi / đọc | 100 TPS / 10K QPS, đỉnh ×3 |
| Lưu 4 năm | ~16 TB, ×3 bản sao ≈ 48 TB |
| Cache 20% link tạo trong một ngày | ~2,2 GB, một node Redis |
| Độ dài mã | 7 ký tự base62 |

### Ghi nhớ
- Một database chịu được 300 TPS ghi, chưa cần sharding.
- Dung lượng gần 50 TB mới là lý do chia dữ liệu.
- Theo quy tắc 72, tăng 25% mỗi năm thì 2,9 năm gấp đôi.
- Chữ Việt có dấu trong UTF-8 thường chiếm 2–3 byte.
### Điểm phỏng vấn
- 1 triệu request mỗi ngày là bao nhiêu mỗi giây? → Khoảng 12, giờ cao điểm 30–40.
- 99,99% cho phép ngừng bao lâu? → Khoảng 52 phút mỗi năm, cần failover tự động.
- Nên ước dư hay ước sát? → Dư cho thứ khó đổi, sát cho thứ dễ thêm.
### Lỗi thường gặp
- Tính theo trung bình mà quên giờ cao điểm, thường gấp 2–3 lần.
- Nhầm KB với MB vì không viết đơn vị cạnh con số.
- Chỉ tính cache cho link mới, quên link cũ vẫn được đọc nhiều.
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

Một team làm dịch vụ rút gọn link tính ra 10.000 lượt đọc mỗi giây, chọn 2 instance và một database. Đêm chiến dịch đầu tiên, tải lên 30.000. Pool connection cạn, p99 lên 8 giây.

Phép nhân của họ không sai chỗ nào. Họ chỉ dừng ở con số trung bình, trong khi hệ thống quá tải vào giờ cao điểm. Mình làm lại từ đầu, với đề bài họ có: 10 triệu link mới mỗi ngày, mỗi link được đọc khoảng 100 lần, giữ 4 năm.

## Tính QPS và dung lượng từ số lượt mỗi ngày

Một ngày có 86.400 giây. Làm tròn thành 100.000 thì nhẩm được trong đầu: 10 triệu link mỗi ngày là 100 lượt ghi mỗi giây, nhân 100 thành 10.000 lượt đọc. Sai số chừng 15%, không đổi được quyết định nào.

Bước kế tiếp là bước team kia bỏ sót: nhân hệ số đỉnh. Giờ cao điểm thường gấp 2 tới 3 lần trung bình, flash sale có thể gấp 10 tới 100. Lấy 3 thì thành 30.000 lượt đọc và 300 lượt ghi mỗi giây.

Dung lượng thì gom hàng nghìn cho nhanh: một triệu bản ghi 1 KB là 1 GB. Mỗi link khoảng 1,1 KB, vậy một ngày 11 GB, bốn năm 16 TB, giữ ba bản sao thành 48 TB. Đề không cho kích thước bản ghi thì cứ đoán và nói ra là mình đang đoán.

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

Lỗi hay gặp ở đoạn này là nhầm KB với MB, lệch một nghìn lần mà nhìn con số không thấy gì lạ. Viết đơn vị cạnh mọi con số, trong code thì cho đơn vị vào tên biến như trên.

## Tính số instance và connection bằng Little's Law

Biết 30.000 request mỗi giây rồi, vẫn chưa biết cần mấy máy. Còn phải xem mỗi request được xử lý trong bao lâu. Nếu mỗi cái mất 20 ms thì tại một thời điểm bất kỳ có 30.000 × 0,02 = 600 request đang được xử lý. Phép nhân này tên là Little's Law, viết gọn là `L = λ × W`.

Một instance giữ được khoảng 100 request cùng lúc thì cần 6 máy, thêm một máy dự phòng là 7. Team kia có 2.

Cũng công thức đó cho thấy pool cạn thế nào. 2.000 query mỗi giây, mỗi query 5 ms, thì chỉ 10 connection là bận. Database chậm lại còn 50 ms, số request vẫn y nguyên, nhưng giờ cần tới 100 connection. Người đến sau phải xếp hàng, thời gian chờ cộng thêm vào thời gian xử lý, và mọi thứ chậm dần đều. Vì vậy khi thấy pool cạn, hãy xem query có đang chậm bất thường không trước khi tăng pool.

## Dùng kết quả ước lượng để chọn cache, replica và sharding

Chỉ nên tính những con số ảnh hưởng tới thiết kế. Với bài này, 30.000 lượt đọc là lý do đặt Redis phía trước: trúng cache 90% thì database còn 3.000 lượt mỗi giây, một primary với một hai replica lo được. 300 lượt ghi thì một database dư sức, đừng chia shard vì nó. Dung lượng mới là thứ sẽ ép bạn chia dữ liệu, nhưng năm đầu mỗi bản sao mới có 4 TB, nên còn thời gian để chuẩn bị.

Thứ khó đổi về sau, như độ dài mã link hay khoá chia dữ liệu, thì nên ước dư. Instance hay node cache thêm lúc nào cũng được nên chỉ cần ước sát.

Khi so các phương án, bạn sẽ cần thêm vài con số về tốc độ. Nhớ bậc độ lớn là đủ:

| Thao tác | Mất khoảng |
| --- | --- |
| Đọc RAM | 100 ns |
| Đọc 4 KB ngẫu nhiên từ SSD NVMe | 10–100 µs |
| Một vòng đi về trong cùng datacenter | 0,5 ms |
| Query đơn giản có index trên PostgreSQL | 1 ms |
| Một vòng đi về Hà Nội – Singapore | 30–50 ms |

Dòng cuối hay bị quên khi thiết kế: gọi database ở Singapore 5 lần nối nhau là mất ít nhất 150 ms trước khi làm được việc gì.

## Bài tập

### Bài 1: Ước lượng hệ thống nhận vị trí tài xế

Giờ cao điểm có 500.000 tài xế online, mỗi người gửi vị trí 4 giây một lần (lat, lng, thời điểm, id). Tính số lần ghi mỗi giây, băng thông vào và dung lượng lịch sử 30 ngày. AI đề xuất ghi thẳng vào PostgreSQL. Bạn nghĩ sao?

::::deep[Lời giải Bài 1]
Số lần ghi lúc đỉnh là 500.000 ÷ 4 = 125.000 mỗi giây. Dữ liệu thật mỗi bản ghi chỉ 4 trường × 8 byte = 32 byte, nhưng gói tin gửi lên khoảng 200 byte, nên băng thông vào là 25 MB/s.

Lịch sử 30 ngày tính theo trung bình, chừng một phần ba đỉnh: 40.000/giây × 100.000 giây × 30 ngày × 32 byte, ra khoảng 3,5 tới 4 TB, chưa kể index và bản sao.

125.000 lần ghi mỗi giây vượt xa một PostgreSQL. Tách làm hai: vị trí hiện tại để trong Redis (GEO), cái mới đè cái cũ; lịch sử đi qua Kafka rồi ghi theo lô vào kho phân tích. Database giao dịch chỉ nhận những sự kiện như "đã lấy hàng".
::::

### Bài 2: Tính kích thước connection pool

Đỉnh 1.500 request/giây, mỗi request 2 query, p50 là 4 ms, p99 là 40 ms, có 6 instance. Mỗi instance đặt pool bao nhiêu?

::::deep[Lời giải Bài 2]
Cả cụm có 3.000 query mỗi giây. Tính theo p50 thì 3.000 × 0,004 = 12 connection bận, theo p99 thì 120. Chia cho 6 instance là từ 2 tới 20 mỗi máy.

Chọn 10 tới 15, kèm timeout lấy connection vài trăm ms để lúc nghẽn thì báo lỗi sớm. Nhìn luôn phía database: 6 × 15 = 90, đã sát `max_connections` mặc định 100 của PostgreSQL. Muốn thêm instance nữa thì phải đặt PgBouncer ở giữa.
::::

Bài [thiết kế URL shortener](https://steelreed.com/posts/thiet-ke-url-shortener/) dùng lại các con số này để chọn từng thành phần.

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
