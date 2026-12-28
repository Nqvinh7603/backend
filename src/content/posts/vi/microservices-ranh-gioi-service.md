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
### Có nên dùng microservices
Microservices giải **bài toán tổ chức** (nhiều đội cùng sửa một codebase) nhiều hơn bài toán kỹ thuật. Đội nhỏ, sản phẩm mới thường nhanh hơn với **modular monolith**.

| Mua được | Phải trả |
| --- | --- |
| Deploy độc lập | vận hành, giám sát nhiều thứ |
| Mỗi đội sở hữu một service | test hợp đồng, môi trường tích hợp |
| Scale riêng phần nóng | độ trễ mạng, dữ liệu lệch |

### Các thành phần chính
Nhiều service thì cần cách tìm nhau, một cửa vào, chia tải và quan sát xuyên service. Kubernetes lo sẵn discovery và load balancing.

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

### Tìm ranh giới service
Ranh giới đến từ **nghiệp vụ**, không từ bảng hay tầng kỹ thuật. Điểm khởi đầu tốt: **một bounded context = một service**.

- Event storming lộ ra các subdomain
- Bounded Context Canvas: mục đích, ngôn ngữ, dữ liệu
- Context map: ai upstream, ai downstream
- "Product" ở Catalog, Inventory, Pricing là ba mô hình

### Tách dần từ monolith
Tách **service lớn trước, chia nhỏ sau**; thứ cần chung một transaction ở cùng service. Chạy song song bản cũ và mới sau gateway (**strangler fig**).

```mermaid
flowchart TD
  A["Modular monolith + ArchUnit"] --> B["Tách ngoại vi: Mail"]
  B --> C["Tách gốc: User, v1/v2 song song"]
  C --> D["Shadow read, so chênh lệch"]
  D --> E["Chuyển đọc 1% → 100%, rồi chuyển ghi"]
```

### Ai sở hữu dữ liệu
Mỗi service sở hữu database của mình; bên khác đọc qua **API** hoặc **bản sao từ event**, không truy vấn thẳng bảng của nhau.

| Cách đọc | Cái giá |
| --- | --- |
| Gọi API đồng bộ | service kia chết là mình lỗi |
| Bản sao từ event | dữ liệu trễ vài giây |
| CQRS read model | phải xử lý event trùng, lệch thứ tự |

### Ghi nhớ
- Gộp lại hai service đắt hơn tách một service lớn.
- Mỗi bước tách phải quay lui được bằng cờ cấu hình.
- Ba service 99,9% nối đồng bộ còn khoảng 99,7%.
- Không đặt logic nghiệp vụ trong gateway.
### Điểm phỏng vấn
- Xác định ranh giới thế nào? → Event storming, bounded context, context map.
- Vì sao không dùng chung database? → Schema thành hợp đồng ngầm, mất deploy độc lập.
- Màn hình cần 4 service? → Dựng CQRS read model nghe event.
### Lỗi thường gặp
- Tách theo bảng hoặc theo tầng kỹ thuật.
- Distributed monolith: một tính năng phải deploy 4 service theo thứ tự.
- Thư viện "common" chứa entity dùng chung giữa các service.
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

Họ đã nhận đủ cái khó của hệ thống phân tán. Thứ họ tách ra để được, là deploy một phần mà không phải hỏi ai, thì không có. Người ta gọi kết quả này là distributed monolith.

## Đếm số đội trước đã

Cái lợi lớn nhất của microservices là mỗi đội deploy phần của mình khi mình muốn. Chỉ có một đội thì chẳng có ai để chờ. Còn cái giá thì đến ngay: lần một lỗi phải đi qua nhiều service, gọi hàm thành gọi mạng, dữ liệu hai bên có lúc lệch nhau. Ba service đạt 99,9% mà nối đồng bộ với nhau thì cả chuỗi chỉ còn khoảng 99,7%.

Vì vậy mình bắt đầu bằng một monolith chia module, có ArchUnit trong CI chặn module này thò tay vào ruột module kia. Khi có ba, bốn đội vướng nhau mỗi ngày, hoặc một phần cần scale hay deploy theo nhịp khác hẳn phần còn lại, thì tách. Lúc đó cũng cần có sẵn CI/CD, tracing và người trực.

## Đường cắt nằm ở chữ "product"

Hỏi người làm catalog thì "product" là mô tả với ảnh. Hỏi kho, nó là số lượng. Hỏi bên định giá, nó là một mức giá. Vùng mà một từ giữ đúng một nghĩa gọi là bounded context, và mỗi context một service là điểm khởi đầu tốt. Muốn thấy các vùng đó, cho dân nghiệp vụ và kỹ sư cùng dán sự kiện ("Đơn đã đặt", "Đã thanh toán") lên tường theo thời gian rồi nhìn xem chúng tụ thành cụm nào. Buổi đó gọi là event storming.

Có đường cắt nháp rồi thì thử nó. Mở `git log` xem những gì hay đổi cùng nhau có đang nằm cùng một bên không. Rồi tìm thao tác nào phải trọn vẹn trong một transaction: đơn hàng và dòng đơn hàng chắc chắn là vậy, nên chúng ở chung. Còn phân vân thì để to. Chẻ một service lớn về sau rẻ hơn gộp lại hai service đã tách.

Cắt service thì cắt luôn dữ liệu. Nếu `report-service` đọc thẳng bảng của `order-service`, một hôm bên kia đổi tên cột là báo cáo chết. Cho nó gọi API, hoặc nghe event rồi giữ một bản sao và chấp nhận trễ vài giây.

## Tách Mail trước, rồi mới tới User

Phần đầu tiên nên là thứ ở ngoài rìa, như gửi mail. Hỏng cũng ít đau, mà cả đội tập được pipeline, tracing và cách trực. Phần gốc như User mở đường cho nhiều thứ phía sau nhưng rủi ro hơn, nên đừng chuyển nó trong một đêm. Đặt gateway đứng trước cả hai bản:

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
3. Hết khác thì chuyển đọc sang v2: 1%, 10%, rồi 100%.
4. Chuyển ghi. User service phát `UserUpdated`, monolith nghe để dữ liệu của nó không cũ đi.
5. Log gateway cho thấy không còn ai gọi v1 thì gỡ module cũ.

Mỗi bước lui lại được bằng một cờ cấu hình, và đó là lý do chính để chịu khó đi chậm. Service chạy trên Kubernetes thì nó lo sẵn việc tìm địa chỉ và chia tải, khỏi dựng Eureka. Còn timeout và circuit breaker cho từng lời gọi thì bạn phải tự đặt.

Sẽ tới lúc một thao tác buộc phải chạm hai service. [Phần 2](https://steelreed.com/posts/distributed-transaction-saga-2pc-outbox/) nói về chuyện đó.

## Bài tập

### Bài 1: Tách monolith mạng xã hội

Monolith có User, Post, Reaction, Comment, Feed, Mail, Search. 25 người, 4 nhóm. Feed và Search tải cao. AI đề xuất "7 module thành 7 service ngay sprint này". Bạn tách theo thứ tự nào, và dữ liệu chia ra sao?

::::deep[Lời giải Bài 1]
Trước hết chia module trong monolith, có ArchUnit trong CI, và xem `git log` coi module nào hay đổi cùng nhau.

Tách Mail/Notification đầu tiên. Nó chỉ nghe `CommentCreated`, `UserFollowed`, và là chỗ tốt để tập pipeline, tracing, outbox. Tiếp theo là User, chạy song song v1 và v2; module khác giữ một bản sao nhỏ gồm tên và avatar, cập nhật qua `UserUpdated`.

Sau đó tới Search và Feed. Chúng cần scale khác hẳn phần còn lại, và dữ liệu của chúng dựng lại được từ event.

Post, Reaction, Comment thì để chung thành Content, vì hay đổi cùng nhau và cùng một nhóm làm. Tách cả 7 ngay thì 4 nhóm phải nuôi 7 hệ thống, và gần như chắc chắn ra distributed monolith.
::::

### Bài 2: Nhận ra distributed monolith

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
