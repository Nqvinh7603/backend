---
title: "Phân tích trade-off như senior: ideality, sweet spot, coupling và nguyên lý tách"
description: "Hai senior cãi nhau ba buổi họp, Redis hay read replica, rồi một index là đủ. Cách chốt điều gì quan trọng trước khi so phương án, chấm cả cái giá chứ không riêng lợi ích, và khi nào nên thiết kế lại để khỏi phải chọn."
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
Tranh luận về thiết kế thường kéo dài vì mỗi người đang ưu tiên một thứ khác nhau mà không nói ra. Chốt ba điều quan trọng nhất và thứ tự của chúng trước, rồi mới so phương án, nhớ tính cả tiền, công và tác hại. Có khi tách hai thứ đang dính vào nhau thì không còn phải đánh đổi nữa, nhưng việc tách cũng có giá của nó.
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

Trang danh sách đơn hàng chậm. Một senior muốn đặt Redis phía trước, một senior muốn thêm read replica. Ba buổi họp trôi qua, ai cũng có lý, chưa ai viết dòng code nào.

Người thứ nhất đang nghĩ tới độ trễ. Người thứ hai lo khách vừa đặt xong mà không thấy đơn của mình. Hai người chấm cùng một bài bằng hai thang điểm, nên cãi thêm ba buổi nữa cũng vậy. Cuối cùng có người mở query plan ra xem. Thiếu một index, và các trang sâu đang dùng `OFFSET`. Thêm index, đổi sang keyset pagination, xong.

## Chốt ba điều quan trọng trước

Cả nhà đi mua xe thì thống nhất cần gì nhất rồi mới đi xem mẫu. Thiết kế cũng vậy. Startup đang tìm khách thường cần nhanh và rẻ. Ngân hàng cần tin cậy và bảo mật. Hỏi người chịu trách nhiệm xem ba điều quan trọng nhất là gì, xếp theo thứ tự, viết lên bảng.

Có thứ tự rồi thì cách nói cũng khác. "Em chọn Kafka" nghe như sở thích. "Mình cần đọc lại dữ liệu cũ và chịu tải lớn hơn là cần đơn giản, nên em chọn Kafka" thì người khác biết phải cãi ở chỗ nào.

```mermaid
flowchart TD
  A["Chốt top 3 chiều với stakeholder"] --> B["Liệt kê phương án"]
  B --> C["Chấm điểm bằng Ideality"]
  C --> D{"Xử lý thế nào?"}
  D -->|"Chọn điểm"| E["Sweet spot trên đường cong"]
  D -->|"Thiết kế lại"| F["Tách coupling"]
```

## Tính cả phần phải trả

Phương pháp TRIZ có một công thức gọn, gọi là ideality: lấy tổng lợi ích chia cho tổng của tài nguyên bỏ ra và tác hại. Lợi ích thì ai cũng kể được. Công thức này bắt mình viết ra phần dưới, gồm tiền, người trực, dữ liệu có thể cũ, thêm một hệ thống để hỏng.

Thử với trang đơn hàng, chấm từ 1 tới 5. Index và keyset: lợi 4, tốn 1, hại 1, được 2. Redis: lợi 3, tốn 2, hại 3 vì dữ liệu cũ và khó xoá cache đúng lúc, được 0,6. Read replica cũng 0,6, do tốn máy và có độ trễ sao chép. Elasticsearch lợi tới 5 nhưng tốn 5, hại 4, còn chưa tới 0,6.

Đừng tin mấy con số này quá. Chúng có ích vì buộc hai người phải nói ra vì sao người này chấm tác hại của Redis là 3 còn người kia chấm 1. Phương án gần như không tốn gì hay thắng ở bước này. Công nghệ cũ và nhàm chán (boring technology) cũng vậy, vì nó hỏng kiểu gì mọi người đều biết rồi.

## Chọn một điểm, hoặc làm cho khỏi phải chọn

Giả sử vẫn cần cache. Để dữ liệu sống lâu thì nhẹ database mà dễ cũ, sống ngắn thì ngược lại. Cách nhanh nhất là chọn một điểm vừa phải (sweet spot), ví dụ 60 giây, rồi làm việc khác. Chỗ nào sai cũng dễ sửa thì mình chọn vậy.

Cách kia là thiết kế lại. Cho cache nghe thay đổi từ database qua CDC, dữ liệu đổi là xoá ngay, và cuộc cãi nhau về số giây biến mất. Bù lại phải nuôi thêm một đường ống. Nên làm khi chỗ này đau đi đau lại, và team vận hành nổi.

## Hai việc dính vào nhau

Nhiều đánh đổi tồn tại chỉ vì hai việc đáng ra độc lập đang nằm chung một chỗ, gọi là coupling. Luật giảm giá nằm lẫn trong code gọi database là một ví dụ: muốn test cho kỹ thì phải dựng database, muốn test nhanh thì bỏ bớt ca. Tách ra là có cả hai:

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

Phần tính tiền giờ test trong vài mili giây, phần còn lại mỏng nên chỉ cần vài integration test. Kiểu này gọi là functional core, imperative shell. Cùng một ý đó, CQRS tách model đọc khỏi model ghi, còn sidecar tách phần mạng khỏi app.

Mỗi lần tách lại sinh ra một cái giá mới, như thêm một chặng mạng hay dữ liệu đọc đi sau dữ liệu ghi. Chỗ dính nào chưa làm ai đau thì cứ để đó.

## Nói luôn cái giá

"Phương án này không có nhược điểm" là câu làm người nghe mất tin nhanh nhất. Một câu đủ ý nghe như thế này:

> "Em chọn cache 60 giây vì ưu tiên tốc độ và ít việc vận hành. Đổi lại, khách có thể thấy trạng thái cũ trong một phút. Nếu có phàn nàn về chuyện đó, mình chuyển sang xoá cache theo sự kiện."

Ghi đúng ba ý đó vào ADR: chọn gì vì ưu tiên nào, chấp nhận mất gì, lúc nào xem lại.

## Bài tập

### Bài 1: Phương án không có nhược điểm

Service đặt phòng cần báo cho service thông báo. AI đưa ba cách: (a) gọi HTTP ngay trong transaction, (b) gửi Kafka sau khi commit, (c) ghi vào bảng outbox rồi có tiến trình gửi đi. Nó kết luận "(b) tốt nhất vì đơn giản và không có nhược điểm". Bạn chấm lại.

::::deep[Lời giải Bài 1]
Cách (a): lợi 2, tốn 1, hại 5. Service thông báo chậm hay chết là đặt phòng hỏng theo. Gửi xong mà transaction rollback thì khách nhận tin sai.

Cách (b): lợi 4, tốn 3, hại 3. App chết đúng khoảng giữa commit và gửi là mất luôn thông báo. Đó chính là nhược điểm mà AI bảo không có.

Cách (c): lợi 5, tốn 3, hại 1. Sự kiện được ghi cùng transaction với đơn đặt phòng. Đổi lại, bên nhận phải chịu được tin trùng, và cần dọn bảng outbox.

Thông báo quan trọng, như xác nhận thanh toán, thì chọn (c). Tin kiểu gợi ý, mất một vài cái không sao, thì (b) là đủ.
::::

### Bài 2: Vừa nhanh vừa đúng

Trang sản phẩm phải chịu 20.000 lượt đọc mỗi giây, còn lúc đặt hàng thì tồn kho phải chính xác. Một bảng, một model cho cả hai thì hai yêu cầu kéo về hai phía. Bạn giải thế nào?

::::deep[Lời giải Bài 2]
Tách phần xem khỏi phần mua. Tên, ảnh và số tồn gần đúng lấy từ cache hoặc model đọc, lệch vài giây cũng được.

Lúc đặt hàng thì kiểm trên database chính, bằng một câu có điều kiện: `UPDATE stock SET qty = qty - 1 WHERE sku = ? AND qty > 0`. Không cập nhật được dòng nào nghĩa là đã hết hàng.

Cái giá là có người thấy "còn hàng" rồi đặt không được. Giảm bớt bằng cách ghi "sắp hết" khi tồn thấp, và báo rõ lý do khi đặt thất bại.
::::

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
