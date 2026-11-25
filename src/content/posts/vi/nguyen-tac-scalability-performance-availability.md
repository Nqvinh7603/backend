---
title: "Nguyên tắc thiết kế: CAP, PACELC, scalability, performance và availability"
description: "Các nguyên tắc nền của system design và những trade-off hay gặp, CAP cho đúng (P không phải lựa chọn) và PACELC, bốn đòn bẩy scalability, tối ưu performance theo p99 và loại tải CPU hay I/O, availability bằng MTBF/MTTR, failover, degrade, SLO và error budget, kèm bài tập tính availability của một chuỗi service."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: system-design
tags: [system-design, cap-theorem, scalability, availability, performance, slo]
---

Scalability, performance và availability là ba mục tiêu vòng system design hay xoáy vào, và thường kéo nhau theo ba hướng. Bài này nói CAP và PACELC cho đúng, rồi với từng mục tiêu: đo bằng gì, đòn bẩy nào, trade-off ở đâu. Con số lấy từ bài [ước lượng back-of-the-envelope](/posts/uoc-luong-back-of-the-envelope).

:::summary
- CAP: khi mạng bị chia cắt (partition) phải chọn **C hoặc A**, P không bỏ được; PACELC: lúc bình thường chọn **latency hay consistency**.
- C của CAP (mọi node thấy giá trị mới nhất) khác C của ACID (không phá ràng buộc).
- Scalability: dùng tài nguyên hiệu quả, giữ **stateless**, tách theo dữ liệu, nghiệp vụ, thao tác (đọc/ghi, cache).
- Performance: mục tiêu bằng **p99** và throughput, tìm bottleneck, tối ưu theo tải CPU hay I/O.
- Availability = MTBF / (MTBF + MTTR); giảm thời gian khôi phục thường rẻ hơn làm cho ít hỏng.
- Bẫy số 1: tối ưu sớm (premature optimization) khi chưa có số đo.

**Hình dung:** quán ăn: scalability là thêm được bếp khi khách đông, performance là món ra nhanh, availability là quán vẫn mở khi một đầu bếp nghỉ ốm.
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

## 1. Nguyên tắc nền và các trade-off hay gặp

**Ý chính:** mục tiêu bằng con số trước, chấp nhận trade-off, tránh tối ưu sớm.

| Nguyên tắc | Nghĩa là |
| --- | --- |
| Định mục tiêu trước | Bằng con số ([quy trình phỏng vấn](/posts/phong-van-system-design-quy-trinh-va-yeu-cau)) |
| Biết giới hạn | Công nghệ "xịn" cũng có giới hạn |
| KISS, tránh tối ưu sớm | Không thêm Kafka khi một bảng outbox là đủ |
| 80/20 | 20% luồng gánh 80% tải: tối ưu đúng 20% đó |
| Hiểu nguyên lý | Redis đơn luồng nên `KEYS *` có thể treo node |

Cặp trade-off hay gặp: consistency–availability, consistency–performance, không gian–thời gian, performance–security, phức tạp–linh hoạt, tốc độ–chất lượng. Nhiều cặp **gỡ được** bằng cách tách coupling ([phân tích trade-off như senior](/posts/phan-tich-trade-off-nhu-senior)).

::::deep[Nguyên tắc nền và các cặp trade-off]
| Cặp trade-off | Ví dụ |
| --- | --- |
| Consistency và availability | CAP: lúc partition trả lỗi hay trả dữ liệu cũ |
| Consistency và performance | Đồng bộ hay bất đồng bộ; strong hay eventual consistency |
| Không gian và thời gian | Cache, nén, chuẩn hoá hay gộp sẵn (aggregation), batch hay stream |
| Performance và security | Mã hoá, kiểm tra quyền ở mỗi bước làm chậm request |
| Độ phức tạp và độ linh hoạt | Microservices linh hoạt nhưng khó vận hành |
| Tốc độ phát triển và chất lượng | Ra nhanh với nợ kỹ thuật, hay chậm mà chắc |

- Coupling tách được theo thời gian, không gian, hoặc giữa phần và toàn thể.
- **Trade-off:** không có phương án thắng mọi mặt. Phần lớn quyết định thiết kế là chọn một vế trong vài cặp trade-off quen thuộc ở trên.
- **KISS:** giữ đơn giản, đừng bắt người khác phải nghĩ nhiều. Đi kèm với tránh tối ưu sớm và tránh thiết kế quá tay.
- **SOLID** và **80/20** áp dụng cả ở cấp hệ thống.
- **Hiểu nguyên lý hoạt động** của giải pháp có sẵn rồi mới dùng; so giới hạn của công nghệ với nhu cầu của mình.
::::

## 2. CAP và PACELC, nói cho đúng

**Ý chính:** partition sẽ xảy ra, nên CAP hỏi: lúc đó **trả lỗi (giữ C) hay trả dữ liệu có thể cũ (giữ A)**.

| Chữ | Nghĩa |
| --- | --- |
| C (consistency) | Đọc luôn thấy lần ghi mới nhất (linearizability) |
| A (availability) | Node còn sống luôn trả lời không lỗi |
| P (partition tolerance) | Vẫn chạy khi mạng giữa node bị cắt, mất gói |

```mermaid
flowchart TD
  A[Có partition mạng?] -->|Có| B{Chọn gì}
  B -->|C| C[Từ chối hoặc chờ: trả lỗi, timeout]
  B -->|A| D[Trả lời ngay: dữ liệu có thể cũ]
  A -->|Không| E{PACELC: chọn gì}
  E -->|L| F[Trả lời nhanh, sao chép bất đồng bộ]
  E -->|C| G[Chờ các bản sao xác nhận, chậm hơn]
```

| Hệ thống | Khi partition | Lúc bình thường |
| --- | --- | --- |
| PostgreSQL + standby đồng bộ (`synchronous_commit = on`) | PC: mất standby thì ghi bị treo | EC: mỗi commit chờ standby |
| PostgreSQL/MySQL replica bất đồng bộ (mặc định) | Failover có thể mất vài giao dịch cuối | EL: đọc replica có thể cũ |
| Cassandra, DynamoDB | PA: vẫn nhận ghi, hoà giải sau | EL, chỉnh được bằng quorum |
| Redis Sentinel | Failover có thể mất ghi | EL |

:::pitfall[Không có hệ phân tán "chọn CA"]{level=mid}
Chỉ hệ **một máy** mới "CA". Từ hai node trở lên, mạng sẽ có lúc hỏng và bạn buộc chọn C hoặc A.
:::

:::til[Chữ C trong CAP khác chữ C trong ACID]{level=mid}
- **ACID:** không phá ràng buộc (khoá ngoại, `CHECK`, số dư không âm) trong **một** database.
- **CAP:** mọi bản sao trả cùng giá trị mới nhất.

Primary đúng C của ACID, replica trễ vẫn sai C của CAP.
:::

::::deep[Các mức consistency và quorum]
Như chỉ có một bản dữ liệu: đó là C (linearizability). Không có partition thì PACELC vẫn bắt chọn latency hay consistency. Nói "hệ của tôi là CA" trong phỏng vấn sẽ bị hỏi vặn ngay, vì hệ một máy không có partition giữa các node. C của CAP là chuyện của nhiều bản sao dữ liệu.

CAP hay được phát biểu là "chỉ có được tối đa hai trong ba", dễ dẫn tới hiểu sai rằng có thể "chọn CA". C của ACID nghĩa là transaction đưa database từ trạng thái hợp lệ sang trạng thái hợp lệ, phần lớn do ứng dụng định nghĩa. PostgreSQL đồng bộ: primary chờ standby đồng bộ. Redis Sentinel sao chép bất đồng bộ, nên failover có thể mất ghi.

Giữa "strong" và "eventual" có nhiều mức, từ mạnh tới yếu:

- **Linearizable:** đọc luôn thấy lần ghi mới nhất theo thời gian thực. Đắt nhất.
- **Sequential:** mọi node thấy cùng một thứ tự ghi, nhưng có thể trễ.
- **Causal:** cái gì có quan hệ nhân quả (trả lời sau bình luận) thì thấy đúng thứ tự.
- **Read-your-writes:** bạn luôn thấy cái chính mình vừa ghi. Hay làm bằng cách đọc từ primary trong vài giây sau khi ghi, hoặc gắn session vào một node.
- **Monotonic reads:** không bao giờ thấy dữ liệu "lùi về quá khứ" giữa hai lần đọc.
- **Eventual:** ngừng ghi thì cuối cùng các bản sao giống nhau.

**Quorum** trong hệ kiểu Dynamo: N bản sao, ghi chờ W bản xác nhận, đọc hỏi R bản. Nếu **R + W > N** thì tập đọc và tập ghi luôn giao nhau, nên đọc thấy bản mới nhất (trong điều kiện không có lỗi đồng hồ hay ghi chen). Ví dụ N = 3, W = 2, R = 2. Giảm W hoặc R thì nhanh hơn, sẵn sàng hơn, đổi lại có thể đọc dữ liệu cũ.
::::

## 3. Scalability: bốn đòn bẩy

**Ý chính:** thêm tài nguyên thì sức chịu tải tăng gần tương ứng.

| Đòn bẩy | Làm gì |
| --- | --- |
| Dùng tài nguyên hiệu quả | Ít context switch, đúng cấu trúc dữ liệu, nén, ghi tuần tự |
| Stateless | Không giữ session trong RAM: chỉ cần thêm instance |
| Tách lưu trữ | Mỗi service một database; sharding |
| Tách nghiệp vụ | Theo domain, mức quan trọng, nguồn request |
| Tách thao tác | Ghi primary, đọc replica, cache |
| Hạ tầng dùng chung | Database, LB, băng thông, bên thứ ba đều có thể thành nút thắt |

:::tradeoff[Scale up hay scale out]{level=mid}
- **Scale up:** máy to hơn, không đổi code; nhưng có giới hạn, giá tăng nhanh hơn tuyến tính, vẫn là điểm chết.
- **Scale out:** thêm máy, chịu lỗi tốt; cần stateless, và với dữ liệu là sharding, giao dịch phân tán.

Thứ tự: scale out tầng ứng dụng stateless → scale up database → replica và cache → sharding.
:::

::::deep[Tách nghiệp vụ và thứ tự scale]
- Tách tầng nghiệp vụ theo domain (microservices, DDD); theo mức quan trọng (lõi được ưu tiên scale, phần phụ thì giảm cấp); theo nguồn request (ngoài/trong, web/mobile).
- Tách lưu trữ theo chiều dọc (mỗi service một database) và chiều ngang (partition, sharding). Tài nguyên: CPU hạn chế context switch, RAM chọn cấu trúc dữ liệu hợp lý, đĩa nén và ưu tiên ghi tuần tự. Stateless thì thêm instance sau load balancer là xong; cache cũng là hạ tầng dùng chung, và giúp giảm tải database.
- Scale up (dọc) không có bài toán phân tán; scale out (ngang) gần như không giới hạn và cần load balancing.
- Scale out tầng ứng dụng trước vì rẻ; scale up database tới mức hợp lý; sharding để cuối cùng.
::::

## 4. Performance: đo, tìm bottleneck, rồi mới tối ưu

**Ý chính:** mục tiêu bằng số (ví dụ ≥ 10K QPS, p99 < 250 ms), tìm bottleneck, sửa đúng chỗ, đo lại.

Throughput đo bằng RPS, QPS, TPS, Mbps; latency dùng **p99** (99% request nhanh hơn mức này), vì trung bình che mất nhóm request chậm.

| | Tải nặng CPU | Tải nặng I/O |
| --- | --- | --- |
| Dấu hiệu | CPU gần 100% | CPU thấp, thread chờ đĩa, mạng |
| Định vị | `perf`, async-profiler, eBPF | `iostat`, `vmstat`, APM, tracing |
| Tối ưu | Thuật toán, cấu trúc dữ liệu | Batch, tránh N+1, index, non-blocking |
| Thread pool | ≈ số core (+1) | ≈ số core × (1 + thời gian chờ ÷ thời gian chạy) |

:::pitfall[Câu "tuần tự luôn nhanh hơn đồng thời" chỉ đúng với việc thuần CPU]{level=mid}
A chờ database 45 ms trong mỗi 50 ms thì chạy tuần tự để CPU rảnh 90%; xen kẽ thì B dùng CPU lúc A chờ. Việc nặng CPU: **số thread không vượt số core**; việc nặng I/O cần đồng thời.
:::

::::deep[Bottleneck, tầng giao tiếp và tail latency]
- Lập luận gốc: trên một core, chạy A rồi B luôn nhanh hơn xen kẽ vì xen kẽ tốn context switch; chỉ đúng khi A và B chỉ dùng CPU. Tải CPU: CPU gần 100%, ít chờ; định vị bằng profiler; I/O non-blocking cho tải I/O.
- Kiểm mục tiêu p99 bằng load test tự fail khi trượt SLO, và tránh để công cụ đo sai p99 (coordinated omission): xem [Performance test](/posts/performance-test-load-stress-soak). Max chỉ để tham khảo vì một request xui có thể làm méo.
- APM hay dùng: New Relic, Datadog. Bớt việc trên đường đi chính nghĩa là đẩy sang xử lý bất đồng bộ; tối ưu là vòng lặp, không phải một bước; tối ưu I/O gồm cả tối ưu phía được gọi (index).
- Tầng giao tiếp: non-blocking, batching, nén, định dạng serialization gọn, mô hình network I/O phù hợp (bài [giao tiếp đồng bộ](/posts/giao-tiep-dong-bo-rest-grpc-http2)).
- Bốn nhóm bottleneck: **CPU** (context switch, I/O wait), **RAM** (kích thước, swap), **đĩa** (IOPS theo phần cứng, ghi tuần tự nhanh hơn ngẫu nhiên rất nhiều, phân mảnh), **mạng** (băng thông, mô hình I/O). Cách đo từng nhóm: bài [I/O model](/posts/io-model-epoll-va-file-descriptor).

**Vì sao p99, và tail latency nhân lên khi fan-out.** Một request của người dùng thường gọi nhiều service hoặc nhiều shard song song, và phải chờ cái chậm nhất. Nếu mỗi lần gọi có 1% xác suất chậm (vượt p99), một request gọi 100 lần sẽ bị chậm với xác suất 1 − 0,99¹⁰⁰ ≈ **63%**. Tail latency của từng thành phần trở thành chuyện thường ngày của cả hệ thống.

Cách giảm tail latency:

- **Hedged request:** gửi lại sang bản sao khác nếu chưa có trả lời sau mức p95, lấy câu trả lời nào về trước.
- **Timeout theo ngân sách:** tổng thời gian cho cả request được chia cho từng bước, bước sau biết còn bao nhiêu thời gian.
- **Giảm fan-out:** gộp dữ liệu sẵn (denormalize, precompute) để một request chạm ít node hơn.
- **Cẩn thận GC pause và noisy neighbor:** hai nguyên nhân hay gặp của tail latency cao trên JVM và trên cloud.
::::

## 5. Availability: thiết kế để chịu lỗi

**Ý chính:** mọi thứ sẽ hỏng: dự phòng, phát hiện nhanh, chuyển nhanh, hy sinh phần phụ giữ phần lõi.

MTBF: thời gian giữa hai lần hỏng; MTTR: thời gian khôi phục. Hỏng 30 ngày một lần, khôi phục 1 giờ → 720 / 721 ≈ 99,86%; failover tự động còn 5 phút → ≈ 99,99%.

| Nhóm | Cơ chế | Ví dụ |
| --- | --- | --- |
| Dự phòng | Leader election, đồng thuận | Raft (etcd, Kafka KRaft), Paxos |
| | Nâng standby | Redis Sentinel, Patroni |
| Bảo vệ | Timeout, degrade, rate limit | [timeout, retry, circuit breaker](/posts/timeout-retry-va-circuit-breaker) |
| Phát hiện | Heartbeat, health check | LB bỏ node chết |
| Vận hành | Canary, blue-green | 1–5% traffic trước |
| | Chaos engineering | Chủ động tắt node |

```mermaid
flowchart LR
  H[Heartbeat mất] --> D[Phát hiện lỗi]
  D --> E[Bầu leader mới hoặc nâng standby]
  E --> R[Định tuyến lại traffic]
  R --> M[Hệ thống chạy tiếp, sửa node hỏng sau]
```

:::tradeoff[Dư thừa tốn tiền, và "thí tốt giữ xe"]{level=senior}
Dự phòng là trả tiền cho máy ngồi chờ: multi-AZ gần gấp đôi chi phí. Quá tải thì **thí tốt giữ xe**: tắt gợi ý, đánh giá, lịch sử xem để giữ đặt hàng và thanh toán, bằng feature flag chọn sẵn.
:::

Chuỗi nối tiếp **nhân lại**: 0,9995 × 0,999 × 0,9995 ≈ 99,8%. Hai bản 99,9% song song: 1 − 0,001² = 99,9999%. Mỗi phụ thuộc đồng bộ là một khoản nợ availability.

::::deep[Chi tiết availability, SLI, SLO, SLA và error budget]
- Giảm MTTR thường rẻ hơn nhiều so với làm cho phần cứng ít hỏng hơn.
- Cơ chế đầy đủ: leader election bằng giao thức đồng thuận; chuyển sang bản dự phòng (Patroni cho PostgreSQL); load balancer bỏ node không trả lời; canary đưa bản mới cho 1–5% traffic trước. Paxos cũ và khó hơn Raft. Chaos engineering là chủ động tắt node để kiểm chứng failover.
- Hai vùng (multi-AZ); gợi ý sản phẩm là một tính năng "tốt"; feature flag là công tắc để tắt nó. Nhiều vùng địa lý còn kéo theo bài toán consistency. Danh sách tính năng "tốt" phải quyết định trước, không đợi lúc sự cố mới bàn; "thí tốt giữ xe" là một câu cờ tướng.
- Ví dụ chuỗi ở trên: gateway 99,95%, service 99,9%, database 99,95% nối tiếp; hai bản song song phải độc lập.

- **SLI** (service level indicator): con số đo được. Ví dụ tỉ lệ request trả về không lỗi 5xx và dưới 300 ms.
- **SLO** (objective): mục tiêu nội bộ cho SLI. Ví dụ 99,9% request trong 30 ngày đạt SLI.
- **SLA** (agreement): cam kết với khách hàng, có phạt tiền. Luôn lỏng hơn SLO (ví dụ SLA 99,5% khi SLO là 99,9%) để có vùng đệm.

**Error budget** = 100% − SLO. Với 99,9% trong 30 ngày, ngân sách là ~43 phút lỗi, hay 0,1% request. Đội được "tiêu" ngân sách này cho phát hành, thử nghiệm. Hết ngân sách thì ngừng ra tính năng mới, dồn sức vào độ ổn định. Cách này biến cuộc cãi "nhanh hay ổn định" thành một con số cả hai bên cùng theo dõi.

Cảnh báo theo **burn rate** (tốc độ tiêu ngân sách) tốt hơn theo ngưỡng tức thời: tiêu 2% ngân sách tháng trong 1 giờ là đáng gọi người dậy, còn một phút lỗi lẻ tẻ thì không.
::::

## 6. Chọn công nghệ

**Ý chính:** ưu tiên công nghệ "nhàm chán" đã kiểm chứng, đội đã quen; mỗi đội chỉ có vài "token đổi mới".

Công nghệ cũ có nhiều "biết là chưa biết" (lỗi đã ghi lại, có cách xử lý), ít "không biết là chưa biết". Kiểm độ sống: tần suất commit, release, số người đóng góp (Open Hub tổng hợp sẵn).

::::deep[Kiểm độ sống của công nghệ]
- Chọn công nghệ có cộng đồng lớn và còn được phát triển tích cực; đừng tiêu "token đổi mới" vào chỗ không tạo khác biệt.
- Công nghệ mới thì ngược lại: ít "biết là chưa biết", nhiều "không biết là chưa biết".
- Một dấu hiệu nữa: issue có được trả lời không.
::::

## Bài tập

### Bài 1: Tính availability của một chuỗi gọi

**Đề:** request đặt hàng đi qua API gateway (99,95%), order service (99,9%), gọi đồng bộ inventory service (99,9%) và payment service (99,5%), cùng dùng một PostgreSQL (99,95%). Tính availability của luồng đặt hàng, và đề xuất cách đưa nó lên trên 99,9%.

::::deep[Lời giải bài 1]
Nối tiếp nên nhân: 0,9995 × 0,999 × 0,999 × 0,995 × 0,9995 ≈ **0,9920**, tức ~99,2%, khoảng 70 giờ chết mỗi năm. Thủ phạm chính là payment 99,5%.

Cách nâng:

- **Bỏ payment khỏi đường đồng bộ:** tạo đơn ở trạng thái "chờ thanh toán", thanh toán xử lý bất đồng bộ qua queue và báo kết quả sau. Luồng đặt hàng còn ≈ 0,9995 × 0,999 × 0,999 × 0,9995 ≈ 99,7%.
- **Inventory:** giữ chỗ (reservation) bất đồng bộ, hoặc chạy 2 bản ở 2 AZ. Hai bản 99,9% song song → ~99,9999%, chuỗi còn ≈ 0,9995 × 0,999 × 0,9995 ≈ 99,8%.
- **Order service và database:** nhiều instance và failover tự động (Patroni) để giảm MTTR. Nếu đưa order lên 99,95% và database lên 99,99%, chuỗi đạt ≈ 99,9%.

Bài học: số service gọi đồng bộ trong một request là thứ đầu tiên phải cắt khi cần availability cao.
::::

### Bài 2: Chọn C hay A cho ba tính năng

**Đề:** khi partition xảy ra, mỗi tính năng sau nên ưu tiên consistency hay availability? (a) giỏ hàng, (b) số dư ví, (c) bộ đếm lượt thích.

::::deep[Lời giải bài 2]
- **(a) Giỏ hàng: A.** Cho thêm hàng vào giỏ ngay cả khi các bản sao chưa đồng bộ, hợp nhất sau (hợp hai giỏ). Mất một lượt thêm vào giỏ tệ hơn nhiều so với một món bị trùng. Đây đúng là ví dụ kinh điển của Amazon Dynamo.
- **(b) Số dư ví: C.** Từ chối giao dịch còn hơn để tiêu một số tiền hai lần. Ghi qua một primary với ràng buộc số dư không âm, đọc số dư để quyết định thì đọc từ primary.
- **(c) Lượt thích: A.** Đếm lệch vài đơn vị trong vài giây không ai để ý. Cộng dồn ở nhiều nơi rồi gộp (counter phân tán, CRDT).

Một hệ thống thường có cả ba lựa chọn cùng lúc: CAP là quyết định **theo từng loại dữ liệu**, không phải cho cả hệ thống.
::::

## Ghi nhớ

- [ ] Phát biểu CAP cho đúng (khi partition chọn C hoặc A) và giải thích vế "ELC" của PACELC.
- [ ] Phân biệt chữ C trong CAP với chữ C trong ACID.
- [ ] Kể được bốn đòn bẩy scalability và thứ tự scale từ nhỏ tới lớn.
- [ ] Giải thích vì sao dùng p99, và tối ưu tải CPU khác tải I/O ra sao.
- [ ] Tính availability từ MTBF/MTTR, cho chuỗi nối tiếp và song song.
- [ ] Biết trước tính năng phụ nào tắt được khi quá tải.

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
