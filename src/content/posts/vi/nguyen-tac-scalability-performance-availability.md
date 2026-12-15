---
title: "Nguyên tắc thiết kế: CAP, PACELC, scalability, performance và availability"
description: "Các nguyên tắc nền của system design và những trade-off hay gặp, CAP cho đúng (P không phải lựa chọn) và PACELC, bốn đòn bẩy scalability, tối ưu performance theo p99 và loại tải CPU hay I/O, availability bằng MTBF/MTTR, failover, degrade, SLO và error budget, kèm bài tập tính availability của một chuỗi service."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: system-design
tags: [system-design, cap-theorem, scalability, availability, performance, slo]
---

:::summary
```mermaid
flowchart TD
  A["Có partition mạng?"] -->|"Có"| B{"Chọn"}
  B -->|"C"| C["Trả lỗi, chờ"]
  B -->|"A"| D["Trả lời ngay, dữ liệu có thể cũ"]
  A -->|"Không (PACELC)"| E{"Chọn"}
  E -->|"L"| F["Nhanh, sao chép bất đồng bộ"]
  E -->|"C"| G["Chờ bản sao xác nhận"]
```

- CAP: khi mạng bị chia cắt (partition) phải chọn **C hoặc A**, P không bỏ được; PACELC: lúc bình thường chọn **latency hay consistency**.
- Scalability: giữ **stateless**, tách theo dữ liệu, nghiệp vụ, thao tác (đọc/ghi, cache).
- Performance: mục tiêu bằng **p99** và throughput; tìm bottleneck, tối ưu theo tải CPU hay I/O.
- Availability = MTBF / (MTBF + MTTR); giảm thời gian khôi phục thường rẻ hơn làm cho ít hỏng.
- Bẫy số 1: tối ưu sớm khi chưa có số đo.

**Đọc tiếp nếu:** bạn sắp nói "hệ của tôi chọn CA" khi phỏng vấn.
:::

::::sheet
### Nguyên tắc nền
**Định mục tiêu bằng con số** trước, biết giới hạn của mọi công nghệ, chấp nhận **trade-off**. Không có phương án thắng mọi mặt.

- Tránh tối ưu sớm khi chưa có số đo
- KISS: không thêm Kafka khi bảng outbox là đủ
- 80/20: 20% luồng gánh 80% tải
- Hiểu nguyên lý: Redis đơn luồng, `KEYS *` treo node

### CAP và PACELC
Partition mạng sẽ xảy ra, nên CAP hỏi: khi partition, **trả lỗi (C) hay trả dữ liệu có thể cũ (A)**. PACELC thêm: lúc bình thường, chọn latency hay consistency.

```mermaid
flowchart TD
  A{"Có partition?"} -->|có| B{"C hay A"}
  B -->|C| C["Trả lỗi hoặc chờ"]
  B -->|A| D["Trả ngay, có thể cũ"]
  A -->|không| E{"L hay C"}
  E -->|L| F["Sao chép bất đồng bộ"]
  E -->|C| G["Chờ bản sao xác nhận"]
```

### Scalability: bốn đòn bẩy
Thêm tài nguyên thì sức chịu tải tăng gần tương ứng. Thứ tự hợp lý: scale out tầng **stateless** trước, database sau cùng.

| Đòn bẩy | Ví dụ |
| --- | --- |
| Dùng tài nguyên hiệu quả | ghi tuần tự, nén |
| Stateless | không giữ session trong RAM |
| Tách dữ liệu, nghiệp vụ | mỗi service một DB, sharding |
| Tách đọc/ghi | primary ghi, replica đọc, cache |

### Performance: đo rồi mới tối ưu
Đặt mục tiêu bằng throughput và **p99**, tìm bottleneck bằng số đo, xác định tải **CPU hay I/O**, sửa đúng chỗ, đo lại.

| | Tải CPU | Tải I/O |
| --- | --- | --- |
| Dấu hiệu | CPU gần 100% | CPU thấp, thread chờ |
| Tối ưu | thuật toán, cấu trúc dữ liệu | batch, tránh N+1, index |
| Thread pool | ≈ số core | core × (1 + chờ ÷ chạy) |

### Availability
**Availability = MTBF / (MTBF + MTTR)**. Giảm thời gian khôi phục thường rẻ hơn làm cho ít hỏng. Chuỗi nối tiếp thì **nhân lại**.

```text
Hỏng 30 ngày/lần, khôi phục 1 giờ:
  720 / 721            ≈ 99,86%
Failover tự động, khôi phục 5 phút:
                       ≈ 99,99%
Chuỗi 99,95% × 99,9% × 99,95% ≈ 99,8%
Hai bản 99,9% song song: 99,9999%
```

### Ghi nhớ
- Không có hệ phân tán "chọn CA".
- C của CAP khác C của ACID.
- Quorum: R + W > N thì đọc thấy bản mới nhất.
- Quá tải thì "thí tốt giữ xe": tắt tính năng phụ.
### Điểm phỏng vấn
- Phát biểu CAP? → Khi partition, chọn nhất quán hoặc luôn trả lời.
- Vì sao p99, không trung bình? → Trung bình che mất các request chậm.
- Nâng 99,5% lên 99,95%? → Giảm MTTR, bỏ phụ thuộc đồng bộ, dự phòng.
### Lỗi thường gặp
- Tối ưu sớm khi chưa biết bottleneck ở đâu.
- Nói "tuần tự luôn nhanh hơn đồng thời" cho cả việc I/O.
- Gọi đồng bộ nhiều service trong một request cần availability cao.
::::

::::lab
**Nhiệm vụ:** Đo MiniWallet dưới tải (Phase 5, `wallet-service` sau nginx): tìm điểm gãy của `POST /transfers`, thêm instance thứ hai, rồi giết một instance giữa lúc tải.

**Tự viết:** `load/transfers.js`, bảng p50/p95 theo VU, upstream nginx (retry, loại node hỏng) · **Được nhờ agent:** Docker Compose, script đọc metric actuator.

1. Viết `load/transfers.js`: chuyển 1 đồng giữa hai tài khoản ngẫu nhiên trong 10.000, mỗi request một `Idempotency-Key` mới.
2. Chạy 1, 10, 20, 50, 200 VU, mỗi mức 15 giây; giữa chừng đọc `hikaricp.connections.pending`.
3. Ghi req/s, p50, p95; chỉ ra mức VU mà req/s ngừng tăng, thứ gì đầy.
4. Thêm instance thứ hai sau nginx round-robin; so req/s ở 50 VU.
5. Đặt `proxy_next_upstream error timeout non_idempotent`, `max_fails=1`; bắn 20 VU 30 giây, `kill -9` instance 2 ở giây 10.

### Kết quả phải thấy
```text
VUs  req/s  p50       p95       poolWait
  1     68  10.3ms    37.86ms      0
 10    778  9.96ms    26.95ms      0
 20    610  24.01ms   82.51ms     10
 50    726  57.48ms   139.81ms    38
200    341  557.98ms  870.38ms   190
50 VUs, 3 runs: 1 instance 765-1440 req/s, 2 instances + nginx 939-987 req/s
kill -9 instance 2 at t=10s, retry + max_fails=1: http_req_failed 0.00% (0 out of 11046)
```

### Thử phá
Bỏ retry (`proxy_next_upstream off`, `max_fails=0`), giết instance 2 như bước 5: nginx vẫn chia nửa request cho node chết, `http_req_failed 40.71% (10796 out of 26516)`.

### Agent hỏi lại bạn
- `poolWait ≈ VU − 10` nói gì? Dùng Little's Law kiểm p50 ở 200 VU.
- Thêm instance mà req/s không tăng: bottleneck thật ở đâu?
- Retry `POST` ở nginx an toàn nhờ cái gì? Khi nào vẫn chuyển tiền hai lần?
::::

## 1. Vấn đề

Luồng đặt hàng gọi đồng bộ gateway (99,95%), order (99,9%), inventory (99,9%), payment (99,5%), PostgreSQL (99,95%). Cả luồng chỉ còn ~99,2%: khoảng 70 giờ chết mỗi năm.

## 2. Ý chính

Như quán ăn: **scalability** là thêm được bếp khi khách đông, **performance** là món ra nhanh, **availability** là quán vẫn mở khi một đầu bếp nghỉ ốm. Đặt mục tiêu bằng **con số** trước.

### 2.1 CAP và PACELC nói cho đúng

Từ hai node trở lên, mạng **sẽ** có lúc bị cắt. CAP hỏi: lúc đó **trả lỗi** (giữ C: đọc luôn thấy lần ghi mới nhất) hay **trả dữ liệu có thể cũ** (giữ A)? Không có hệ phân tán "chọn CA". **PACELC** thêm: lúc bình thường, chọn latency hay consistency.

| Hệ thống | Khi partition | Lúc bình thường |
| --- | --- | --- |
| PostgreSQL + standby đồng bộ | C: mất standby thì ghi treo | C: mỗi commit chờ standby |
| PostgreSQL/MySQL replica bất đồng bộ | failover có thể mất vài giao dịch cuối | L: đọc replica có thể cũ |
| Cassandra, DynamoDB | A: vẫn nhận ghi, hoà giải sau | L, chỉnh bằng quorum |

C của CAP khác C của ACID (không phá constraint trong một database). CAP chọn **theo từng loại dữ liệu**.

### 2.2 Ba mục tiêu, đòn bẩy nào?

| Mục tiêu | Đo bằng | Đòn bẩy |
| --- | --- | --- |
| **Scalability** | tải tăng theo tài nguyên thêm vào | stateless; tách đọc/ghi, cache; tách DB theo service; sharding cuối cùng |
| **Performance** | **p99** (trung bình che nhóm chậm), RPS | tìm bottleneck trước; CPU: thuật toán; I/O: batch, index, tránh N+1 |
| **Availability** | MTBF / (MTBF + MTTR) | dự phòng, health check, failover tự động, degrade phần phụ |

| Cách scale | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Scale up (máy to hơn) | database, trước khi phải shard | đã chạm giới hạn máy, cần chịu lỗi |
| Scale out (thêm máy) | tầng ứng dụng stateless | còn giữ session trong RAM |

Hỏng 30 ngày một lần, khôi phục 1 giờ: ≈ 99,86%; failover 5 phút: ≈ 99,99%. Chuỗi nối tiếp **nhân** availability; hai bản 99,9% song song: 99,9999%.

## 3. Áp dụng

```text
Luồng đặt hàng, nối tiếp:  0,9995 × 0,999 × 0,999 × 0,995 × 0,9995 ≈ 99,2%
Bỏ payment khỏi đường đồng bộ (đơn "chờ thanh toán", xử lý qua queue):
                           0,9995 × 0,999 × 0,999 × 0,9995        ≈ 99,7%
Inventory 2 bản ở 2 AZ:    0,9995 × 0,999 × 0,999999 × 0,9995     ≈ 99,8%
Order 99,95%, DB 99,99% (failover tự động):                        ≈ 99,9%

Thread pool cho việc nặng I/O ≈ số core × (1 + thời gian chờ ÷ thời gian chạy)
8 core, chờ DB 45 ms, chạy 5 ms:  8 × (1 + 9) = 80 thread
```

Lời gọi đồng bộ là thứ đầu tiên phải cắt khi cần availability cao. Khi quá tải, **thí tốt giữ xe**: dùng feature flag tắt phần gợi ý sản phẩm và review để giữ luồng đặt hàng.

::::deep[Consistency, tail latency và error budget]
- **Các mức consistency** từ mạnh tới yếu: linearizable, sequential, causal, read-your-writes (đọc từ primary vài giây sau khi ghi), monotonic reads, eventual.
- **Quorum**: N bản sao, ghi chờ W, đọc hỏi R; **R + W > N** thì tập đọc và tập ghi giao nhau. N = 3, W = 2, R = 2 là cấu hình hay gặp.
- **Tail latency nhân lên khi fan-out**: mỗi lần gọi 1% chậm, một request gọi 100 lần song song thì ~63% request gặp ít nhất một lần chậm. Giảm bằng hedged request, timeout theo ngân sách, giảm fan-out.
- **SLI / SLO / SLA**: con số đo được / mục tiêu nội bộ / cam kết có phạt, lỏng hơn SLO. **Error budget** = 100% − SLO: 99,9% trong 30 ngày là ~43 phút. Hết ngân sách thì dừng tính năng mới. Cảnh báo theo **burn rate**: tiêu 2% ngân sách tháng trong 1 giờ là đáng gọi người dậy.
- **Chọn công nghệ "nhàm chán"** đội đã quen: ít "không biết là chưa biết".
::::

## 4. Làm việc với AI

**Giao cho AI:** tính availability chuỗi, ước lượng thread pool và dung lượng, viết load test có ngưỡng p99.

**Tự kiểm:**

- [ ] Mục tiêu có con số: p99, RPS, availability.
- [ ] Không có "hệ CA"; mỗi loại dữ liệu nói rõ chọn C hay A khi partition.
- [ ] Đã đo bottleneck trước khi thêm cache, broker hay shard.
- [ ] Đếm số lời gọi đồng bộ trên đường chính; có danh sách tính năng tắt được.

## 5. Bài tập

### Bài 1: Chọn C hay A cho ba tính năng

Khi partition, nên ưu tiên consistency hay availability cho: (a) giỏ hàng, (b) số dư ví, (c) bộ đếm lượt thích? AI đề xuất "dùng Cassandra cho tất cả vì AP chịu lỗi tốt". Bạn trả lời thế nào?

::::deep[Lời giải Bài 1]
- **(a) Giỏ hàng: A.** Cho thêm hàng ngay cả khi bản sao chưa đồng bộ, hợp nhất sau. Mất một lượt thêm vào giỏ tệ hơn một món bị trùng (ví dụ kinh điển của Amazon Dynamo).
- **(b) Số dư ví: C.** Từ chối giao dịch còn hơn tiêu tiền hai lần. Ghi qua một primary với constraint số dư không âm, đọc để quyết định thì đọc primary.
- **(c) Lượt thích: A.** Lệch vài đơn vị trong vài giây không ai để ý; counter phân tán rồi gộp.
- Một store AP cho cả ba là sai với (b).
::::

### Bài 2: Đọc sự cố "thêm thread cho nhanh"

Service tính toán ảnh (nặng CPU) chạy trên 4 core. p99 300 ms. AI tăng pool từ 4 lên 64 thread "để xử lý song song nhiều hơn"; p99 lên 900 ms, throughput không đổi. Vì sao?

::::deep[Lời giải Bài 2]
- Việc thuần CPU: chỉ có 4 core chạy thật, 60 thread còn lại xếp hàng và tranh nhau, thêm context switch và cache miss. Throughput giới hạn bởi core, latency mỗi việc tăng vì bị chia thời gian.
- Sửa: pool ≈ số core (4–5), hàng đợi có giới hạn, từ chối sớm (429) khi đầy. Muốn nhanh hơn thì tối ưu thuật toán hoặc scale out.
- Ngược lại, việc chờ I/O (gọi DB 45 ms) mới cần nhiều thread hoặc virtual thread.
::::

## Tóm tắt

- CAP: khi partition chọn C hoặc A; PACELC: lúc bình thường chọn latency hay consistency.
- C của CAP khác C của ACID; chọn theo từng loại dữ liệu.
- Scale out tầng stateless trước, shard database sau cùng.
- Đo p99, tìm bottleneck, rồi mới tối ưu.
- Availability nhân theo chuỗi; giảm MTTR và cắt lời gọi đồng bộ.

Đọc thêm: [Phân tích trade-off như senior](/posts/phan-tich-trade-off-nhu-senior).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| network partition | /ˈnet.wɝːk pɑːrˈtɪʃ.ən/ | mạng bị chia cắt | "During a network partition we have to choose consistency or availability." |
| linearizability | /ˌlɪn.i.ɚ.aɪ.zəˈbɪl.ə.t̬i/ | đọc luôn thấy lần ghi mới nhất | "Linearizability is the C in CAP." |
| eventual consistency | /ɪˈven.tʃu.əl kənˈsɪs.tən.si/ | nhất quán sau cùng | "Likes can be eventually consistent." |
| stateless | /ˈsteɪt.ləs/ | không giữ trạng thái | "Keeping the service stateless lets us scale out behind a load balancer." |
| tail latency | /teɪl ˈleɪ.tən.si/ | latency của nhóm request chậm nhất (p99, p999) | "Fan-out turns tail latency into the common case." |
| graceful degradation | /ˈɡreɪs.fəl ˌdeɡ.rəˈdeɪ.ʃən/ | giảm cấp có kiểm soát | "Under load we degrade gracefully by turning off recommendations." |
| failover | /ˈfeɪlˌoʊ.vɚ/ | chuyển sang bản dự phòng | "Automatic failover keeps our MTTR under five minutes." |
| error budget | /ˈer.ɚ ˈbʌdʒ.ɪt/ | ngân sách lỗi | "We froze releases once the error budget was spent." |
| single point of failure | /ˈsɪŋ.ɡəl pɔɪnt əv ˈfeɪl.jɚ/ | điểm chết duy nhất | "The shared database is still a single point of failure." |
| premature optimization | /ˌpriː.məˈtʃʊr ˌɑːp.tə.məˈzeɪ.ʃən/ | tối ưu quá sớm | "Without measurements, that's premature optimization." |
