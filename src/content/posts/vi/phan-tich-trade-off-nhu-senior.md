---
title: "Phân tích trade-off như senior: ideality, sweet spot, coupling và nguyên lý tách"
description: "Chiều đánh giá theo bối cảnh, dimensional vs alternative trade-off, công thức ideality của TRIZ để chấm phương án, chọn sweet spot hay giải trade-off, boring technology, coupling là gốc của trade-off và các nguyên lý tách (sidecar, functional core/imperative shell, CQRS), kèm khung trả lời phỏng vấn system design."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [trade-off, triz, cqrs, sidecar-pattern, boring-technology]
---

> Cụm bài **Giải quyết vấn đề và trade-off**: [1. Giải quyết vấn đề](/posts/giai-quyet-van-de-va-trade-off) · **2. Phân tích trade-off**

Khi đã hiểu đúng vấn đề, thường bạn sẽ có vài giải pháp, mỗi cái tốt ở một số mặt và tệ ở mặt khác. Chọn giữa chúng, và nói rõ mình đang đổi cái gì lấy cái gì, là phần phân biệt rõ nhất giữa senior và mid trong design review lẫn phỏng vấn system design.

Bài này là phần 2 của cụm: các loại trade-off, công thức ideality để chấm điểm phương án, khi nào chọn điểm cân bằng và khi nào "phá" được trade-off bằng cách tách thành phần (sidecar, functional core/imperative shell, CQRS), boring technology, và một khung trả lời phỏng vấn. Phần 1, [Giải quyết vấn đề như senior](/posts/giai-quyet-van-de-va-trade-off), nói về cách định nghĩa vấn đề và tìm nguyên nhân gốc; bài này đứng riêng được, chỉ cần nhớ một ý từ phần 1: **vấn đề là khoảng cách giữa thực tế mà một stakeholder cảm nhận và thực tế họ kỳ vọng**, và có thể đóng khoảng cách bằng cách thay đổi thực tế, thay đổi cảm nhận hoặc điều chỉnh kỳ vọng.

## 1. Trade-off là gì

Trade-off xuất hiện khi có nhiều giải pháp và mỗi giải pháp tốt ở một số mặt, tệ ở mặt khác, nên rất khó chọn. Không có trade-off thì không cần senior, chỉ cần tra cứu.

### 1.1 Chiều đánh giá phụ thuộc bối cảnh

Không có "phương án tốt nhất" chung chung, chỉ có tốt nhất theo các chiều mà bối cảnh coi trọng:

| Bối cảnh | Chiều thường được ưu tiên |
| --- | --- |
| Startup tìm product-market fit | Tốc độ ra tính năng (agility), chi phí |
| Doanh nghiệp lớn, ngân hàng | Độ tin cậy, bảo mật, khả năng mở rộng, tuân thủ |
| Sản phẩm B2C đông người dùng | Hiệu năng, độ tin cậy |

Việc đầu tiên khi bàn trade-off là **thống nhất với stakeholder top 3 chiều quan trọng nhất và thứ tự của chúng**. Nhiều cuộc tranh luận kỹ thuật kéo dài không phải vì ai sai, mà vì hai bên ngầm ưu tiên hai chiều khác nhau.

### 1.2 Dimensional trade-off và alternative trade-off

- **Dimensional trade-off** (không gian vấn đề): giữa các *thuộc tính chất lượng*. Bảo mật vs hiệu năng (mã hoá, xác thực mỗi request), khả năng mở rộng vs chi phí, UI đẹp vs mạnh và linh hoạt, consistency vs availability.
- **Alternative trade-off** (không gian giải pháp): giữa các *phương án cụ thể*. SQL vs NoSQL, monolith vs microservices, OOP vs FP, Kafka vs RabbitMQ.

Hai loại liên kết với nhau: **chọn một phương án cụ thể là cách bạn đặt mình vào một điểm trên đường cong trade-off giữa các thuộc tính**. Chọn microservices là chọn đổi độ đơn giản vận hành lấy khả năng deploy và scale độc lập. Vì vậy khi trình bày, đừng chỉ nói "em chọn Kafka"; nói "em ưu tiên throughput và khả năng replay hơn độ trễ thấp và sự đơn giản, nên chọn Kafka".

:::pitfall[Chấm điểm phương án trước khi thống nhất thứ tự ưu tiên]{level=senior}
Bảng so sánh năm phương án với mười tiêu chí trông rất khách quan, nhưng nếu chưa thống nhất với stakeholder chiều nào quan trọng nhất (độ trễ? chi phí? thời gian ra mắt?), mỗi người sẽ ngầm đặt trọng số khác nhau và cuộc tranh luận không bao giờ kết thúc. Thứ tự đúng: chốt top 3 chiều và trọng số trước, rồi mới chấm; ghi trọng số vào ADR để sau này khi bối cảnh đổi (công ty từ startup thành doanh nghiệp) còn biết vì sao quyết định cũ hợp lý.
:::

### 1.3 Công thức ideality

TRIZ đưa ra một cách nghĩ gọn để chấm điểm phương án:

**Ideality = Σ Benefits / (Σ Resources required + Σ Harmful effects)**

- *Benefits*: lợi ích theo từng chiều (giảm p99, giảm chi phí, tăng độ tin cậy).
- *Resources*: tiền, người, thời gian, độ phức tạp vận hành.
- *Harmful effects*: hệ quả xấu (dữ liệu cũ, thêm một điểm lỗi, khoá vào vendor, rủi ro bảo mật). Cách liệt kê tốt là Seven-So-What: hỏi "làm vậy thì sao?" lặp vài lần cho mỗi phương án.

Giải pháp lý tưởng là giải pháp có lợi ích mà gần như không tốn gì và không hại gì. Ví dụ kinh điển: toà nhà có hai thang máy quá tải giờ cao điểm. "Giãn khung giờ chấm công" có ideality cao hơn hẳn "lắp thêm thang" dù lợi ích nhỏ hơn, vì mẫu số gần bằng 0.

Ví dụ chấm điểm cho "trang danh sách đơn hàng chậm" (điểm 1–5, trọng số theo thứ tự ưu tiên đã thống nhất):

| Phương án | Benefit | Resource | Harm | Nhận xét |
| --- | --- | --- | --- | --- |
| Thêm index phù hợp + keyset pagination | 4 | 1 | 1 | Ideality cao nhất nếu query plan xác nhận được |
| Cache Redis cho trang đầu | 3 | 2 | 3 | Dữ liệu cũ, thêm hệ thống, invalidate phức tạp |
| Read replica | 3 | 3 | 2 | Replication lag, chi phí máy |
| Chuyển sang Elasticsearch | 5 | 5 | 4 | Đồng bộ dữ liệu, thêm cả một stack |

Con số chỉ là công cụ để buộc mọi người nói ra giả định; giá trị thật nằm ở cuộc thảo luận vì sao harm của Redis là 3 chứ không phải 1.

### 1.4 Chọn sweet spot hay giải trade-off

Hình dung một mặt phẳng hai trục "tệ theo chiều X" và "tệ theo chiều Y". Các phương án hiện có nằm trên một đường cong (Pareto front): cải thiện X thì Y tệ đi. Điểm lý tưởng ở gốc toạ độ: không tệ theo chiều nào. Có hai cách xử lý:

1. **Chọn sweet spot**: chấp nhận đường cong, chọn điểm hợp với bối cảnh. Ví dụ: TTL cache 60 giây là điểm cân bằng giữa tải DB và độ mới của dữ liệu.
2. **Giải trade-off**: tìm một thiết kế mới đẩy cả đường cong về phía gốc. Ví dụ: thay vì chọn TTL, dùng CDC (đọc binlog/WAL) để invalidate gần như ngay lập tức, vừa ít tải DB vừa dữ liệu mới.

:::tradeoff[Chọn sweet spot hay tìm cách giải trade-off]{level=senior}
- **Sweet spot**: nhanh, ít rủi ro, dùng các phương án đã biết; nhưng luôn mất một phần ở một chiều, và khi bối cảnh đổi (tải tăng 10 lần) điểm cân bằng cũ không còn đúng.
- **Giải trade-off** (thiết kế mới, tách thành phần, đổi mô hình dữ liệu): có thể tốt hơn ở mọi chiều, nhưng tốn công thiết kế, thường thêm thành phần mới và mang theo harmful effect chưa biết.
Chọn sweet spot khi vấn đề không phải lõi cạnh tranh, deadline gần, hoặc chi phí sai lầm thấp. Đầu tư giải trade-off khi đây là nút thắt lặp đi lặp lại, chiều bị hy sinh là thứ người dùng thực sự quan tâm, và team có năng lực vận hành phần mới. Dù chọn cách nào, ghi lại trong ADR điểm đã chọn, lý do, và điều kiện nào sẽ khiến mình xem lại.
:::

## 2. Những cái bẫy khi bàn trade-off

**Chỉ thấy một mặt.** Rich Hickey có câu nổi tiếng: lập trình viên biết lợi ích của mọi thứ và trade-off của chẳng thứ gì. Neal Ford và Mark Richards gọi đó là định luật đầu tiên của kiến trúc phần mềm: mọi thứ trong kiến trúc đều là trade-off; nếu bạn nghĩ mình tìm được thứ không có trade-off, nghĩa là bạn chưa tìm ra nó.

:::pitfall[Trình bày một phương án mà không có nhược điểm]{level=senior}
Trong phỏng vấn hay design review, "phương án này không có nhược điểm gì" là dấu hiệu đỏ: người nghe sẽ cho rằng bạn chưa phân tích, không phải phương án hoàn hảo. Với mỗi lựa chọn, nói ít nhất: nó tốn gì (tiền, người, độ phức tạp), nó hỏng thế nào (failure mode), nó khoá mình vào cái gì, và khi nào nên đổi sang phương án khác. Một câu mẫu: "Em chọn X vì ưu tiên A và B; đổi lại mình chấp nhận C; nếu tải vượt N thì sẽ chuyển sang Y."
:::

**Đánh giá thấp cái chưa biết.** Công nghệ mới có harmful effect mà bạn chưa biết vì chưa ai trong team gặp: bug ở phiên bản đầu, thiếu tài liệu, thiếu người tuyển được, công cụ monitoring chưa có. Đây là lý do của phong trào **boring technology**: mỗi công ty chỉ có vài "token đổi mới", hãy tiêu chúng vào thứ tạo khác biệt, còn lại dùng thứ nhàm chán đã biết rõ cách hỏng.

:::tradeoff[Boring technology vs công nghệ mới]{level=senior}
- **Boring technology** (PostgreSQL, Redis, một monolith chia module tốt): failure mode đã được biết và có tài liệu, tuyển người dễ, công cụ đầy đủ. Đổi lại có thể không tối ưu nhất cho bài toán cụ thể.
- **Công nghệ mới**: có thể giải bài toán tốt hơn rõ rệt, nhưng mang theo harmful effect chưa biết (bug, thiếu kinh nghiệm vận hành, cộng đồng nhỏ), và chi phí đó thường bị đánh giá thấp vì không ai liệt kê được.
Quy tắc thực dụng: dùng boring technology mặc định; chỉ chọn công nghệ mới khi nó giải đúng lõi khác biệt của sản phẩm, có người trong team chịu trách nhiệm vận hành, và có đường lui nếu thất bại. Trước khi thêm hệ thống mới, hỏi "PostgreSQL đang có có làm được 80% việc này không?" (ví dụ dùng bảng làm queue với `SKIP LOCKED` trước khi dựng broker).
:::

## 3. Coupling: gốc rễ của nhiều trade-off

Rất nhiều trade-off tồn tại vì **hai thứ đáng lẽ độc lập lại bị gắn chặt vào nhau**. Khi đọc và ghi dùng chung một model, tối ưu cho đọc (denormalize, nhiều index) làm hại ghi, và ngược lại. Khi logic nghiệp vụ trộn với I/O, muốn test nhanh thì khó, muốn đổi DB thì sợ. Khi một service vừa xử lý request vừa tự lo TLS, retry, metrics, đổi một chính sách bảo mật phải deploy lại mọi service.

Tách được hai thứ ra thì mỗi bên tự tối ưu theo chiều của nó, và trade-off biến mất (hoặc nhỏ đi nhiều). TRIZ hệ thống hoá việc này thành các **nguyên lý tách** (separation principles):

| Nguyên lý | Ví dụ đời thường | Ví dụ phần mềm |
| --- | --- | --- |
| **Tách theo thời gian** | Ô gấp lại khi không dùng, mở ra khi mưa | Startup ưu tiên agility và chi phí trước, độ tin cậy và bảo mật sau, theo từng giai đoạn; feature flag; batch ban đêm, realtime ban ngày |
| **Tách theo không gian** | Dụng cụ đa năng: một đầu là dao, đầu kia là búa | **Sidecar**: TLS, retry, metrics chạy ở process bên cạnh app; tách dữ liệu nóng (cache) và lạnh (archive) |
| **Tách giữa phần và toàn thể** | Xích xe đạp: từng mắt cứng, cả dây mềm | **Functional core, imperative shell**: lõi thuần tuý, bất biến, dễ test; vỏ mỏng lo I/O và trạng thái |
| (Mở rộng) **Tách theo điều kiện** | Kính đổi màu theo ánh sáng | **CQRS**: model ghi chuẩn hoá, model đọc denormalize; mỗi bên tối ưu riêng |

### 3.1 Functional core, imperative shell bằng Java

Ví dụ nhỏ: tính tiền booking. Phiên bản trộn lẫn đọc giờ hệ thống, gọi repository và tính toán trong một method, nên muốn test giảm giá phải dựng cả DB. Tách lõi ra:

```java
// Functional core: thuần tuý, không I/O, không đọc giờ hệ thống
record Quote(long nights, long subtotal, long discount, long total) {}

final class Pricing {
    static Quote quote(List<Long> nightlyPrices) {
        long subtotal = nightlyPrices.stream().mapToLong(Long::longValue).sum();
        long discount = nightlyPrices.size() >= 3 ? Math.round(subtotal * 0.05) : 0;
        return new Quote(nightlyPrices.size(), subtotal, discount, subtotal - discount);
    }
}

// Imperative shell: lo I/O, transaction, giờ hệ thống
@Service
@RequiredArgsConstructor
class BookingService {
    private final AvailabilityRepository availability;
    private final BookingRepository bookings;
    private final Clock clock;

    @Transactional
    public Booking book(BookingRequest req) {
        List<Long> prices = availability.lockNightlyPrices(req.homestayId(), req.checkin(), req.checkout());
        Quote quote = Pricing.quote(prices);              // gọi lõi
        return bookings.save(Booking.from(req, quote, clock.instant()));
    }
}
```

`Pricing.quote` test bằng vài dòng JUnit, chạy trong mili giây, không cần Spring. Shell mỏng đến mức chỉ cần vài integration test. Trade-off "test nhanh vs test sát thực tế" được giải một phần bằng cách tách. (Lưu ý field là `final`: với `@RequiredArgsConstructor`, field không `final` sẽ không được đưa vào constructor và không bao giờ được inject.)

:::tradeoff[CQRS: tách model đọc và ghi để giải trade-off]{level=senior}
Khi một model phải phục vụ cả ghi (cần chuẩn hoá, ràng buộc, transaction ngắn) lẫn đọc (cần join sẵn, nhiều index, full-text search), mọi tối ưu cho bên này đều làm hại bên kia. CQRS tách thành model ghi và một hoặc nhiều model đọc được cập nhật từ event hoặc CDC. Lợi: mỗi bên tối ưu và scale riêng. Giá: dữ liệu đọc lệch một khoảng (eventual consistency), thêm pipeline đồng bộ phải giám sát, người dùng có thể không thấy ngay thay đổi của chính mình (cần read-your-writes cho một số màn hình). Chỉ đáng làm khi tải đọc và ghi khác nhau rõ rệt hoặc truy vấn đọc quá khác cấu trúc ghi; với CRUD thông thường, một model và vài index là đủ.
:::

:::tradeoff[Sidecar hay thư viện chạy trong process]{level=senior}
Cross-cutting concern (mTLS, retry, rate limit, metrics) có thể đặt trong thư viện của app hoặc trong một sidecar (service mesh như Istio/Linkerd, hoặc agent cạnh app).
- **Thư viện** (Resilience4j, Micrometer): không thêm hop mạng, debug dễ, nhưng mỗi ngôn ngữ một bản, nâng cấp chính sách phải deploy lại mọi service.
- **Sidecar**: tách theo không gian, độc lập ngôn ngữ, đội platform đổi chính sách mà không đụng code app; đổi lại thêm độ trễ mỗi hop (thường cỡ mili giây hoặc thấp hơn), thêm tài nguyên mỗi pod, và thêm một tầng phải hiểu khi debug.
Ít service, một ngôn ngữ: thư viện thường đủ. Hàng chục service, nhiều ngôn ngữ, yêu cầu bảo mật đồng nhất: sidecar đáng giá.
:::

:::pitfall[Tách thành phần để giải trade-off cũng sinh ra trade-off mới]{level=senior}
Sidecar, CQRS, tách service hay thêm CDC đều giải được một trade-off cũ bằng cách bỏ coupling, nhưng mỗi cách thêm một thứ mới: một hop mạng, một pipeline đồng bộ phải giám sát, eventual consistency, một chỗ nữa có thể hỏng lúc 2 giờ sáng. Trước khi tách, chạy lại Seven-So-What cho thiết kế mới và đưa các hệ quả đó vào mẫu số của công thức ideality. Nếu coupling hiện tại chưa gây đau thật (đo được), giữ nguyên thường là lựa chọn đúng.
:::

## 4. Áp dụng vào phỏng vấn system design

Gộp hai phần lại thành một khung trả lời:

1. **Làm rõ vấn đề** (5–10 phút, xem [phần 1](/posts/giai-quyet-van-de-va-trade-off)): ai dùng, dùng để làm gì, quy mô (QPS, dữ liệu, tăng trưởng), chiều nào quan trọng nhất (độ trễ, consistency, chi phí). Nói to các giả định.
2. **Phân rã**: các luồng chính, phần nào khó nhất (thường là ghi đồng thời, consistency, hot spot).
3. **Đề xuất phương án đơn giản nhất chạy được**, rồi mới tiến hoá theo nút thắt.
4. **Với mỗi quyết định**: hai phương án, chọn cái nào, đổi lại mất gì, khi nào đổi. Tự soi bằng checklist năm câu hỏi: order (thứ tự), duplication (chạy hai lần thì sao), relationship (ai sở hữu dữ liệu), direction (ai phụ thuộc ai), consistency (sync hay async, lệch bao lâu).
5. **Kết bằng rủi ro và bước tiếp theo**: cái gì còn yếu, cần đo gì để kiểm chứng.

Giao tiếp top-down: mỗi lần chuyển phần, nói kết luận trước.

## Bài tập

### Bài 1: Chấm điểm ideality

*Đề (diễn giải):* Service đặt phòng cần gửi event sang service thông báo. Ba phương án: (a) gọi HTTP đồng bộ trong transaction, (b) publish Kafka sau khi commit, (c) outbox table + relay. Chấm benefit / resource / harm và chọn.

*Lời giải gợi ý:*

| Phương án | Benefit | Resource | Harm | Lý do |
| --- | --- | --- | --- | --- |
| (a) HTTP đồng bộ | 2 | 1 | 5 | Service thông báo chậm hoặc chết làm hỏng đặt phòng; gửi rồi mà rollback thì thông báo sai |
| (b) Kafka sau commit | 4 | 3 | 3 | Crash giữa commit và publish thì mất event |
| (c) Outbox + relay | 5 | 3 | 1 | Event ghi cùng transaction; relay gửi lại được; cần consumer idempotent và bảng outbox phải dọn |

Chọn (c) nếu thông báo quan trọng (xác nhận thanh toán); (b) có thể chấp nhận cho thông báo "nice to have". Soi thêm bằng checklist: Duplication (relay có thể gửi trùng, consumer phải dedupe), Order (dùng `booking_id` làm key nếu cần thứ tự theo booking).

### Bài 2: Áp dụng nguyên lý tách

*Đề (diễn giải):* Trang chi tiết sản phẩm cần (1) đọc cực nhanh, chịu 20.000 QPS, và (2) tồn kho phải chính xác khi đặt hàng. Một model, một bảng thì hai yêu cầu kéo về hai phía. Hãy dùng nguyên lý tách để giải.

*Lời giải gợi ý:* Tách giữa phần và toàn thể / theo điều kiện: phần "hiển thị" (tên, mô tả, ảnh, tồn kho gần đúng) phục vụ từ cache hoặc model đọc, cho phép lệch vài giây; phần "đặt hàng" kiểm tra tồn kho trên DB chính bằng conditional update (`UPDATE stock SET qty = qty - 1 WHERE sku = ? AND qty > 0`). Người dùng có thể thấy "còn hàng" rồi đặt thất bại hiếm hoi, nên đổi perception: hiển thị "sắp hết" khi tồn kho thấp và thông báo rõ khi đặt thất bại. Trade-off đọc nhanh vs chính xác được giải bằng cách không bắt một chỗ làm cả hai.

## Câu hỏi phỏng vấn

### Junior

:::interview[Trade-off là gì? Cho một ví dụ trong backend.]{level=junior}
Trade-off là khi cải thiện một mặt thì phải chấp nhận tệ đi ở mặt khác. Ví dụ cache: đọc nhanh hơn, DB nhẹ hơn, nhưng dữ liệu có thể cũ đến hết TTL và thêm một hệ thống phải vận hành. Hoặc index: đọc nhanh hơn nhưng ghi chậm hơn và tốn dung lượng.
:::

### Mid

:::interview[Dimensional trade-off khác alternative trade-off thế nào?]{level=mid}
Dimensional trade-off nằm ở không gian vấn đề, giữa các thuộc tính chất lượng: bảo mật vs hiệu năng, consistency vs availability, scalability vs chi phí. Alternative trade-off nằm ở không gian giải pháp, giữa các phương án cụ thể: SQL vs NoSQL, monolith vs microservices. Chúng liên kết nhau: chọn một phương án là đặt mình vào một điểm trên đường cong giữa các thuộc tính, nên khi trình bày nên nói thuộc tính mình ưu tiên trước rồi mới đến tên công nghệ.
:::

:::interview[Vì sao nhiều team chọn "boring technology"?]{level=mid}
Vì công nghệ quen thuộc có failure mode đã biết, tài liệu, công cụ và người tuyển được; harmful effect của công nghệ mới thường không nằm trong bảng so sánh vì chưa ai gặp. Ý tưởng là mỗi công ty chỉ có vài "token đổi mới", nên tiêu vào thứ tạo khác biệt cho sản phẩm. Không có nghĩa là không bao giờ dùng công nghệ mới, mà là phải có lý do rõ, người vận hành và đường lui.
:::

### Senior

:::interview[Hai senior trong team bất đồng về Kafka hay RabbitMQ. Bạn xử lý thế nào?]{level=senior}
Trước hết làm rõ bối cảnh: thống nhất top 3 thuộc tính quan trọng nhất cho use case này (ví dụ thứ tự theo key, khả năng replay, độ trễ, độ đơn giản vận hành). Thường bất đồng đến từ việc mỗi người ngầm ưu tiên khác nhau. Sau đó chấm từng phương án theo các thuộc tính đó, liệt kê harmful effect, và nếu còn tranh cãi về số liệu thì làm PoC với tải thật. Ghi quyết định vào ADR kèm phương án bị loại và điều kiện xem lại. Nếu vẫn bất đồng, người có trách nhiệm quyết định (tech lead, architect) chốt và cả team disagree-and-commit.
:::

:::interview[Cho ví dụ một trade-off bạn đã "giải" được thay vì chỉ chọn điểm cân bằng.]{level=senior}
Ví dụ cache invalidation: thay vì chọn giữa TTL dài (DB nhẹ, dữ liệu cũ) và TTL ngắn (dữ liệu mới, DB nặng), dùng CDC đọc WAL/binlog để xoá cache ngay khi dữ liệu đổi, giữ TTL dài làm lưới an toàn. Hoặc CQRS: tách model đọc và ghi để mỗi bên tối ưu riêng. Cách nói: chỉ ra coupling gây ra trade-off, cách tách nó (theo thời gian, không gian, phần–toàn thể), và harmful effect mới mà thiết kế mới mang lại (pipeline CDC phải giám sát, eventual consistency).
:::

:::interview[Công thức ideality của TRIZ giúp gì khi chọn phương án?]{level=senior}
Ideality = tổng lợi ích / (tổng tài nguyên + tổng tác hại). Nó buộc mình nhìn cả mẫu số: một phương án lợi ích vừa phải nhưng gần như không tốn gì và không hại gì (giãn giờ batch, thêm một index) thường thắng phương án lợi ích lớn nhưng thêm cả một hệ thống. Con số không chính xác tuyệt đối; giá trị thật là buộc mọi người nói ra giả định về chi phí và tác hại, đặc biệt là chi phí vận hành lâu dài.
:::

:::interview[Functional core, imperative shell giải trade-off nào?]{level=senior}
Trade-off giữa test nhanh, dễ suy luận và việc phải làm I/O, transaction, đọc giờ hệ thống. Lõi chỉ chứa logic thuần tuý (input → output, không side effect), test bằng unit test mili giây; vỏ mỏng lo I/O và gọi lõi, chỉ cần ít integration test. Đây là nguyên lý tách giữa phần và toàn thể: từng phần cứng (thuần tuý, bất biến), toàn thể vẫn làm được việc có trạng thái. Trong Spring: record và static method cho tính toán, `@Service` chỉ điều phối, inject `Clock` thay vì gọi `now()` trong lõi.
:::

:::interview[Trong phỏng vấn system design, bạn nói về trade-off thế nào để thuyết phục?]{level=senior}
Top-down: kết luận trước ("em chọn X"), rồi thuộc tính ưu tiên ("vì A và B quan trọng nhất ở đây"), cái giá chấp nhận ("đổi lại C"), failure mode và cách giảm thiểu, và điều kiện thay đổi quyết định ("nếu QPS vượt N thì chuyển sang Y"). Luôn có ít nhất một phương án thay thế bị loại kèm lý do. Tránh tuyệt đối "không có nhược điểm"; và nói rõ giả định để người phỏng vấn có thể đổi giả định và xem bạn điều chỉnh thế nào.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| trade-off | /ˈtreɪd.ɔːf/ | sự đánh đổi | "The trade-off is lower latency in exchange for stale reads." |
| sweet spot | /swiːt spɑːt/ | điểm cân bằng tốt nhất | "A sixty-second TTL is the sweet spot for this page." |
| coupling | /ˈkʌp.lɪŋ/ | sự phụ thuộc chặt | "The real issue is coupling between the read and write models." |
| decouple | /diːˈkʌp.əl/ | tách rời | "If we decouple them, each side can be optimised on its own." |
| harmful effect | /ˈhɑːrm.fəl ɪˈfekt/ | tác hại | "The main harmful effect is one more system to operate." |
| boring technology | /ˈbɔːr.ɪŋ tekˈnɑː.lə.dʒi/ | công nghệ nhàm chán, đã chín | "I'd default to boring technology unless this is our differentiator." |
| disagree and commit | /ˌdɪs.əˈɡriː ənd kəˈmɪt/ | không đồng ý nhưng vẫn cam kết làm | "Once the decision is recorded, we disagree and commit." |
| stakeholder | /ˈsteɪk.hoʊl.dər/ | bên liên quan | "Before proposing anything, I'd ask which stakeholder owns this problem." |
| ideality | /ˌaɪ.diˈæl.ə.t̬i/ | mức lý tưởng (TRIZ) | "Adding an index has higher ideality than a new cluster." |
| Pareto front | /pəˈreɪ.toʊ frʌnt/ | đường cong các phương án tối ưu Pareto | "Every option on the Pareto front is better in one dimension and worse in another." |
| sidecar | /ˈsaɪd.kɑːr/ | tiến trình đi kèm bên cạnh app | "We moved mTLS and retries into a sidecar." |
| eventual consistency | /ɪˈven.tʃu.əl kənˈsɪs.tən.si/ | nhất quán sau một khoảng thời gian | "With CQRS, the read model has eventual consistency." |

---

Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
