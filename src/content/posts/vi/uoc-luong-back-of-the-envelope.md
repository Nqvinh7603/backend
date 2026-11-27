---
title: "Ước lượng back-of-the-envelope: con số phải thuộc và cách tính nhanh"
description: "Ước lượng trong system design để làm gì, các con số cần thuộc (giây trong ngày, kích thước kiểu dữ liệu, bảng số 9 của availability, latency), mẹo gom luỹ thừa 10, Little's Law, quy tắc 72, và bài URL shortener tính lại từng bước kèm chỗ hay bị tính thừa, rồi dùng con số để ra quyết định số server, cache, sharding."
date: 2026-11-18
area: system-design
level: mid
kind: practice
series: system-design
tags: [system-design, estimation, capacity-planning, littles-law, interview]
---

Ước lượng biến "hệ thống lớn" thành "100 lần ghi và 10K lần đọc mỗi giây, 50 TB trong 4 năm". Bài này gom các con số cần thuộc, mẹo tính nhẩm, và làm lại bài URL shortener để thấy mỗi con số dẫn tới quyết định nào. Nên đọc trước [quy trình phỏng vấn system design](/posts/phong-van-system-design-quy-trinh-va-yeu-cau).

:::summary
- Mục đích: biết hệ thống **cỡ nào** để quyết định sharding, cache, số server; cần đúng bậc độ lớn.
- 1 ngày ≈ 10⁵ giây, nên **1 triệu/ngày ≈ 12/giây**; luôn quy về "mỗi giây" trước.
- Gom luỹ thừa 10: M × K = G, 10⁷ × 10³ = 10¹⁰; viết đơn vị cạnh mọi con số.
- **Little's Law:** request đang xử lý = throughput × thời gian xử lý; ra số thread, connection, server.
- Bảng số 9: 99,9% ≈ 8,8 giờ chết/năm, 99,99% ≈ 52 phút, 99,999% ≈ 5 phút.
- Bẫy số 1: tính theo **trung bình** mà quên **đỉnh** (thường gấp 2–10 lần).

**Hình dung:** đi chợ cho đám cưới không đếm từng hạt gạo, nhưng phải biết 300 hay 3.000 khách: thuê nhà hàng hay dựng rạp.
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart LR
  A["Giả định và nói ra"] --> B["Quy về mỗi giây"]
  B --> C["Nhân hệ số đỉnh"]
  C --> D["Little's Law: thread, connection"]
  C --> E["Dung lượng, RAM, băng thông"]
  D --> F["Quyết định: server, cache, sharding"]
  E --> F
```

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
Xoá index `ledger_entry (account_id, id)` cho gần 40 byte: vẫn 90 byte/dòng (header tuple, line pointer, `numeric`, khoá chính), còn lịch sử một tài khoản từ Bitmap Index Scan 0,35 ms thành Parallel Seq Scan 15,8 ms ở 1 triệu dòng.

### Agent hỏi lại bạn
- 40 byte ước lượng thành 131 byte đo: phần nào nằm ở index?
- 800 TPS đo trên laptop đủ để nói "chưa cần shard"?
- Peak ×10 lấy từ đâu? Ngày lương về thì sao?
::::

## 1. Ước lượng để làm gì

**Ý chính:** ước lượng không cho con số đúng, nó cho **bậc độ lớn** đúng để quyết định những thứ đắt như sharding.

| Mục tiêu | Câu hỏi |
| --- | --- |
| Định mục tiêu thiết kế | Cần chịu bao nhiêu QPS? |
| Đánh giá thiết kế | Một database có chịu nổi không? |
| Tìm bottleneck | Đọc, ghi, băng thông hay dung lượng? |
| Chia dữ liệu | Có cần partition hoặc sharding không? |

Chia nhỏ theo loại thao tác, loại dữ liệu rồi cộng lại; dựa vào hệ thống tham chiếu (một PostgreSQL thường chịu bao nhiêu).

::::deep[Nguyên tắc khi ước lượng]
- **Thực tế không ước lượng chính xác được.** Mục tiêu là biết kích cỡ, không phải con số tới hàng đơn vị.
- **Nguyên tắc 80/20:** 20% dữ liệu nhận 80% lượt đọc, nên cache 20% là đủ đỡ phần lớn tải.
- **Theo tài nguyên đang có:** tài nguyên dư thì ước thừa khoảng 20%; tài nguyên eo hẹp thì chuẩn bị đường lui (fail-safe, phương án B).
- Bài này ước lượng kích cỡ hệ thống; ước lượng thời gian làm một tính năng (báo khoảng kèm độ tin cậy, PERT, spike, thương lượng phạm vi) nằm ở [bài ước lượng và chia việc](/posts/uoc-luong-va-chia-viec).
::::

## 2. Những con số phải thuộc

**Ý chính:** thuộc vài nhóm con số (thời gian, kích thước, availability, latency); phần còn lại là nhân luỹ thừa 10.

| Đại lượng | Giá trị thật | Dùng để tính nhẩm |
| --- | --- | --- |
| Giây trong 1 ngày | 86.400 | 10⁵ |
| Giây trong 1 tháng | ~2,6 triệu | 2,5 × 10⁶ |
| Giây trong 1 năm | ~31,5 triệu | 3 × 10⁷ |
| 1 triệu sự kiện/ngày | 11,6/giây | ~12/giây |
| 1 tỉ sự kiện/ngày | 11.600/giây | ~12K/giây |

| Kiểu dữ liệu | Kích thước |
| --- | --- |
| `int` | 4 B |
| `bigint`/`long`, `double` | 8 B |
| `boolean` | 1 B |
| `timestamp` (PostgreSQL) | 8 B |
| UUID | 16 B |
| Ký tự UTF-8 | 1 B (ASCII) tới 4 B; chữ Việt có dấu thường 2–3 B |

| Availability | Thời gian chết mỗi năm | Mỗi tháng |
| --- | --- | --- |
| 99% | ~3,65 ngày | ~7,2 giờ |
| 99,9% | ~8,8 giờ | ~43 phút |
| 99,95% | ~4,4 giờ | ~22 phút |
| 99,99% | ~52 phút | ~4,3 phút |
| 99,999% | ~5,3 phút | ~26 giây |
| 99,9999% | ~31 giây | ~2,6 giây |

K = 10³, M = 10⁶, G = 10⁹, T = 10¹², P = 10¹⁵. Mẹo: **M × K = G** (một triệu bản ghi × 1 KB = 1 GB).

:::pitfall[Ký tự UTF-8 không phải lúc nào cũng 1 byte]{level=junior}
"á" là 2 byte, "ệ" 3 byte, emoji 4 byte: bài tiếng Việt 1.000 ký tự có thể chiếm 1,3–1,5 KB.
:::

::::deep[Latency, sức chịu tải và UTF-8 trong MySQL]
Câu hay gặp "UTF-8 character: 1B" chỉ đúng với chữ cái tiếng Anh và chữ số. Ở MySQL, `VARCHAR(255)` với `utf8mb4` có thể chiếm tới 1.020 byte, ảnh hưởng giới hạn độ dài index.

Con số latency nên thuộc (bậc độ lớn, phần cứng hiện đại):

| Thao tác | Thời gian |
| --- | --- |
| Đọc L1 cache | ~1 ns |
| Đọc RAM | ~100 ns |
| Đọc ngẫu nhiên 4 KB từ SSD NVMe | ~20–100 µs |
| Đọc tuần tự 1 MB từ SSD | ~0,1–0,3 ms |
| Round trip trong cùng datacenter | ~0,5 ms |
| Một lệnh `GET` Redis qua mạng nội bộ | ~0,2–0,5 ms |
| Tra cứu theo primary key trên PostgreSQL (dữ liệu trong RAM) | ~0,5–1 ms |
| Seek trên HDD | ~5–10 ms |
| Round trip Việt Nam – Mỹ | ~150–250 ms |

Sức chịu tải của một node (thô, phải benchmark cho tải thật):

- Một instance Spring Boot làm CRUD đơn giản: khoảng 1K–5K RPS, tuỳ CPU và độ nặng của logic.
- PostgreSQL hoặc MySQL một node: đọc đơn giản theo index chục nghìn QPS; ghi có fsync mỗi commit vài nghìn TPS (group commit giúp nhiều).
- Redis một node: khoảng 100K lệnh/giây với lệnh O(1); pipeline thì cao hơn nhiều.
- Kafka một broker: hàng trăm MB/giây ghi tuần tự.

Từ đây có quy tắc nhanh: dưới vài nghìn TPS ghi thì một database chính với replica thường đủ; vượt mức đó, hoặc dữ liệu vượt vài TB, mới bàn tới sharding.
::::

## 3. Mẹo tính nhanh

**Ý chính:** làm tròn, gom mũ, quy về mỗi giây, nhân hệ số đỉnh; thiếu thông tin thì giả định và nói ra.

| Mẹo | Ví dụ |
| --- | --- |
| Viết đơn vị cạnh mọi con số | Nhầm KB với MB là lỗi phổ biến nhất |
| Làm tròn về luỹ thừa 2 hoặc 10 | 86.400 thành 10⁵ |
| Gom mũ | 10⁶ ÷ 10² × 10³ = 10^(6 − 2 + 3) = 10⁷ |
| Quy về OPS trước | Rồi mới ra dung lượng, băng thông |
| Nhân hệ số đỉnh | Giờ cao điểm 2–3 lần, flash sale 10–100 lần |
| Thiếu thì giả định | "Giả định mỗi bản ghi 1 KB" rồi đi tiếp |

:::til[Little's Law: một phép nhân ra số thread, connection, server]{level=mid}
**L = λ × W**: việc trong hệ thống = tốc độ đến × thời gian ở lại. 2.000 query/giây × 5 ms = 10 query cùng lúc; latency lên 50 ms thì cần 100 connection.
:::

**Quy tắc 72:** thời gian gấp đôi ≈ 72 ÷ (tốc độ tăng %). Dữ liệu tăng 20%/năm thì ~3,6 năm gấp đôi.

::::deep[Little's Law và quy tắc 72 chi tiết]
- Làm tròn: 1,1 KB giữ nguyên hệ số rồi gom phần mũ.
- Little's Law: L là số việc đang nằm trong hệ thống, λ là request mỗi giây, W là thời gian mỗi việc ở trong hệ thống. Ví dụ trên: 2.000 × 0,005 = 10. Pool 10 connection là sát vừa, nên một database chậm đi sẽ làm cạn pool ở phía ứng dụng. Công thức đúng cho mọi hệ thống ổn định, không phụ thuộc phân phối. Pool cạn thì HikariCP chờ và ném lỗi ra sao, và chọn kích thước pool thế nào, có ở [Connection pool và HikariCP](/posts/connection-pool-hikaricp).
- Quy tắc 72 với 20%/năm: tính chính xác là ~3,8 năm. Dùng để trả lời "dung lượng hiện tại đủ dùng bao lâu".
::::

## 4. Ví dụ mẫu: URL shortener

**Ý chính:** từ bốn giả định suy ra QPS, dung lượng, RAM cache, băng thông và độ dài mã.

Giả định của đề: **10 triệu** lần ghi/ngày, đọc:ghi **100:1**, mã ngắn **tối đa 8 ký tự**, giữ link **4 năm**.

| Bước | Phép tính | Kết quả |
| --- | --- | --- |
| Ghi | 10⁷/ngày ÷ 10⁵ giây = 10² | **100 TPS** (đỉnh ×3 ~300) |
| Đọc | 100 × 100 | **10K QPS** (đỉnh ~30K) |
| Một bản ghi | URL 1 KB + mã 10 B + `user_id` 16 B + 3 timestamp × 8 B | **~1,1 KB** |
| Lưu trữ 4 năm | 1,1 KB × 10⁷ × 400 ngày × 4 = 17,6 × 10¹² | **~17,6 TB**, ×3 bản sao ≈ **53 TB** |
| Cache | 10⁷ × 1,1 KB × 0,2 = 0,22 × 10¹⁰ | **~2,2 GB**, một node Redis |
| Băng thông vào / ra | 10K × 1 KB; 10K × (1 + 1,1) KB | **~10 MB/s / ~15–21 MB/s** |
| Độ dài mã | cần ≈ 1,5 × 10¹⁰ mã; 62⁷ ≈ 3,5 × 10¹² | **7 ký tự** base62 |

:::pitfall[Ba chỗ cần sửa trong bài ước lượng trên]{level=mid}
- **Thiếu tải đỉnh:** chọn server và cache theo 30K QPS, không phải 10K.
- **Băng thông ra hơi thừa:** redirect chỉ gửi header `Location`, ~13 MB/s.
- **Cache theo link mới, không theo link nóng:** đếm link khác nhau được đọc trong ngày rồi lấy 20%.
:::

::::deep[Chi tiết từng bước URL shortener]
- Timestamp là `created_at`, `expires_at`, `updated_at`, mỗi cái 8 B.
- Lưu trữ: (1,1 × 4 × 4) × 10^(3 + 7 + 2) = 17,6 TB. Làm tròn năm thành 400 ngày cho dễ nhân (con số thật là ~16 TB).
- Cache: áp 80/20 trên lượng link mới trong 1 ngày, TTL 1 ngày.
- Băng thông: bỏ qua chiều ghi vì chỉ bằng 1% chiều đọc. Request GET khoảng 1 KB (không tính cookie, token). Cách tính thô cho chiều ra là 21 MB/s.
- Độ dài mã: 10⁷ × 365 × 4 ≈ 1,5 × 10¹⁰. 62⁶ ≈ 5,7 × 10¹⁰ (dư ~4 lần), 62⁷ dư ~240 lần; 7 ký tự vẫn dưới giới hạn 8.
- Tải đỉnh: bài dừng ở trung bình 10K QPS; thiết kế phải chịu đỉnh, ít nhất ×2–3.
- Băng thông ra: redirect là response `301`/`302` với header `Location` chứa URL gốc, không gửi cả bản ghi 1,1 KB kèm thêm 1 KB. Khoảng 1–1,3 KB mỗi response. Thừa còn hơn thiếu, nhưng nên nói rõ mình đang ước thừa.
- Cache: thứ được đọc nhiều là link đang viral, có khi tạo từ tuần trước. Dù gấp 10 lần (22 GB), một node Redis vẫn chứa được, nên kết luận không đổi.
::::

## 5. Từ con số tới quyết định

**Ý chính:** nói luôn quyết định ngay sau mỗi phép tính: bao nhiêu server, có cache, có sharding không.

| Con số | Quyết định |
| --- | --- |
| 30K QPS đọc ở đỉnh | Redis trúng 90% còn ~3K QPS; một primary + 1–2 replica |
| 300 TPS ghi | Một database chính dư sức, **chưa cần sharding vì ghi** |
| 53 TB sau 4 năm | Lý do thật để chia dữ liệu: partition theo thời gian hoặc Cassandra, DynamoDB |
| 30K QPS × 20 ms = 600 request cùng lúc | 100 request/instance → 6, cộng dự phòng → **7–8 instance** |

:::tradeoff[Ước lượng thừa hay ước lượng thiếu]{level=senior}
Ước thừa cho thứ **khó đổi** (schema, khoá chia shard, độ dài mã); ước sát cho thứ **dễ thêm** (instance stateless, node cache). Ước thiếu rẻ lúc đầu, nhưng sự cố tới đúng lúc kinh doanh tốt nhất.
:::

::::deep[Chi tiết quyết định và kích thước thread pool]
- 30K QPS: một PostgreSQL không nên gánh trực tiếp. Một node PostgreSQL vận hành thoải mái ở vài TB; với 53 TB thì partition theo thời gian và xoá phần hết hạn, hoặc dùng kho key-value phân tán vì truy cập chỉ theo khoá.
- Số instance: mỗi instance Tomcat 200 thread, giữ dưới 50% → 100 request/instance; dự phòng một node chết. Con số này vẫn là giả thuyết, cần kiểm lại bằng capacity test như trong [Performance test](/posts/performance-test-load-stress-soak).
- Ước thừa: an toàn, có chỗ cho đỉnh và tăng trưởng; cái giá là tiền hạ tầng và độ phức tạp thừa (sharding sớm là thứ đắt nhất để gỡ ra). Tài nguyên dư thì thêm ~20%; eo hẹp thì có phương án B như giảm chức năng không cốt lõi khi quá tải.

Hai công thức hiệu năng hay gặp là hệ quả trực tiếp của Little's Law cho một CPU:

- **Việc nặng CPU:** số thread ≈ số core (+1 để bù lúc một thread bị page fault). Thêm thread chỉ tăng context switch.
- **Việc nặng I/O:** số thread ≈ số core × (1 + thời gian chờ ÷ thời gian chạy CPU).

Ví dụ: máy 8 core, mỗi request chạy CPU 5 ms và chờ database, API khác 45 ms → 8 × (1 + 45/5) = 80 thread để giữ CPU bận. Nhiều hơn thì request chỉ xếp hàng trong RAM; ít hơn thì CPU rảnh trong khi request chờ.

Với virtual thread (Java 21), giới hạn số thread gần như biến mất, nhưng giới hạn chuyển sang tài nguyên phía sau: pool connection database vẫn tính bằng Little's Law như ví dụ ở mục 3. Chi tiết ở bài [ExecutorService và virtual thread](/posts/executorservice-va-virtual-thread).
::::

## Bài tập

### Bài 1: Ước lượng luồng vị trí tài xế

**Đề:** ứng dụng giao đồ ăn có 500K tài xế online ở giờ cao điểm, mỗi tài xế gửi vị trí 4 giây một lần (vĩ độ, kinh độ, thời điểm, id tài xế). Tính QPS ghi, băng thông vào, và dung lượng nếu giữ lịch sử 30 ngày. Có nên ghi thẳng vào PostgreSQL không?

::::deep[Lời giải bài 1]
- **QPS ghi:** 5 × 10⁵ ÷ 4 = **125K lần ghi/giây** ở đỉnh.
- **Kích thước một bản ghi:** lat, lng 8 B mỗi cái, thời điểm 8 B, id 8 B → 32 B dữ liệu; gói tin thực tế với header khoảng 200 B.
- **Băng thông vào:** 125K × 200 B = 25 MB/s.
- **Lịch sử 30 ngày:** giả định tải trung bình bằng 1/3 đỉnh → ~40K/giây × 10⁵ giây × 30 ngày × 32 B ≈ 3,5–4 TB dữ liệu thô, chưa tính index và bản sao.

Quyết định: 125K lần ghi/giây vượt xa một PostgreSQL. Tách hai nhu cầu: **vị trí hiện tại** chỉ cần bản mới nhất, để trong Redis (GEO hoặc hash theo tài xế) và ghi đè; **lịch sử** đi qua Kafka rồi ghi theo lô vào kho phân tích (ClickHouse, object storage). Database giao dịch chỉ nhận sự kiện có nghĩa nghiệp vụ như "đã lấy hàng".
::::

### Bài 2: Dung lượng còn đủ bao lâu

**Đề:** database đang dùng 4 TB trên ổ 10 TB, dữ liệu tăng 25%/năm. Khi nào chạm 80% ổ?

::::deep[Lời giải bài 2]
Ngưỡng 80% là 8 TB, tức gấp đôi hiện tại. Quy tắc 72: 72 ÷ 25 ≈ **2,9 năm**. Tính chính xác: ln 2 ÷ ln 1,25 ≈ 3,1 năm. Kết luận: có khoảng hai năm rưỡi để lên kế hoạch, vì chuyển dữ liệu (partition, archive, đổi ổ) cũng mất vài tháng.
::::

### Bài 3: Kích thước pool connection

**Đề:** service nhận 1.500 request/giây ở đỉnh, mỗi request chạy 2 query, mỗi query p50 = 4 ms, p99 = 40 ms. Pool connection bao nhiêu là hợp lý cho mỗi instance nếu chạy 6 instance?

::::deep[Lời giải bài 3]
- λ = 1.500 × 2 = 3.000 query/giây toàn cụm.
- Theo p50: L = 3.000 × 0,004 = 12 connection bận cùng lúc. Theo thời điểm xấu (p99): 3.000 × 0,04 = 120.
- Chia 6 instance: 2 tới 20 connection mỗi instance. Chọn khoảng **10–15**, kèm timeout lấy connection ngắn (vài trăm ms) để lỗi nhanh khi database chậm thay vì treo hết thread.
- Kiểm tra phía database: 6 × 15 = 90 connection, dưới `max_connections` mặc định 100 của PostgreSQL nhưng sát; thêm instance thì cần PgBouncer.
::::

## Ghi nhớ

- [ ] 10 triệu/ngày ra bao nhiêu mỗi giây, rồi nhân hệ số đỉnh.
- [ ] 99,9% và 99,99% tương ứng bao nhiêu thời gian chết mỗi năm.
- [ ] Little's Law ra số connection, thread, server từ QPS và latency.
- [ ] Làm lại URL shortener: QPS, dung lượng, cache, băng thông, độ dài mã.
- [ ] Mỗi con số dẫn tới quyết định gì (cache, replica, sharding, số instance).
- [ ] Ước thừa cho thứ khó đổi, ước sát cho thứ dễ thêm.

Đọc thêm cho thời AI: [Chi phí và độ trễ của LLM API](/posts/chi-phi-va-do-tre-llm-api), ngân sách token, cache prompt và batch.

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
