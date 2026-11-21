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

Hiểu đúng vấn đề rồi, bạn thường có vài giải pháp, mỗi cái tốt ở mặt này, tệ ở mặt khác. Bài này giúp bạn chấm điểm phương án, biết khi nào chọn điểm cân bằng, khi nào "phá" được trade-off bằng cách tách thành phần, và trình bày nó như senior. Phần 1, [Giải quyết vấn đề như senior](/posts/giai-quyet-van-de-va-trade-off), nói cách định nghĩa vấn đề; ở đây chỉ cần nhớ một ý: **vấn đề là khoảng cách giữa thực tế stakeholder cảm nhận và thực tế họ kỳ vọng**, đóng được bằng cách đổi thực tế, đổi cảm nhận hoặc chỉnh kỳ vọng.

:::summary
- Không có phương án "tốt nhất" chung chung: chốt với stakeholder top 3 chiều và thứ tự của chúng **trước** khi chấm điểm.
- Dimensional trade-off là giữa các thuộc tính chất lượng; alternative trade-off là giữa các phương án cụ thể. Chọn công nghệ = chọn một điểm trên đường cong thuộc tính.
- Ideality = Σ lợi ích / (Σ tài nguyên + Σ tác hại). Phương án gần như không tốn gì (thêm index, giãn giờ) thường thắng.
- Hai cách xử lý: chọn sweet spot trên đường cong, hoặc thiết kế lại để đẩy cả đường cong về gốc.
- Nhiều trade-off sinh ra từ coupling; tách theo thời gian, không gian, phần–toàn thể, điều kiện (sidecar, functional core, CQRS) làm nó nhỏ đi, nhưng tách cũng sinh trade-off mới.
- Mặc định dùng boring technology; công nghệ mới mang tác hại chưa ai liệt kê được.
- Bẫy số 1: nói "phương án này không có nhược điểm".

**Hình dung:** như mua xe: cả nhà chốt cần gì nhất (rẻ, rộng hay tiết kiệm xăng) rồi mới so mẫu xe.
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart TD
  A["Chốt top 3 chiều với stakeholder"] --> B["Liệt kê phương án"]
  B --> C["Chấm điểm bằng Ideality"]
  C --> D{"Xử lý thế nào?"}
  D -->|"Chọn điểm"| E["Sweet spot trên đường cong"]
  D -->|"Thiết kế lại"| F["Tách coupling"]
  F --> G["Đẩy đường cong về gốc"]
  E --> H["Nói rõ đổi gì lấy gì"]
  G --> H
```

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
- Trần là 300 VU / 0,2 s = 1.500 req/s: vì sao Tomcat 200 thread dừng ở 940?
- Số gần bằng nhau: vì sao MiniWallet vẫn chọn MVC cho service dùng JPA?
- Vì sao Reactor bắt được `block()` mà không bắt được JDBC chặn?
::::

## 1. Trade-off là gì

**Ý chính:** trade-off xuất hiện khi có nhiều giải pháp và mỗi giải pháp tốt ở vài mặt, tệ ở mặt khác. Không có trade-off thì không cần senior, chỉ cần tra cứu.

### 1.1 Chiều đánh giá phụ thuộc bối cảnh

**Ý chính:** "tốt nhất" luôn là tốt nhất theo các chiều mà bối cảnh coi trọng, nên việc đầu tiên là **thống nhất với stakeholder top 3 chiều và thứ tự của chúng**.

| Bối cảnh | Chiều thường được ưu tiên |
| --- | --- |
| Startup tìm product-market fit | Tốc độ ra tính năng (agility), chi phí |
| Doanh nghiệp lớn, ngân hàng | Độ tin cậy, bảo mật, khả năng mở rộng, tuân thủ |
| Sản phẩm B2C đông người dùng | Hiệu năng, độ tin cậy |

Tranh luận thường kéo dài không phải vì ai sai, mà vì hai bên ngầm ưu tiên hai chiều khác nhau. Các chiều này là quality attribute, một trong bốn nhóm architectural driver kéo nhau trong [Kiến trúc phần mềm thực dụng: architectural driver](/posts/kien-truc-phan-mem-thuc-dung-architectural-driver). Khi tranh luận là với junior bạn đang kèm, [bài mentoring cho senior engineer](/posts/mentoring-cho-senior-engineer) bàn cách hỏi lý do của họ trước, tách khẩu vị khỏi nguyên tắc và disagree and commit.

### 1.2 Dimensional trade-off và alternative trade-off

**Ý chính:** dimensional là đánh đổi giữa các thuộc tính chất lượng (không gian vấn đề); alternative là đánh đổi giữa các phương án cụ thể (không gian giải pháp). Chọn một phương án là đặt mình vào một điểm trên đường cong giữa các thuộc tính.

- **Dimensional:** bảo mật vs hiệu năng (mã hoá, xác thực mỗi request), khả năng mở rộng vs chi phí, UI đẹp vs mạnh và linh hoạt, consistency vs availability.
- **Alternative:** SQL vs NoSQL, monolith vs microservices, OOP vs FP, Kafka vs RabbitMQ.

Ví dụ: chọn microservices là đổi độ đơn giản vận hành lấy khả năng deploy và scale độc lập. Nên khi trình bày, đừng chỉ nói "em chọn Kafka". Nói "em ưu tiên throughput và khả năng replay hơn độ trễ thấp và sự đơn giản, nên chọn Kafka".

:::pitfall[Chấm điểm phương án trước khi thống nhất thứ tự ưu tiên]{level=senior}
Bảng năm phương án × mười tiêu chí trông khách quan, nhưng chưa chốt chiều nào quan trọng nhất (độ trễ? chi phí? thời gian ra mắt?) thì mỗi người ngầm đặt trọng số khác nhau và tranh luận không dừng.

Thứ tự đúng: chốt top 3 chiều và trọng số, rồi mới chấm. Ghi trọng số vào ADR (Architecture Decision Record, tài liệu ghi lại một quyết định kiến trúc và lý do), để khi bối cảnh đổi (startup thành doanh nghiệp) vẫn biết vì sao quyết định cũ hợp lý.
:::

### 1.3 Công thức ideality

**Ý chính:** TRIZ (một phương pháp giải bài toán sáng tạo của Liên Xô) chấm phương án bằng **Ideality = Σ Benefits / (Σ Resources required + Σ Harmful effects)**. Nó buộc bạn nhìn cả mẫu số, không chỉ lợi ích.

- *Benefits*: lợi ích theo từng chiều (giảm p99, giảm chi phí, tăng độ tin cậy).
- *Resources*: tiền, người, thời gian, độ phức tạp vận hành.
- *Harmful effects*: hệ quả xấu (dữ liệu cũ, thêm một điểm lỗi, khoá vào vendor, rủi ro bảo mật). Liệt kê bằng Seven-So-What: hỏi "làm vậy thì sao?" lặp vài lần cho mỗi phương án.

Giải pháp lý tưởng có lợi ích mà gần như không tốn, không hại gì. Ví dụ: hai thang máy quá tải giờ cao điểm. "Giãn giờ chấm công" có ideality cao hơn "lắp thêm thang" dù lợi ích nhỏ hơn, vì mẫu số gần bằng 0.

::::deep[Ví dụ chấm điểm ideality: trang danh sách đơn hàng chậm]
Điểm 1–5, trọng số theo thứ tự ưu tiên đã thống nhất:

| Phương án | Benefit | Resource | Harm | Nhận xét |
| --- | --- | --- | --- | --- |
| Thêm index phù hợp + keyset pagination | 4 | 1 | 1 | Ideality cao nhất nếu query plan xác nhận được |
| Cache Redis cho trang đầu | 3 | 2 | 3 | Dữ liệu cũ, thêm hệ thống, invalidate phức tạp |
| Read replica | 3 | 3 | 2 | Replication lag, chi phí máy |
| Chuyển sang Elasticsearch | 5 | 5 | 4 | Đồng bộ dữ liệu, thêm cả một stack |

Con số chỉ là công cụ buộc mọi người nói ra giả định. Giá trị thật nằm ở cuộc thảo luận vì sao harm của Redis là 3 chứ không phải 1.
::::

### 1.4 Chọn sweet spot hay giải trade-off

**Ý chính:** các phương án nằm trên một đường cong (Pareto front: cải thiện X thì Y tệ đi). Hoặc chọn một điểm hợp bối cảnh (sweet spot), hoặc tìm thiết kế mới đẩy cả đường cong về gốc, nơi không tệ theo chiều nào.

1. **Chọn sweet spot**: TTL cache 60 giây là điểm cân bằng giữa tải DB và độ mới của dữ liệu.
2. **Giải trade-off**: thay vì chọn TTL, dùng CDC (change data capture, đọc binlog/WAL để biết dòng nào vừa đổi) để invalidate gần như ngay. Vừa ít tải DB, vừa dữ liệu mới.

:::tradeoff[Chọn sweet spot hay tìm cách giải trade-off]{level=senior}
- **Sweet spot**: nhanh, ít rủi ro, dùng phương án đã biết. Nhưng luôn mất một phần ở một chiều, và khi bối cảnh đổi (tải tăng 10 lần) điểm cân bằng cũ không còn đúng.
- **Giải trade-off** (thiết kế mới, tách thành phần, đổi mô hình dữ liệu): có thể tốt hơn mọi chiều, nhưng tốn công thiết kế, thêm thành phần mới và harmful effect chưa biết.

Chọn sweet spot khi vấn đề không phải lõi cạnh tranh, deadline gần, hoặc sai thì rẻ. Giải trade-off khi đây là nút thắt lặp lại, chiều bị hy sinh là thứ người dùng thực sự cần, và team vận hành được phần mới. Dù chọn gì, ghi vào ADR điểm đã chọn, lý do và điều kiện xem lại.
:::

## 2. Những cái bẫy khi bàn trade-off

**Ý chính:** hai bẫy lớn là chỉ thấy lợi ích của phương án mình thích, và đánh giá thấp tác hại của thứ mình chưa từng vận hành.

**Chỉ thấy một mặt.** Rich Hickey: lập trình viên biết lợi ích của mọi thứ và trade-off của chẳng thứ gì. Neal Ford và Mark Richards gọi đó là định luật đầu tiên của kiến trúc phần mềm: mọi thứ đều là trade-off; nghĩ mình tìm được thứ không có trade-off nghĩa là bạn chưa tìm ra nó.

:::pitfall[Trình bày một phương án mà không có nhược điểm]{level=senior}
"Phương án này không có nhược điểm" là dấu hiệu đỏ: người nghe cho rằng bạn chưa phân tích. Với mỗi lựa chọn, nói ít nhất: nó tốn gì (tiền, người, độ phức tạp), hỏng thế nào (failure mode), khoá mình vào cái gì, và khi nào đổi.

Câu mẫu: "Em chọn X vì ưu tiên A và B; đổi lại mình chấp nhận C; nếu tải vượt N thì chuyển sang Y."
:::

**Đánh giá thấp cái chưa biết.** Công nghệ mới có harmful effect chưa ai trong team gặp: bug bản đầu, thiếu tài liệu, khó tuyển người, chưa có công cụ monitoring. Đó là lý do của phong trào **boring technology**: mỗi công ty chỉ có vài "token đổi mới", tiêu vào thứ tạo khác biệt, còn lại dùng thứ nhàm chán đã biết rõ cách hỏng. Với ước lượng thời gian cũng vậy: điều chưa biết thì đừng đoán, mà timebox một spike như ở [bài ước lượng và chia việc](/posts/uoc-luong-va-chia-viec).

::::deep[Boring technology hay công nghệ mới: quy tắc chọn]
:::tradeoff[Boring technology vs công nghệ mới]{level=senior}
- **Boring technology** (PostgreSQL, Redis, monolith chia module tốt): failure mode đã biết và có tài liệu, tuyển người dễ, công cụ đầy đủ. Đổi lại có thể không tối ưu nhất cho bài toán cụ thể.
- **Công nghệ mới**: có thể giải bài toán tốt hơn rõ rệt, nhưng mang harmful effect chưa biết (bug, thiếu kinh nghiệm vận hành, cộng đồng nhỏ). Chi phí này thường bị đánh giá thấp vì không ai liệt kê được.

Quy tắc thực dụng: mặc định boring technology. Chỉ chọn cái mới khi nó giải đúng lõi khác biệt của sản phẩm, có người trong team chịu trách nhiệm vận hành, và có đường lui. Trước khi thêm hệ thống, hỏi "PostgreSQL đang có làm được 80% việc này không?" (ví dụ bảng làm queue với `SKIP LOCKED` trước khi dựng broker).
:::
::::

## 3. Coupling: gốc rễ của nhiều trade-off

**Ý chính:** nhiều trade-off tồn tại vì **hai thứ đáng lẽ độc lập lại bị gắn chặt vào nhau** (coupling). Tách chúng ra thì mỗi bên tự tối ưu theo chiều của nó, và trade-off biến mất hoặc nhỏ đi nhiều.

- Đọc và ghi dùng chung một model: tối ưu cho đọc (denormalize, nhiều index) làm hại ghi, và ngược lại.
- Logic nghiệp vụ trộn với I/O: test nhanh thì khó, đổi DB thì sợ.
- Mỗi service tự lo TLS, retry, metrics: đổi chính sách bảo mật phải deploy lại mọi service.

TRIZ hệ thống hoá việc tách thành các **nguyên lý tách** (separation principles):

| Nguyên lý | Ví dụ đời thường | Ví dụ phần mềm |
| --- | --- | --- |
| **Tách theo thời gian** | Ô gấp lại khi không dùng, mở ra khi mưa | Startup ưu tiên agility và chi phí trước, độ tin cậy và bảo mật sau, theo từng giai đoạn; feature flag; batch ban đêm, realtime ban ngày |
| **Tách theo không gian** | Dụng cụ đa năng: một đầu là dao, đầu kia là búa | **Sidecar**: TLS, retry, metrics chạy ở process bên cạnh app; tách dữ liệu nóng (cache) và lạnh (archive) |
| **Tách giữa phần và toàn thể** | Xích xe đạp: từng mắt cứng, cả dây mềm | **Functional core, imperative shell**: lõi thuần tuý, bất biến, dễ test; vỏ mỏng lo I/O và trạng thái |
| (Mở rộng) **Tách theo điều kiện** | Kính đổi màu theo ánh sáng | **CQRS**: model ghi chuẩn hoá, model đọc denormalize; mỗi bên tối ưu riêng |

::::deep[Hai trade-off khi tách: CQRS và sidecar]
:::tradeoff[CQRS: tách model đọc và ghi để giải trade-off]{level=senior}
Một model phục vụ cả ghi (cần chuẩn hoá, ràng buộc, transaction ngắn) lẫn đọc (cần join sẵn, nhiều index, full-text search) thì mọi tối ưu cho bên này làm hại bên kia. CQRS (Command Query Responsibility Segregation) tách thành model ghi và một hoặc nhiều model đọc, cập nhật từ event hoặc CDC.

- **Lợi:** mỗi bên tối ưu và scale riêng.
- **Giá:** dữ liệu đọc lệch một khoảng (eventual consistency), thêm pipeline đồng bộ phải giám sát, người dùng có thể không thấy ngay thay đổi của chính mình (cần read-your-writes cho một số màn hình).

Chỉ đáng làm khi tải đọc và ghi khác nhau rõ rệt, hoặc truy vấn đọc quá khác cấu trúc ghi. Với CRUD thông thường, một model và vài index là đủ.
:::

:::tradeoff[Sidecar hay thư viện chạy trong process]{level=senior}
Cross-cutting concern (mTLS, retry, rate limit, metrics) có thể đặt trong thư viện của app hoặc trong sidecar (service mesh như Istio/Linkerd, hoặc agent cạnh app).

- **Thư viện** (Resilience4j, Micrometer): không thêm hop mạng, debug dễ. Nhưng mỗi ngôn ngữ một bản, đổi chính sách phải deploy lại mọi service.
- **Sidecar**: tách theo không gian, độc lập ngôn ngữ, đội platform đổi chính sách không đụng code app. Đổi lại thêm độ trễ mỗi hop (thường cỡ mili giây hoặc thấp hơn), thêm tài nguyên mỗi pod, thêm một tầng phải hiểu khi debug.

Ít service, một ngôn ngữ: thư viện thường đủ. Hàng chục service, nhiều ngôn ngữ, yêu cầu bảo mật đồng nhất: sidecar đáng giá.
:::
::::

:::pitfall[Tách thành phần để giải trade-off cũng sinh ra trade-off mới]{level=senior}
Sidecar, CQRS, tách service hay thêm CDC đều bỏ một coupling cũ, nhưng mỗi cách thêm thứ mới: một hop mạng, một pipeline đồng bộ phải giám sát, eventual consistency, một chỗ nữa có thể hỏng lúc 2 giờ sáng.

Trước khi tách, chạy lại Seven-So-What cho thiết kế mới và đưa hệ quả vào mẫu số ideality. Coupling chưa gây đau thật (đo được) thì giữ nguyên thường là đúng.
:::

### 3.1 Functional core, imperative shell bằng Java

**Ý chính:** tách phần tính toán thuần tuý (functional core: input vào, output ra, không I/O) khỏi phần đọc DB, transaction, giờ hệ thống (imperative shell). Lõi test bằng unit test mili giây, vỏ mỏng chỉ cần vài integration test.

Ví dụ tính tiền booking: bản trộn lẫn đọc giờ, gọi repository và tính toán trong một method, nên test giảm giá phải dựng cả DB. Tách lõi ra:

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

`Pricing.quote` test bằng vài dòng JUnit, không cần Spring; trade-off "test nhanh vs test sát thực tế" được giải một phần. Lưu ý field là `final`: với `@RequiredArgsConstructor`, field không `final` không vào constructor và không bao giờ được inject.

## 4. Áp dụng vào phỏng vấn system design

**Ý chính:** làm rõ, phân rã, đưa phương án đơn giản nhất, rồi với mỗi quyết định nói rõ đổi gì lấy gì. Mỗi lần chuyển phần, nói kết luận trước (top-down).

1. **Làm rõ vấn đề** (5–10 phút, xem [phần 1](/posts/giai-quyet-van-de-va-trade-off)): ai dùng, để làm gì, quy mô (QPS, dữ liệu, tăng trưởng), chiều nào quan trọng nhất (độ trễ, consistency, chi phí). Nói to các giả định.
2. **Phân rã**: các luồng chính, phần nào khó nhất (thường là ghi đồng thời, consistency, hot spot).
3. **Đề xuất phương án đơn giản nhất chạy được**, rồi tiến hoá theo nút thắt.
4. **Với mỗi quyết định**: hai phương án, chọn cái nào, mất gì, khi nào đổi. Tự soi bằng năm câu hỏi:
   - order: có cần thứ tự không;
   - duplication: chạy hai lần thì sao;
   - relationship: ai sở hữu dữ liệu;
   - direction: ai phụ thuộc ai;
   - consistency: sync hay async, lệch bao lâu.
5. **Kết bằng rủi ro và bước tiếp theo**: cái gì còn yếu, cần đo gì để kiểm chứng.

Quy trình bốn bước và cách biến yêu cầu thành con số (DAU, QPS, p99) có ở [Phỏng vấn system design: quy trình và yêu cầu](/posts/phong-van-system-design-quy-trinh-va-yeu-cau); các trade-off nền như CAP, PACELC, p99 và MTTR ở [Nguyên tắc thiết kế: CAP, scalability, performance, availability](/posts/nguyen-tac-scalability-performance-availability).

## Bài tập

### Bài 1: Chấm điểm ideality

*Đề (diễn giải):* Service đặt phòng cần gửi event sang service thông báo. Ba phương án: (a) gọi HTTP đồng bộ trong transaction, (b) publish Kafka sau khi commit, (c) outbox table + relay. Chấm benefit / resource / harm và chọn.

::::deep[Lời giải Bài 1: HTTP, Kafka hay outbox]
| Phương án | Benefit | Resource | Harm | Lý do |
| --- | --- | --- | --- | --- |
| (a) HTTP đồng bộ | 2 | 1 | 5 | Service thông báo chậm hoặc chết làm hỏng đặt phòng; gửi rồi mà rollback thì thông báo sai |
| (b) Kafka sau commit | 4 | 3 | 3 | Crash giữa commit và publish thì mất event |
| (c) Outbox + relay | 5 | 3 | 1 | Event ghi cùng transaction; relay gửi lại được; cần consumer idempotent và bảng outbox phải dọn |

Chọn (c) nếu thông báo quan trọng (xác nhận thanh toán); (b) chấp nhận được cho thông báo "nice to have". Soi thêm bằng checklist: Duplication (relay có thể gửi trùng, consumer phải dedupe), Order (dùng `booking_id` làm key nếu cần thứ tự theo booking).
::::

### Bài 2: Áp dụng nguyên lý tách

*Đề (diễn giải):* Trang chi tiết sản phẩm cần (1) đọc cực nhanh, chịu 20.000 QPS, và (2) tồn kho chính xác khi đặt hàng. Một model, một bảng thì hai yêu cầu kéo về hai phía. Dùng nguyên lý tách để giải.

::::deep[Lời giải Bài 2: tách phần hiển thị và phần đặt hàng]
Tách giữa phần và toàn thể / theo điều kiện:

- Phần "hiển thị" (tên, mô tả, ảnh, tồn kho gần đúng) phục vụ từ cache hoặc model đọc, cho phép lệch vài giây.
- Phần "đặt hàng" kiểm tra tồn kho trên DB chính bằng conditional update: `UPDATE stock SET qty = qty - 1 WHERE sku = ? AND qty > 0`.

Người dùng hiếm khi thấy "còn hàng" rồi đặt thất bại, nên đổi cả perception: hiển thị "sắp hết" khi tồn kho thấp và thông báo rõ khi đặt thất bại. Trade-off đọc nhanh vs chính xác được giải bằng cách không bắt một chỗ làm cả hai.
::::

## Ghi nhớ

- Giải thích được vì sao phải chốt top 3 chiều và thứ tự trước khi chấm phương án.
- Phân biệt được dimensional và alternative trade-off, và nói một lựa chọn công nghệ theo thuộc tính nó ưu tiên.
- Viết được công thức ideality và giải thích vì sao mẫu số quan trọng.
- Biết khi nào chọn sweet spot, khi nào đầu tư giải trade-off, và cho được ví dụ (TTL vs CDC).
- Kể được bốn nguyên lý tách kèm ví dụ phần mềm, và trade-off mới mà việc tách sinh ra.

## Câu hỏi phỏng vấn

### Junior

:::interview[Trade-off là gì? Cho một ví dụ trong backend.]{level=junior}
**Trade-off là khi cải thiện một mặt thì phải chấp nhận tệ đi ở mặt khác.**

Ví dụ cache: đọc nhanh hơn, DB nhẹ hơn, nhưng dữ liệu có thể cũ đến hết TTL và thêm một hệ thống phải vận hành. Hoặc index: đọc nhanh hơn nhưng ghi chậm hơn và tốn dung lượng.
:::

### Mid

:::interview[Dimensional trade-off khác alternative trade-off thế nào?]{level=mid}
**Dimensional là giữa các thuộc tính chất lượng (không gian vấn đề); alternative là giữa các phương án cụ thể (không gian giải pháp).**

Dimensional: bảo mật vs hiệu năng, consistency vs availability, scalability vs chi phí. Alternative: SQL vs NoSQL, monolith vs microservices. Chọn một phương án là đặt mình vào một điểm trên đường cong giữa các thuộc tính, nên khi trình bày hãy nói thuộc tính ưu tiên trước rồi mới đến tên công nghệ.
:::

:::interview[Vì sao nhiều team chọn "boring technology"?]{level=mid}
**Vì công nghệ quen có failure mode đã biết, còn tác hại của công nghệ mới thường không nằm trong bảng so sánh vì chưa ai gặp.**

Công nghệ quen có tài liệu, công cụ và người tuyển được. Mỗi công ty chỉ có vài "token đổi mới", nên tiêu vào thứ tạo khác biệt cho sản phẩm. Không phải là không bao giờ dùng cái mới, mà phải có lý do rõ, người vận hành và đường lui.
:::

### Senior

:::interview[Hai senior trong team bất đồng về Kafka hay RabbitMQ. Bạn xử lý thế nào?]{level=senior}
**Chốt top 3 thuộc tính cho use case này trước, vì bất đồng thường đến từ việc mỗi người ngầm ưu tiên khác nhau; rồi mới chấm, đo và ghi ADR.**

- Thuộc tính ví dụ: thứ tự theo key, khả năng replay, độ trễ, độ đơn giản vận hành.
- Chấm từng phương án theo các thuộc tính đó, liệt kê harmful effect. Tranh cãi về số liệu thì làm PoC với tải thật.
- Ghi quyết định vào ADR kèm phương án bị loại và điều kiện xem lại.
- Vẫn bất đồng: người có trách nhiệm (tech lead, architect) chốt, cả team disagree-and-commit.
:::

:::interview[Cho ví dụ một trade-off bạn đã "giải" được thay vì chỉ chọn điểm cân bằng.]{level=senior}
**Cache invalidation: thay vì chọn TTL dài hay ngắn, dùng CDC đọc WAL/binlog để xoá cache ngay khi dữ liệu đổi, giữ TTL dài làm lưới an toàn.**

TTL dài thì DB nhẹ nhưng dữ liệu cũ, TTL ngắn thì ngược lại; CDC cho cả hai. Ví dụ khác: CQRS tách model đọc và ghi để mỗi bên tối ưu riêng. Cách kể: chỉ ra coupling gây ra trade-off, cách tách (theo thời gian, không gian, phần–toàn thể), và harmful effect mới mà thiết kế mang lại (pipeline CDC phải giám sát, eventual consistency).
:::

:::interview[Công thức ideality của TRIZ giúp gì khi chọn phương án?]{level=senior}
**Ideality = tổng lợi ích / (tổng tài nguyên + tổng tác hại); nó buộc mình nhìn cả mẫu số.**

Phương án lợi ích vừa phải nhưng gần như không tốn gì, không hại gì (giãn giờ batch, thêm một index) thường thắng phương án lợi ích lớn nhưng thêm cả một hệ thống. Con số không chính xác tuyệt đối; giá trị thật là buộc mọi người nói ra giả định về chi phí và tác hại, đặc biệt chi phí vận hành lâu dài.
:::

:::interview[Functional core, imperative shell giải trade-off nào?]{level=senior}
**Trade-off giữa test nhanh, dễ suy luận và việc phải làm I/O, transaction, đọc giờ hệ thống.**

Lõi chỉ chứa logic thuần tuý (input → output, không side effect), test bằng unit test mili giây. Vỏ mỏng lo I/O và gọi lõi, chỉ cần ít integration test. Đây là tách giữa phần và toàn thể: từng phần cứng (thuần tuý, bất biến), toàn thể vẫn làm được việc có trạng thái. Trong Spring: record và static method cho tính toán, `@Service` chỉ điều phối, inject `Clock` thay vì gọi `now()` trong lõi.
:::

:::interview[Trong phỏng vấn system design, bạn nói về trade-off thế nào để thuyết phục?]{level=senior}
**Top-down: kết luận trước, rồi thuộc tính ưu tiên, cái giá chấp nhận, failure mode, và điều kiện sẽ đổi quyết định.**

Ví dụ: "em chọn X, vì A và B quan trọng nhất ở đây, đổi lại C; nếu QPS vượt N thì chuyển sang Y". Luôn có ít nhất một phương án bị loại kèm lý do. Tránh tuyệt đối "không có nhược điểm", và nói rõ giả định để người phỏng vấn có thể đổi giả định và xem bạn điều chỉnh thế nào.
:::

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

---

Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
