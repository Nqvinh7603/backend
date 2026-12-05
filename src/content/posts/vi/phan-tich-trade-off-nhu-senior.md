---
title: "Phân tích trade-off như senior: ideality, sweet spot, coupling và nguyên lý tách"
description: "Chiều đánh giá theo bối cảnh, dimensional vs alternative trade-off, công thức ideality của TRIZ để chấm phương án, chọn sweet spot hay giải trade-off, boring technology, coupling là gốc của trade-off và các nguyên lý tách (sidecar, functional core/imperative shell, CQRS), kèm khung trả lời phỏng vấn system design."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [trade-off, triz, cqrs, sidecar-pattern, boring-technology]
---

> Cụm bài **Giải quyết vấn đề và trade-off**: [1. Giải quyết vấn đề](/posts/giai-quyet-van-de-va-trade-off) · **2. Phân tích trade-off**

:::summary
```mermaid
flowchart TD
  A["Chốt top 3 chiều với stakeholder"] --> B["Liệt kê phương án"]
  B --> C["Chấm điểm bằng Ideality"]
  C --> D{"Xử lý thế nào?"}
  D -->|"Chọn điểm"| E["Sweet spot trên đường cong"]
  D -->|"Thiết kế lại"| F["Tách coupling"]
```

- Không có phương án "tốt nhất" chung chung: chốt top 3 chiều và thứ tự **trước** khi chấm.
- Ideality = Σ lợi ích / (Σ tài nguyên + Σ tác hại); phương án gần như không tốn gì thường thắng.
- Hai lối ra: chọn sweet spot trên đường cong, hoặc thiết kế lại để đẩy cả đường cong về gốc.
- Nhiều trade-off sinh ra từ coupling; tách (sidecar, functional core, CQRS) làm nó nhỏ đi, nhưng sinh trade-off mới.
- Bẫy số 1: nói "phương án này không có nhược điểm".

**Đọc tiếp nếu:** team bạn tranh luận mãi giữa hai thiết kế.
:::

::::sheet
### Chiều đánh giá theo bối cảnh
Không có phương án "tốt nhất" chung chung. Việc đầu tiên là chốt với stakeholder **top 3 chiều** và thứ tự của chúng, **trước** khi chấm điểm.

| Bối cảnh | Chiều ưu tiên |
| --- | --- |
| Startup tìm product-market fit | Tốc độ ra tính năng, chi phí |
| Ngân hàng, doanh nghiệp lớn | Tin cậy, bảo mật, tuân thủ |
| B2C đông người dùng | Hiệu năng, độ tin cậy |

### Hai loại trade-off
**Dimensional**: giữa các thuộc tính chất lượng. **Alternative**: giữa các phương án cụ thể. Chọn công nghệ là chọn một điểm trên đường cong thuộc tính.

- Dimensional: bảo mật vs hiệu năng, consistency vs availability.
- Alternative: SQL vs NoSQL, monolith vs microservices.
- Nói "ưu tiên throughput và replay, nên chọn Kafka".
- Đừng chỉ nói "em chọn Kafka".

### Chấm điểm bằng ideality
Công thức TRIZ buộc bạn nhìn cả **mẫu số**, không chỉ lợi ích. Phương án gần như không tốn gì thường thắng.

```text
Ideality = Σ Lợi ích
         / (Σ Tài nguyên + Σ Tác hại)

Thang máy quá tải giờ cao điểm:
  Lắp thêm thang: lợi lớn, tốn nhiều
  Giãn giờ chấm công: mẫu số gần 0, thắng
```

### Sweet spot hay giải trade-off
Phương án nằm trên một đường cong: tốt X thì tệ Y. Hoặc chọn **sweet spot**, hoặc thiết kế lại để đẩy cả đường cong về gốc.

```mermaid
flowchart TD
  A{"Cache: dữ liệu mới vs tải DB"} -->|"Chọn điểm"| B["TTL 60 giây"]
  A -->|"Thiết kế lại"| C["CDC đọc binlog/WAL"]
  C --> D["Invalidate gần như ngay"]
  B --> E["Ghi ADR: lý do, điều kiện xem lại"]
  D --> E
```

### Coupling sinh trade-off
Nhiều trade-off có vì hai thứ đáng lẽ độc lập lại **gắn chặt** vào nhau. Tách chúng ra theo **nguyên lý tách** thì mỗi bên tự tối ưu.

| Tách theo | Ví dụ phần mềm |
| --- | --- |
| Thời gian | Feature flag, batch ban đêm |
| Không gian | Sidecar lo TLS, retry, metrics |
| Phần và toàn thể | Functional core, imperative shell |
| Điều kiện | CQRS: model ghi và đọc riêng |

### Ghi nhớ
- Chốt thứ tự ưu tiên trước, chấm phương án sau.
- Mặc định dùng boring technology; cái mới có tác hại chưa biết.
- Tách thành phần cũng sinh trade-off mới.
- Ghi trọng số và lý do vào ADR.
### Điểm phỏng vấn
- Hai senior bất đồng Kafka/RabbitMQ? → Chốt top 3 thuộc tính, chấm, PoC, ghi ADR.
- Ideality giúp gì? → Buộc nói ra chi phí và tác hại, nhìn mẫu số.
- Trình bày trade-off thế nào? → Kết luận, thuộc tính ưu tiên, cái giá, khi nào đổi.
### Lỗi thường gặp
- Nói "phương án này không có nhược điểm": người nghe nghĩ bạn chưa phân tích.
- Chấm bảng năm phương án khi chưa chốt chiều nào quan trọng nhất.
- Tách coupling khi nó chưa gây đau đo được.
::::

::::lab
**Nhiệm vụ:** Viết design note của MiniWallet (Phase 5): đo Spring MVC + virtual thread so với WebFlux cho endpoint chờ ngân hàng giả 200 ms, chốt bằng một ADR ngắn có số.

**Tự viết:** hai endpoint `POST /bank-topups`, bảng đo, `docs/adr/001-mvc-vs-webflux.md` · **Được nhờ agent:** module `fake-bank`, `pom.xml`, script k6.

1. Tạo `topup-mvc` (MVC, `spring.threads.virtual.enabled=true`, `RestClient`) và `topup-webflux` (`WebClient`), cùng gọi `POST /charge` của `fake-bank`.
2. Làm nóng JIT: mỗi app chạy 10 giây 50 VU.
3. Bắn k6 300 VU, 20 giây; ghi req/s, p95, `jvm.threads.live`, RSS.
4. Tắt virtual thread ở `topup-mvc` (Tomcat 200 thread), đo lại.
5. Viết ADR: bối cảnh, hai phương án, bảng số, quyết định, cái giá phải trả.

### Kết quả phải thấy
```text
mvc-virtual       req/s=1386 p95=242.31ms fail=0.00% threads=184 rss=281MB
mvc-platform-200  req/s= 940 p95=417.21ms fail=0.00% threads=368 rss=276MB
webflux           req/s=1418 p95=221.39ms fail=0.00% threads= 21 rss=168MB
```

### Thử phá
Gọi `.block()` trên `Mono` của `WebClient` trong handler WebFlux: 100% request `500`, log `block()/blockFirst()/blockLast() are blocking, which is not supported in thread reactor-http-nio-3`. Đổi sang `RestClient` chặn: Reactor không bắt được, 10 thread event loop kẹt 200 ms mỗi lần, còn `req/s=49 p95=6.15s`.

### Agent hỏi lại bạn
- Throughput tối đa là 300 VU / 0,2 s = 1.500 req/s: vì sao Tomcat 200 thread dừng ở 940?
- Số gần bằng nhau: vì sao MiniWallet vẫn chọn MVC cho service dùng JPA?
- Vì sao Reactor bắt được `block()` mà không bắt được JDBC chặn?
::::

## 1. Vấn đề

Hai senior cãi nhau ba buổi họp: Redis cache hay read replica cho trang đơn hàng chậm. Một người ngầm ưu tiên độ trễ, người kia ưu tiên độ mới của dữ liệu. Cuối cùng một index và keyset pagination là đủ.

## 2. Ý chính

Như mua xe: cả nhà chốt cần gì nhất rồi mới so mẫu xe. Việc đầu tiên là **thống nhất top 3 chiều và thứ tự**: startup thường ưu tiên tốc độ và chi phí; ngân hàng ưu tiên độ tin cậy, bảo mật.

Đừng nói "em chọn Kafka"; nói "em ưu tiên throughput và replay hơn latency thấp và sự đơn giản, nên chọn Kafka": nói lựa chọn theo thuộc tính nó ưu tiên.

### 2.1 Chấm điểm bằng ideality

**Ideality = Σ Benefits / (Σ Resources + Σ Harmful effects)** (từ TRIZ) buộc nhìn cả mẫu số: tiền, người, độ phức tạp, dữ liệu cũ, khoá vào vendor. Hai thang máy quá tải giờ cao điểm: "giãn giờ chấm công" thắng "lắp thêm thang" vì mẫu số gần bằng 0.

| Cách xử lý | Dùng khi | Không dùng khi |
| --- | --- | --- |
| **Sweet spot** (TTL cache 60 giây) | không phải lõi cạnh tranh, deadline gần, sai thì rẻ | tải sắp tăng 10 lần |
| **Giải trade-off** (CDC invalidate ngay) | nút thắt lặp lại, chiều bị hy sinh là thứ người dùng cần | team chưa vận hành nổi phần mới |

### 2.2 Coupling là gốc của nhiều trade-off

Nhiều trade-off tồn tại vì hai thứ đáng lẽ độc lập lại bị gắn chặt. Tách ra thì mỗi bên tự tối ưu:

- **Theo thời gian**: feature flag; batch ban đêm, realtime ban ngày.
- **Theo không gian**: **sidecar** lo TLS, retry, metrics; tách dữ liệu nóng và lạnh.
- **Giữa phần và toàn thể**: **functional core, imperative shell**.
- **Theo điều kiện**: **CQRS**, model ghi và model đọc riêng.

Tách cũng sinh trade-off mới: hop mạng, pipeline đồng bộ, eventual consistency. Coupling chưa gây đau thì cứ giữ. Mặc định dùng **boring technology**.

## 3. Trong Java

```java
// Functional core: thuần tuý, không I/O, không đọc giờ hệ thống: test bằng JUnit trong mili giây
record Quote(long nights, long subtotal, long discount, long total) {}
final class Pricing {
    static Quote quote(List<Long> nightlyPrices) {
        long subtotal = nightlyPrices.stream().mapToLong(Long::longValue).sum();
        long discount = nightlyPrices.size() >= 3 ? Math.round(subtotal * 0.05) : 0;
        return new Quote(nightlyPrices.size(), subtotal, discount, subtotal - discount);
    }
}

// Imperative shell: mỏng, lo DB, transaction, giờ hệ thống; chỉ cần vài integration test
@Transactional
public Booking book(BookingRequest req) {
    List<Long> prices = availability.lockNightlyPrices(req.homestayId(), req.checkin(), req.checkout());
    Quote quote = Pricing.quote(prices);
    return bookings.save(Booking.from(req, quote, clock.instant()));
}
```

Logic giảm giá không cần dựng DB để test.

::::deep[Ví dụ chấm điểm và cách nói ra nhược điểm]
Trang danh sách đơn hàng chậm, điểm 1–5:

| Phương án | Benefit | Resource | Harm | Nhận xét |
| --- | --- | --- | --- | --- |
| Index phù hợp + keyset pagination | 4 | 1 | 1 | ideality cao nhất nếu query plan xác nhận |
| Cache Redis trang đầu | 3 | 2 | 3 | dữ liệu cũ, thêm hệ thống, invalidate khó |
| Read replica | 3 | 3 | 2 | replication lag, chi phí máy |
| Chuyển sang Elasticsearch | 5 | 5 | 4 | đồng bộ dữ liệu, thêm cả một stack |

- Con số chỉ buộc mọi người nói ra giả định; giá trị thật là cuộc thảo luận vì sao harm của Redis là 3 chứ không phải 1. Liệt kê harm bằng cách hỏi "làm vậy thì sao?" vài lần cho mỗi phương án.
- Mẫu câu: "Em chọn X vì ưu tiên A và B; đổi lại mình chấp nhận C; nếu tải vượt N thì chuyển sang Y." Ghi thứ tự ưu tiên, điểm đã chọn và điều kiện xem lại vào ADR.
- Rich Hickey: lập trình viên biết lợi ích của mọi thứ và trade-off của chẳng thứ gì.
::::

## 4. Làm việc với AI

**Giao cho AI:** liệt kê phương án, sinh bảng chấm điểm nháp, hỏi "làm vậy thì sao?" cho từng phương án.

**Tự kiểm bảng AI đưa:**

- [ ] Thứ tự ưu tiên đã chốt với stakeholder trước khi chấm.
- [ ] Mỗi phương án có cột tài nguyên và tác hại, không chỉ lợi ích.
- [ ] Phương án được chọn có nhược điểm ghi rõ và điều kiện xem lại.

## 5. Bài tập

### Bài 1: Chấm điểm ideality

Service đặt phòng cần gửi event sang service thông báo. AI đưa ba phương án: (a) gọi HTTP đồng bộ trong transaction, (b) publish Kafka sau commit, (c) outbox table + relay, và kết luận "(b) tốt nhất vì đơn giản và không có nhược điểm". Chấm và chọn.

::::deep[Lời giải Bài 1]
| Phương án | Benefit | Resource | Harm | Lý do |
| --- | --- | --- | --- | --- |
| (a) HTTP đồng bộ | 2 | 1 | 5 | thông báo chậm hoặc chết làm hỏng đặt phòng; gửi rồi mà rollback là thông báo sai |
| (b) Kafka sau commit | 4 | 3 | 3 | crash giữa commit và publish là mất event |
| (c) Outbox + relay | 5 | 3 | 1 | event ghi cùng transaction; cần consumer idempotent và dọn bảng outbox |

Chọn (c) nếu thông báo quan trọng (xác nhận thanh toán); (b) chấp nhận được cho thông báo "nice to have". "Không có nhược điểm" là dấu hiệu chưa phân tích.
::::

### Bài 2: Áp dụng nguyên lý tách

Trang chi tiết sản phẩm cần (1) đọc cực nhanh, 20.000 QPS, và (2) tồn kho chính xác khi đặt hàng. Một model, một bảng thì hai yêu cầu kéo về hai phía. Giải thế nào?

::::deep[Lời giải Bài 2]
- Tách theo điều kiện: phần **hiển thị** (tên, ảnh, tồn kho gần đúng) phục vụ từ cache hoặc model đọc, cho phép lệch vài giây.
- Phần **đặt hàng** kiểm tồn kho trên DB chính bằng conditional update: `UPDATE stock SET qty = qty - 1 WHERE sku = ? AND qty > 0`.
- Đổi cả cách hiển thị: "sắp hết" khi tồn kho thấp, thông báo rõ khi đặt thất bại. Đọc nhanh và chính xác được giải bằng cách không bắt một chỗ làm cả hai.
::::

## Tóm tắt

- Chốt top 3 chiều và thứ tự trước khi chấm.
- Ideality nhìn cả tài nguyên và tác hại; phương án gần như không tốn gì thường thắng.
- Sweet spot nhanh và rẻ; giải trade-off tốt hơn nhưng thêm thành phần.
- Tách coupling (thời gian, không gian, phần–toàn thể, CQRS) sinh trade-off mới.
- Mặc định boring technology; luôn nói ra nhược điểm.

Đọc lại: [Phần 1: Giải quyết vấn đề](/posts/giai-quyet-van-de-va-trade-off).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| trade-off | /ˈtreɪd.ɔːf/ | sự đánh đổi | "The trade-off is lower latency in exchange for stale reads." |
| sweet spot | /swiːt spɑːt/ | điểm cân bằng tốt nhất | "A sixty-second TTL is the sweet spot for this page." |
| coupling | /ˈkʌp.lɪŋ/ | sự phụ thuộc chặt | "The real issue is coupling between the read and write models." |
| harmful effect | /ˈhɑːrm.fəl ɪˈfekt/ | tác hại | "The main harmful effect is one more system to operate." |
| boring technology | /ˈbɔːr.ɪŋ tekˈnɑː.lə.dʒi/ | công nghệ nhàm chán, đã chín | "I'd default to boring technology unless this is our differentiator." |
| disagree and commit | /ˌdɪs.əˈɡriː ənd kəˈmɪt/ | không đồng ý nhưng vẫn cam kết làm | "Once the decision is recorded, we disagree and commit." |
| ideality | /ˌaɪ.diˈæl.ə.t̬i/ | mức lý tưởng (TRIZ) | "Adding an index has higher ideality than a new cluster." |
| Pareto front | /pəˈreɪ.toʊ frʌnt/ | đường cong các phương án tối ưu Pareto | "Every option on the Pareto front is better in one dimension and worse in another." |
| eventual consistency | /ɪˈven.tʃu.əl kənˈsɪs.tən.si/ | nhất quán sau một khoảng thời gian | "With CQRS, the read model has eventual consistency." |
