---
title: "Nguyên tắc thiết kế: CAP, PACELC, scalability, performance và availability"
description: "Năm service nối nhau, cái nào cũng trên 99%, mà cả luồng đặt hàng chết 70 giờ mỗi năm. Từ phép nhân đó đi tới cắt bớt lời gọi, thêm bản dự phòng, hiểu đúng CAP và đo p99 trước khi tối ưu."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: system-design
tags: [system-design, cap-theorem, scalability, availability, performance, slo]
---

:::summary
Các service gọi nối nhau thì phần trăm sống của chúng nhân lại, nên cách rẻ nhất để bớt chết là gọi nối nhau ít đi và khôi phục nhanh hơn. Đã có hai bản sao thì sẽ có lúc chúng mất liên lạc, khi đó phải chọn báo lỗi hay trả dữ liệu có thể cũ, và mỗi loại dữ liệu chọn một kiểu. Hệ thống chậm thì đo p99 và tìm chỗ nghẽn trước khi thêm máy hay thêm thread.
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

Bấm "Đặt hàng" là request đi qua gateway (sống 99,95% thời gian), order (99,9%), inventory (99,9%), payment (99,5%) rồi PostgreSQL (99,95%). Nhìn từng cái thì cái nào cũng ổn. Nhưng chúng gọi nối nhau, một cái chết là cả luồng chết, nên phải nhân lại: còn khoảng 99,2%. Một năm khách không đặt được hàng chừng 70 giờ, dù không đội nào thấy service của mình có vấn đề.

## Bớt một mắt xích trước đã

Nhìn vào phép nhân thì payment kéo xuống nhiều nhất. Mà khách đâu cần chờ trừ tiền xong mới có đơn. Tạo đơn ở trạng thái "chờ thanh toán", đưa phần trừ tiền vào hàng đợi, vậy là payment chết thì vẫn nhận đơn được.

```text
Luồng đặt hàng, nối tiếp:  0,9995 × 0,999 × 0,999 × 0,995 × 0,9995 ≈ 99,2%
Bỏ payment khỏi đường đồng bộ (đơn "chờ thanh toán", xử lý qua queue):
                           0,9995 × 0,999 × 0,999 × 0,9995        ≈ 99,7%
Inventory 2 bản ở 2 AZ:    0,9995 × 0,999 × 0,999999 × 0,9995     ≈ 99,8%
Order 99,95%, DB 99,99% (failover tự động):                        ≈ 99,9%
```

Sau bước đó mới tới thêm máy. Hai bản inventory ở hai nơi khác nhau, mỗi bản 99,9%, thì chỉ chết khi cả hai cùng chết, tính ra 99,9999%. Phép tính này đúng khi hai bản hỏng độc lập. Cùng một lỗi trong bản deploy mới thì cả hai chết một lượt.

Còn một hướng nữa hay bị quên là khôi phục nhanh hơn. Một database hỏng 30 ngày một lần và mất 1 giờ để dựng lại thì sống 99,86%. Vẫn hỏng ngần ấy lần nhưng tự chuyển sang máy dự phòng trong 5 phút thì được 99,99%. Làm cho nó bớt hỏng thường đắt hơn nhiều.

## Hai bản sao thì có lúc mất liên lạc

Có bản dự phòng nghĩa là dữ liệu nằm ở hai nơi, và sớm muộn mạng giữa hai nơi đó sẽ đứt một lúc. CAP nói về đúng khoảnh khắc này. Một máy nhận được yêu cầu đọc mà không hỏi được máy kia, nó chỉ có hai đường: báo lỗi để chắc chắn không trả dữ liệu cũ (chọn C), hoặc trả cái đang có dù có thể đã cũ (chọn A).

```mermaid
flowchart TD
  A["Có partition mạng?"] -->|"Có"| B{"Chọn"}
  B -->|"C"| C["Trả lỗi, chờ"]
  B -->|"A"| D["Trả lời ngay, dữ liệu có thể cũ"]
  A -->|"Không (PACELC)"| E{"Chọn"}
  E -->|"L"| F["Nhanh, sao chép bất đồng bộ"]
  E -->|"C"| G["Chờ bản sao xác nhận"]
```

Vì mạng đứt không phải thứ bạn được chọn, nên câu "hệ của em chọn CA" nói ra là bị hỏi vặn ngay. PACELC bổ sung nửa còn lại: lúc mạng bình thường vẫn phải chọn giữa trả lời nhanh và chờ các bản sao khớp nhau. PostgreSQL có standby đồng bộ thì chờ, standby chết là lệnh ghi treo. Dùng replica bất đồng bộ thì nhanh, bù lại đọc replica có thể thấy dữ liệu cũ. Cassandra để bạn chỉnh theo từng truy vấn.

Hãy chọn riêng cho từng loại dữ liệu. Số dư ví thà báo lỗi còn hơn sai, còn số lượt thích lệch vài đơn vị thì chẳng ai để ý. Và chữ C ở đây khác chữ C trong ACID, chữ kia nói về việc không phá các ràng buộc trong một database.

## Thêm máy ở tầng ứng dụng trước

Khách đông lên thì tầng ứng dụng là chỗ dễ thêm nhất, miễn là nó không giữ gì riêng trong RAM. Session để trong Redis thì máy nào phục vụ cũng được. Database để sau cùng: mua máy to hơn, thêm cache, thêm replica để đọc, hết cách mới [chia shard](https://steelreed.com/posts/sharding-chon-shard-key-va-resharding/).

Có những tối đông tới mức thêm máy không kịp. Chuẩn bị sẵn vài công tắc để tắt phần gợi ý sản phẩm và đánh giá, nhường sức cho luồng đặt hàng.

## Chậm thì đo đã

Trung bình 80 ms nghe rất đẹp mà vẫn có thể có một phần trăm khách chờ 3 giây. Vì vậy người ta nhìn p99, mức mà 99% request nhanh hơn nó. Một trang gọi 100 service song song, mỗi service chậm 1% số lần, thì 63% lượt mở trang sẽ dính ít nhất một lần chậm.

Tìm được chỗ chậm rồi thì xem nó đang tính hay đang chờ. CPU gần 100% là đang tính, thêm thread chỉ làm chúng tranh nhau, phải sửa thuật toán hoặc thêm core. CPU thấp mà request vẫn lâu là đang chờ database hay mạng, lúc này gộp truy vấn, thêm index, và nhiều thread hơn mới có ích. Số thread nhẩm như sau:

```text
thread ≈ số core × (1 + thời gian chờ ÷ thời gian chạy)
8 core, chờ DB 45 ms, chạy 5 ms:  8 × (1 + 9) = 80 thread
```

Nhớ xem database có chịu nổi 80 truy vấn cùng lúc không.

## Bài tập

### Bài 1: Ba tính năng lúc mạng đứt

Lúc mất liên lạc giữa các bản sao, chọn đúng hay chọn luôn trả lời cho (a) giỏ hàng, (b) số dư ví, (c) số lượt thích? AI đề xuất dùng Cassandra cho cả ba "vì chịu lỗi tốt". Bạn thấy sao?

::::deep[Lời giải Bài 1]
(a) Luôn trả lời. Cứ cho khách thêm hàng, lúc mạng nối lại thì gộp hai giỏ. Thừa một món thì khách tự xoá, còn mất món vừa thêm thì khách bực. Đây là ví dụ nổi tiếng của Amazon Dynamo.

(b) Chọn đúng. Từ chối giao dịch còn hơn để tiêu một khoản tiền hai lần. Ghi qua một primary, có ràng buộc số dư không âm, đọc để quyết định cũng ở primary.

(c) Luôn trả lời, đếm riêng rồi gộp lại sau.

Dùng một kiểu cho cả ba thì sai ở (b). Cassandra chỉnh được mức nhất quán cao hơn, nhưng với số dư thì một database có transaction đơn giản và chắc hơn.
::::

### Bài 2: Tăng thread mà chậm hơn

Service xử lý ảnh chạy trên 4 core, p99 là 300 ms. AI tăng pool từ 4 lên 64 thread "để làm song song nhiều hơn". p99 thành 900 ms, số ảnh mỗi giây không đổi. Vì sao, và sửa thế nào?

::::deep[Lời giải Bài 2]
Xử lý ảnh là việc tính toán. 4 core chỉ chạy được 4 việc một lúc, 64 thread phải chia nhau, việc nào cũng bị ngắt giữa chừng nên cái nào cũng lâu hơn. Tổng số ảnh mỗi giây vẫn do 4 core quyết định.

Đưa pool về 4 hoặc 5, hàng đợi có giới hạn, đầy thì trả 429 sớm. Muốn nhanh hơn thật thì tối ưu thuật toán hoặc thêm máy. Nhiều thread, hay virtual thread, chỉ hợp khi phần lớn thời gian là ngồi chờ.
::::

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
