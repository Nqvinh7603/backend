---
title: "Microservices: khi nào nên tách, tìm ranh giới service và tách dần từ monolith"
description: "Thêm một trường giảm giá phải deploy bốn service theo thứ tự, tạo một đơn đi qua sáu lần gọi mạng. Khi nào nên tách khỏi monolith, cắt ở đâu, và chuyển dần sang service mới sao cho lúc nào cũng quay lại được."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: system-design
tags: [microservices, bounded-context, service-discovery, api-gateway, strangler-fig]
---

> Cụm bài **Microservices trong system design**: **1. Ranh giới service** · [2. Distributed transaction: 2PC, saga, outbox](/posts/distributed-transaction-saga-2pc-outbox)

:::summary
Microservices đáng làm khi nhiều đội giẫm chân nhau trong một codebase, còn đội nhỏ thì một monolith chia module rõ ràng sẽ nhanh hơn. Cắt theo nghiệp vụ, đừng cắt theo bảng. Tách từng phần một, cho bản cũ và bản mới chạy song song sau gateway để có đường lui.
:::

::::sheet
### Khi nào nên dùng microservices
Microservices chủ yếu giải bài toán tổ chức, khi nhiều đội cùng sửa một codebase. Đội nhỏ làm sản phẩm mới thường nhanh hơn với **modular monolith**.

| Lợi ích | Chi phí |
| --- | --- |
| Deploy độc lập | vận hành, giám sát nhiều service |
| Mỗi đội sở hữu một service | contract test, môi trường tích hợp |
| Scale riêng phần tải cao | độ trễ mạng, dữ liệu có lúc lệch |

### API gateway, load balancer và service discovery
Khi có nhiều service, bạn cần cách tìm địa chỉ, một cổng vào chung, chia tải và tracing. Kubernetes lo sẵn service discovery và load balancing.

```mermaid
flowchart TD
  C["Client"] --> GW["API Gateway"]
  GW --> LB["Load balancer"]
  LB --> O["Order x2"]
  GW --> U["User service"]
  O -.->|đăng ký| SD["Service discovery"]
  O --> DB1[("Order DB")]
  U --> DB2[("User DB")]
```

### Tìm ranh giới service bằng bounded context
Ranh giới service đi theo nghiệp vụ, đừng cắt theo bảng hay tầng kỹ thuật. Điểm khởi đầu tốt là mỗi **bounded context** một service.

- Event storming giúp thấy các subdomain.
- Bounded Context Canvas ghi mục đích, thuật ngữ và dữ liệu.
- Context map cho biết ai upstream, ai downstream.
- "Product" ở Catalog, Inventory và Pricing là ba mô hình.

### Tách dần monolith bằng strangler fig
Tách thành service lớn trước rồi mới chia nhỏ, và giữ những gì cần chung một transaction trong cùng service. Với **strangler fig**, bản cũ và mới chạy song song sau gateway.

```mermaid
flowchart TD
  A["Modular monolith + ArchUnit"] --> B["Tách ngoại vi: Mail"]
  B --> C["Tách gốc: User, v1/v2 song song"]
  C --> D["Shadow read, so chênh lệch"]
  D --> E["Chuyển đọc 1% → 100%, rồi chuyển ghi"]
```

### Mỗi service có database riêng
Chỉ service sở hữu mới được truy vấn database của nó. Service khác đọc qua API hoặc giữ một bản sao dựng từ event.

| Cách đọc | Nhược điểm |
| --- | --- |
| Gọi API đồng bộ | service kia chết thì mình cũng lỗi |
| Bản sao từ event | dữ liệu trễ vài giây |
| CQRS read model | phải xử lý event trùng, lệch thứ tự |

### Ghi nhớ
- Gộp lại hai service đắt hơn tách một service lớn.
- Mỗi bước tách phải quay lui được bằng cờ cấu hình.
- Ba service 99,9% gọi nối tiếp đồng bộ còn khoảng 99,7%.
- Không đặt logic nghiệp vụ trong gateway.
### Điểm phỏng vấn
- Xác định ranh giới thế nào? → Dùng event storming, bounded context và context map.
- Vì sao không dùng chung database? → Đổi schema làm hỏng service khác, mất deploy độc lập.
- Màn hình cần dữ liệu của 4 service? → Dựng CQRS read model cập nhật từ event.
### Lỗi thường gặp
- Tách service theo bảng hoặc theo tầng kỹ thuật.
- Một tính năng phải deploy 4 service theo thứ tự, tức là distributed monolith.
- Dùng thư viện "common" chứa entity chung cho các service.
::::

::::lab
**Nhiệm vụ:** Tách nạp tiền ra `payment-service` có database riêng (Phase 3), chỉ cộng tiền qua API của wallet; đo chuỗi gọi đồng bộ khi wallet chậm hoặc chết.

**Tự viết:** `TopUpService`, `WalletClient` có timeout, API cộng tiền idempotent · **Được nhờ agent:** pom, Flyway, compose, ngân hàng giả, script đo.

1. Tạo `payment-service`, database `payment`, bảng `top_up`; `POST /top-ups` ghi PENDING, gọi ngân hàng giả rồi wallet.
2. Thêm vào wallet `PUT /internal/top-up-credits/{topUpId}`, cộng đúng một lần nhờ bảng `top_up_credit` và `ON CONFLICT`.
3. Cho ngân hàng giả gửi IPN trễ 5 giây, hai lần; IPN gặp PENDING thì gọi lại wallet.
4. Làm wallet chậm 3 giây, bắn 20 top-up đồng thời: không timeout, rồi read timeout 1 giây.
5. Bỏ độ chậm, đợi IPN, so số dòng `top_up_credit` với số top-up; tắt wallet, bắn lại.

### Kết quả phải thấy
```text
wallet ok                  201x20  min 0.10s max 0.51s
wallet slow, no timeout    201x20  min 3.21s max 6.42s
wallet slow, timeout 1s    504x20  min 1.07s max 1.13s
right after: PENDING x20
after IPNs:  COMPLETED x63
wallet credits = 63, top-ups = 63
wallet said ALREADY_CREDITED = 21
wallet down                503x20  min 0.01s max 0.03s
```

### Thử phá
Cho `payment-service` đọc thẳng bảng `account` của wallet lấy tên chủ ví. Wallet đổi cột `owner` thành `owner_name`: API của wallet vẫn chạy, top-up trả `500 column "owner" does not exist`.

### Agent hỏi lại bạn
- Trả 504 mà tiền vẫn được cộng: vì sao, ai hoàn tất?
- Không timeout: 10 request mất 3 giây, 10 mất 6 giây. Vì sao?
- Wallet chết, IPN cũng lỗi: ai thử lại top-up PENDING?
::::

Một team tách monolith theo bảng, vì bảng thì có sẵn: `user-service`, `order-service`, `order-item-service`. Vài tháng sau cần thêm một trường giảm giá cho đơn hàng. Bốn service phải sửa, và phải deploy đúng thứ tự. Tạo một đơn đi qua 6 lần gọi đồng bộ, một chặng chậm là cả đơn chậm.

Team đó phải chịu mọi cái khó của hệ thống phân tán, trong khi mục đích ban đầu là deploy độc lập từng phần thì không đạt được. Kết quả này gọi là distributed monolith.

## Khi nào nên tách monolith thành microservices

Cái lợi lớn nhất của microservices là mỗi đội deploy phần của mình khi mình muốn. Nếu chỉ có một đội thì lợi ích này gần như không có, vì không phải chờ đội nào khác. Chi phí thì có ngay: tìm một lỗi phải đi qua nhiều service, lời gọi hàm thành lời gọi mạng, dữ liệu giữa các service có lúc lệch nhau. Ba service đạt 99,9% mà nối đồng bộ với nhau thì cả chuỗi chỉ còn khoảng 99,7%.

Vì vậy mình bắt đầu bằng một monolith chia module, có ArchUnit trong CI chặn module này gọi vào class nội bộ của module kia. Khi có ba, bốn đội phải chờ nhau mỗi ngày, hoặc một phần cần scale hay deploy theo nhịp khác hẳn phần còn lại, thì tách. Lúc đó cũng cần có sẵn CI/CD, tracing và người trực.

## Tìm ranh giới service bằng bounded context và event storming

Cùng một từ "product", bộ phận catalog hiểu là mô tả và ảnh, kho hiểu là số lượng tồn, bên định giá hiểu là một mức giá. Phạm vi mà trong đó một từ chỉ có một nghĩa gọi là bounded context, và mỗi context một service là điểm khởi đầu tốt. Muốn tìm các bounded context, cho người làm nghiệp vụ và kỹ sư cùng dán sự kiện ("Đơn đã đặt", "Đã thanh toán") lên tường theo thứ tự thời gian, rồi xem những sự kiện nào nằm thành một nhóm. Buổi đó gọi là event storming.

Có bản nháp ranh giới rồi thì kiểm tra lại. Mở `git log` xem những phần hay đổi cùng nhau có nằm trong cùng một service không. Rồi tìm những thao tác phải trọn vẹn trong một transaction. Đơn hàng và dòng đơn hàng chắc chắn thuộc loại này nên phải ở cùng một service. Nếu còn phân vân thì giữ service lớn, vì chia nhỏ nó về sau rẻ hơn gộp lại hai service đã tách.

Khi tách service, bạn tách luôn dữ liệu. Nếu `report-service` đọc thẳng bảng của `order-service`, chỉ cần bên kia đổi tên một cột là báo cáo lỗi. Hãy cho nó gọi API, hoặc nghe event rồi giữ một bản sao và chấp nhận trễ vài giây.

## Tách dần monolith bằng strangler fig và API gateway

Phần tách đầu tiên nên là phần ít module khác phụ thuộc vào, như gửi mail. Nó có lỗi thì ảnh hưởng cũng nhỏ, mà cả đội tập được pipeline, tracing và cách trực. Phần cốt lõi như User thì nhiều module cần tới và rủi ro hơn, nên hãy chuyển từng bước. Đặt gateway đứng trước cả hai bản:

```yaml
# Spring Cloud Gateway: strangler fig cho module User
# Prefix này có từ Gateway 4.3; bản cũ hơn viết spring.cloud.gateway.routes
spring.cloud.gateway.server.webflux.routes:
  - id: users-v2
    uri: http://user-service            # service mới, nhận dần traffic
    predicates: [Path=/api/v2/users/**]
  - id: users-v1
    uri: http://monolith                # module cũ, vẫn là nơi ghi lúc đầu
    predicates: [Path=/api/v1/users/**]
```

Kiểu thay dần này tên là strangler fig. Với User, nó đi qua mấy bước:

1. User service nhận bản sao bảng `users` qua CDC. Monolith vẫn là nơi ghi.
2. Gateway gửi thêm một bản của request đọc sang v2, bỏ câu trả lời, chỉ ghi lại chỗ khác nhau (shadow read).
3. Khi hai bản trả lời giống nhau thì chuyển đọc sang v2: 1%, 10%, rồi 100%.
4. Chuyển ghi. User service phát `UserUpdated`, monolith nghe để cập nhật dữ liệu của nó.
5. Log gateway cho thấy không còn ai gọi v1 thì gỡ module cũ.

Mỗi bước đều quay lui được bằng một cờ cấu hình, và đó là lý do chính để làm từng bước dù mất nhiều thời gian hơn. Service chạy trên Kubernetes thì nó lo sẵn việc tìm địa chỉ và chia tải, khỏi dựng Eureka. Còn timeout và circuit breaker cho từng lời gọi thì bạn phải tự đặt.

Khi một thao tác phải ghi dữ liệu ở hai service, bạn gặp bài toán distributed transaction. [Phần 2](https://steelreed.com/posts/distributed-transaction-saga-2pc-outbox/) nói về cách xử lý.

## Bài tập

### Bài 1: Chọn thứ tự tách monolith mạng xã hội

Monolith có User, Post, Reaction, Comment, Feed, Mail, Search. 25 người, 4 nhóm. Feed và Search tải cao. AI đề xuất "7 module thành 7 service ngay sprint này". Bạn tách theo thứ tự nào, và dữ liệu chia ra sao?

::::deep[Lời giải Bài 1]
Trước hết chia module trong monolith, có ArchUnit trong CI, và xem `git log` coi module nào hay đổi cùng nhau.

Tách Mail/Notification đầu tiên. Nó chỉ nghe `CommentCreated`, `UserFollowed`, và là chỗ tốt để tập pipeline, tracing, outbox. Tiếp theo là User, chạy song song v1 và v2; module khác giữ một bản sao nhỏ gồm tên và avatar, cập nhật qua `UserUpdated`.

Sau đó tới Search và Feed. Chúng cần scale khác hẳn phần còn lại, và dữ liệu của chúng dựng lại được từ event.

Post, Reaction, Comment thì để chung thành Content, vì hay đổi cùng nhau và cùng một nhóm làm. Tách cả 7 ngay thì 4 nhóm phải vận hành 7 hệ thống, và gần như chắc chắn ra distributed monolith.
::::

### Bài 2: Sửa ba dấu hiệu của distributed monolith

Một hệ thống có ba dấu hiệu: mỗi tính năng phải deploy 4 service theo thứ tự; thư viện `shop-common` chứa entity `Order` và `User`; `report-service` đọc thẳng database của `order-service`. Sửa từng cái thế nào?

::::deep[Lời giải Bài 2]
Phải deploy theo thứ tự nghĩa là các service đó hay đổi cùng nhau. Gộp chúng lại, hoặc đổi API theo kiểu tương thích ngược (thêm field mới, giữ field cũ) để bên nào deploy trước cũng được.

Entity dùng chung thì bỏ. Mỗi service tự định nghĩa model của mình, chỉ chia sẻ hợp đồng như OpenAPI và schema của event.

`report-service` thì cho nghe event và dựng bảng đọc riêng, hoặc gọi API.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| bounded context | /ˈbaʊn.dɪd ˈkɑːn.tekst/ | ngữ cảnh có ranh giới | "A good starting point is one bounded context per service." |
| event storming | /ɪˈvent ˈstɔːr.mɪŋ/ | buổi dán sự kiện nghiệp vụ | "Event storming surfaced three subdomains we had lumped together." |
| context map | /ˈkɑːn.tekst mæp/ | bản đồ quan hệ giữa context | "The context map shows Billing as downstream of Orders." |
| cohesion | /koʊˈhiː.ʒən/ | độ gắn kết | "High cohesion means things that change together live together." |
| coupling | /ˈkʌp.lɪŋ/ | độ phụ thuộc | "Shared tables create hidden coupling between teams." |
| strangler fig | /ˈstræŋ.ɡlɚ fɪɡ/ | mẫu thay dần hệ cũ | "We used the strangler fig pattern behind the gateway." |
| service discovery | /ˈsɝː.vɪs dɪˈskʌv.ɚ.i/ | tìm địa chỉ service | "Kubernetes gives us service discovery through DNS." |
| distributed monolith | /dɪˈstrɪb.juː.t̬ɪd ˈmɑː.nə.lɪθ/ | monolith phân tán | "If every release needs four services, it's a distributed monolith." |
| read model | /riːd ˈmɑː.dəl/ | mô hình chỉ để đọc | "The order history screen reads from a dedicated read model." |
| shadow traffic | /ˈʃæd.oʊ ˈtræf.ɪk/ | traffic sao chép để thử | "Shadow traffic let us compare v1 and v2 responses safely." |
