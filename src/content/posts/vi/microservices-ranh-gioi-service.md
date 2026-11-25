---
title: "Microservices: khi nào nên tách, tìm ranh giới service và tách dần từ monolith"
description: "Lợi và hại của microservices, các thành phần bắt buộc và mở rộng, quy trình tìm ranh giới từ event storming tới bounded context, sáu nguyên tắc tách service, chạy song song bản cũ và mới, và quyền sở hữu dữ liệu."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: system-design
tags: [microservices, bounded-context, service-discovery, api-gateway, strangler-fig]
---

> Cụm bài **Microservices trong system design**: **1. Ranh giới service** · [2. Distributed transaction: 2PC, saga, outbox](/posts/distributed-transaction-saga-2pc-outbox)

Chia sai ranh giới là lỗi đắt nhất của microservices: service gọi nhau liên tục, mỗi tính năng sửa năm repo, transaction trải qua nhiều database. Bài này đi từ "có nên tách không" tới cách tìm ranh giới và tách dần từ monolith mà không hỏng việc deploy hằng ngày. DDD chiến thuật (aggregate, package) ở bài [DDD và cấu trúc package](/posts/ddd-va-cau-truc-package).

:::summary
- Microservices mua deploy độc lập và đội tự chủ, trả bằng vận hành, test khó, độ trễ mạng, dữ liệu lệch.
- Thành phần chính: service discovery, API gateway, load balancer; Kubernetes lo phần lớn.
- Ranh giới: event storming → subdomain → bounded context; khởi đầu **một bounded context = một service**.
- Tách service lớn trước, chia nhỏ dần; những gì cần chung transaction để cùng service.
- Tách ngoại vi trước (ít rủi ro) hoặc gốc trước; chạy song song cũ và mới sau API v1/v2.
- Bẫy số 1: tách theo bảng hoặc tầng kỹ thuật ra "distributed monolith": deploy riêng nhưng không đổi được gì một mình.

**Hình dung:** monolith như một căn nhà lớn, microservices như dãy nhà phố. Mỗi nhà tự sửa được, nhưng xây tường ngang giữa phòng khách thì ngày nào cũng phải ra đường để sang phòng bên.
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

## 1. Có nên dùng microservices không

**Ý chính:** microservices giải bài toán tổ chức (nhiều đội cùng sửa một codebase) hơn là kỹ thuật; đội nhỏ, sản phẩm mới thường nhanh hơn với modular monolith.

| Lợi | Hại |
| --- | --- |
| Deploy độc lập | Vận hành: giám sát, debug xuyên service, chi phí hạ tầng |
| Mỗi đội sở hữu một service | Test: cần contract test, môi trường tích hợp |
| Scale riêng phần nóng | Độ trễ: gọi qua mạng thay vì gọi hàm |
| Chọn công nghệ hợp từng bài toán | Dữ liệu không nhất quán giữa các database |
| Cô lập lỗi (nếu thiết kế đúng) | |

:::tradeoff[Modular monolith hay microservices]{level=senior}
| | Modular monolith | Microservices |
| --- | --- | --- |
| Là gì | Một deploy, module có ranh giới rõ (kiểm tra bằng ArchUnit) | Nhiều deploy |
| Đáng khi | Mặc định: transaction, join, refactor đều dễ | ≥ 3–4 đội giẫm chân nhau, nhịp scale/deploy khác hẳn, cần cô lập lỗi/bảo mật |

Lộ trình an toàn: modular monolith trước; ranh giới module đúng thì tách service chỉ là chuyển chỗ chạy.
:::

::::deep[Lợi, hại và modular monolith chi tiết]
- Deploy độc lập: đổi một service không phải deploy cả hệ. Khớp tổ chức: mỗi đội một service, giảm phối hợp. Cô lập lỗi: một service chết không kéo cả hệ.
- Modular monolith: package riêng, chỉ gọi qua interface.
::::

## 2. Các thành phần của một hệ microservices

**Ý chính:** nhiều service thì cần cách tìm nhau, một cửa vào, chia tải và quan sát xuyên service; thiếu chúng thì chỉ là nhiều vấn đề hơn.

```mermaid
flowchart TD
  C[Client] --> GW[API Gateway]
  GW --> LB[Load balancer]
  LB --> S1a[Order #1]
  LB --> S1b[Order #2]
  GW --> S2[User service]
  S1a -. đăng ký, heartbeat .-> SD[Service discovery]
  S2 -. đăng ký, heartbeat .-> SD
  S1a --> DB1[(Order DB)]
  S2 --> DB2[(User DB)]
  S1a -->|event| MB[[Message broker]]
```

| Thành phần | Làm gì | Ví dụ |
| --- | --- | --- |
| **API gateway** | Một cửa vào: xác thực, rate limit, định tuyến theo phiên bản | Spring Cloud Gateway, Kong, Envoy |
| **Service discovery** | Service đăng ký, gửi heartbeat; bên gọi hỏi "order ở đâu" | Eureka (client-side), Kubernetes Service (server-side) |
| **Load balancer** | Chia request, bỏ instance không khoẻ | |
| **Mở rộng** | Broker, log/metric, tracing, config/secret, service mesh | Vault, Istio, Linkerd |

Kubernetes có sẵn discovery (DNS), load balancing (Service) và một phần gateway (Ingress/Gateway API), nên trên K8s thường không cần Eureka.

:::pitfall[Gọi đồng bộ dây chuyền làm sụp cả hệ]{level=mid}
Gateway → A → B → C, mỗi service 99,9% thì chuỗi còn ~99,7%, độ trễ cộng dồn, một service chậm giữ thread của mọi service phía trước. Đặt timeout, circuit breaker, bulkhead ở mỗi lời gọi ([timeout, retry và circuit breaker](/posts/timeout-retry-va-circuit-breaker)); bước không cần trả lời ngay chuyển sang event.
:::

::::deep[Discovery client-side, server-side và phần mở rộng]
- API gateway còn gộp response.
- **Client-side** discovery: Eureka + Spring Cloud LoadBalancer, client tự chọn instance. **Server-side**: Kubernetes Service, gọi một DNS name, kube-proxy chia tải.
- Mở rộng: message broker (giao tiếp bất đồng bộ), hệ log/metric, tracing ([distributed tracing với OpenTelemetry](/posts/distributed-tracing-opentelemetry)), quản lý config và secret (Vault, Kubernetes Secret), service mesh (Istio, Linkerd: mTLS, retry, timeout ở sidecar thay vì trong code).
- Chuỗi đồng bộ dùng 99,9% uptime mỗi service.
::::

## 3. Tìm ranh giới service

**Ý chính:** ranh giới đến từ nghiệp vụ, không từ bảng hay tầng kỹ thuật.

| # | Bước | Ra gì |
| --- | --- | --- |
| 1 | **Event storming + domain storytelling** | Cụm sự kiện ("Đơn đã đặt", "Đã thanh toán") lộ ra **subdomain** |
| 2 | **Bounded Context Canvas** | Mục đích, ngôn ngữ, dữ liệu sở hữu, lệnh vào, sự kiện ra |
| 3 | **Context map** | Quan hệ upstream/downstream và cách giao tiếp |
| 4 | **Một bounded context = một service** | Điểm khởi đầu; context quá lớn thì tách tiếp |

Bounded context là ranh giới trong đó một mô hình và bộ từ vựng nhất quán: "Product" trong Catalog (mô tả, ảnh) khác Inventory (số lượng, kho) và Pricing (giá, khuyến mãi).

::::deep[Chi tiết từng bước tìm ranh giới]
1. Event storming: dân nghiệp vụ và kỹ sư dán sự kiện ("Đơn đã đặt", "Đã thanh toán", "Đã giao") lên tường theo thời gian, rồi kể lại câu chuyện của người dùng.
2. Canvas: ngôn ngữ nghĩa là một từ chỉ có một nghĩa trong context; ghi cả phụ thuộc.
3. Context map: customer–supplier, conformist, anti-corruption layer; giao tiếp bằng API đồng bộ hoặc event.
4. Context quá lớn: nhiều đội, phần tải khác hẳn.

Quy trình: khám phá subdomain, định nghĩa bounded context, vẽ quan hệ, rồi mỗi context thành một service. Ví dụ Product: ba context, ba mô hình, có thể ba service.
::::

## 4. Sáu nguyên tắc tách service

**Ý chính:** mỗi thay đổi nghiệp vụ thường chỉ chạm một service, ít transaction xuyên service, việc tách không làm gián đoạn phát hành.

| # | Nguyên tắc | Ví dụ |
| --- | --- | --- |
| 1 | **Cohesion cao, coupling thấp** | Order và Finance tách vì ít đổi cùng nhau |
| 2 | **Lớn trước, nhỏ sau** | Bắt đầu "Commerce"; gộp lại đắt hơn tách |
| 3 | **Hạn chế transaction phân tán** | Đơn và dòng đơn cùng service ([distributed transaction](/posts/distributed-transaction-saga-2pc-outbox)) |
| 4 | **Ngoại vi trước** | Mail ra khỏi monolith (User, Post, Mail) |
| 5 | **Hoặc gốc trước** | User, thứ Post, Reaction đều gọi |
| 6 | **Chạy song song** | Module User (API v1) và User service (API v2) sau gateway: **strangler fig** |

:::tradeoff[Tách ngoại vi trước hay tách gốc trước]{level=senior}
- **Ngoại vi trước** (Mail, Notification, Report): rủi ro thấp, kết quả nhanh, hợp khi đội chưa quen; nhưng không gỡ phần lõi đang nghẽn.
- **Gốc trước** (User, Catalog): mở đường cho mọi lần tách sau; nhưng rủi ro cao, phải có chạy song song và quay lui.
- Thường làm cả hai: một service ngoại vi để luyện quy trình, rồi tách gốc.
:::

::::deep[Chạy song song v1/v2 chi tiết: shadow traffic và so kết quả]
Lý do từng nguyên tắc:
- Cohesion: thứ hay đổi cùng nhau ở cùng service. Lớn trước: tách tiếp khi thấy rõ đường nứt; gộp lại hai service đã tách đắt hơn nhiều so với tách một service lớn.
- Transaction: những gì phải đúng cùng lúc trong một transaction ở cùng service; hai service tương tác nhưng không cần transaction chung là ranh giới tốt.
- Ngoại vi: ít phụ thuộc, hỏng thì ít ảnh hưởng, đội học được cách vận hành service mới. Gốc: về sau tách Post, Reaction chỉ là gọi một service đã ổn định, không phải gỡ phụ thuộc vòng. Gốc trước giảm coupling sớm, rủi ro cao vì mọi thứ phụ thuộc vào nó.
- Chạy song song: chuyển dần traffic sang v2, so kết quả, lỗi thì quay về v1; service mới "bóp nghẹt" dần phần cũ.

1. Gateway định tuyến `/api/v1/users/**` vào monolith, `/api/v2/users/**` vào User service.
2. **Đồng bộ dữ liệu**: lúc đầu User service đọc từ bản sao dữ liệu của monolith (CDC từ bảng `users`), monolith vẫn là nơi ghi.
3. **Shadow read**: gateway gửi bản sao request đọc sang v2, không trả kết quả v2 cho client, chỉ log chênh lệch. Sửa tới khi chênh lệch ~0.
4. **Chuyển đọc**: 1% → 10% → 100% traffic đọc sang v2 (feature flag theo user).
5. **Chuyển ghi**: User service thành nơi ghi, phát event `UserUpdated`; monolith nhận event để cập nhật bản sao của nó cho tới khi gỡ hẳn module cũ.
6. **Gỡ v1** khi không còn ai gọi (đo bằng log gateway).

Mỗi bước đều quay lui được bằng một cờ cấu hình. Đây là lý do "dual run" quan trọng hơn chuyện code service mới nhanh.
::::

## 5. Quyền sở hữu dữ liệu

**Ý chính:** mỗi service sở hữu dữ liệu của mình (database per service); service khác đọc qua API hoặc bản sao từ event, không truy vấn thẳng bảng của nhau.

Chung database thì đổi một cột phải phối hợp nhiều đội, không deploy độc lập được nữa.

| Cách đọc dữ liệu service khác | Khi nào | Cái giá |
| --- | --- | --- |
| Gọi API đồng bộ | Cần dữ liệu mới nhất, ít gọi | Service kia chết thì mình lỗi |
| Bản sao từ event (event-carried state transfer) | Đọc nhiều, chấp nhận trễ vài giây | Dữ liệu cũ, event trùng/lệch thứ tự |
| Replicated cache | Dữ liệu tham chiếu nhỏ, ít đổi | Như trên, cộng phụ thuộc lúc khởi động |

Màn hình gộp nhiều service ("đơn hàng của tôi") dùng **CQRS read model**: một service nghe event, dựng bảng đọc đã join sẵn; ghi vẫn qua service sở hữu.

:::pitfall[Distributed monolith]{level=senior}
Dấu hiệu: một tính năng phải deploy 4 service theo thứ tự; service đọc thẳng bảng của nhau; một request qua 6 lần gọi đồng bộ; thư viện "common" chứa entity chung. Sửa: gộp các service hay đổi cùng nhau, chuyển giao tiếp sang event.
:::

::::deep[Schema chung và read model]
- Chung một database thì mọi service phụ thuộc schema của nhau. Gọi API đồng bộ là coupling lúc chạy.
- Ví dụ read model: "đơn hàng của tôi" có tên sản phẩm, trạng thái giao hàng; service dựng read model nghe event của các bên và dựng bảng đọc riêng.
- Distributed monolith cho bạn mọi cái giá của microservices mà không có lợi ích.
::::

## Bài tập

### Bài 1: Tách monolith mạng xã hội

**Đề:** một monolith Spring Boot có các module User, Post, Reaction, Comment, Feed, Mail, Search. Đội 25 người, 4 nhóm. Feed và Search tải cao, Post và Reaction ghi nhiều. Đề xuất thứ tự tách, ranh giới dữ liệu, và cách chạy song song.

::::deep[Lời giải Bài 1]
- **Bước 0**: làm modular monolith: mỗi module một package, cấm gọi chéo trừ qua interface, ArchUnit trong CI. Đo xem module nào hay đổi cùng nhau (git log) để biết ranh giới thật.
- **Bước 1, ngoại vi**: tách **Mail/Notification** (nghe event `CommentCreated`, `UserFollowed`). Luyện pipeline deploy, tracing, outbox.
- **Bước 2, gốc**: tách **User/Identity** với chạy song song v1/v2. Các module khác giữ `user_id` và một bản sao nhỏ (tên, avatar) cập nhật qua event `UserUpdated`.
- **Bước 3, theo tải**: tách **Search** (Elasticsearch, nghe event Post) và **Feed** (fan-out, Redis). Hai thứ này có nhịp scale khác hẳn phần còn lại.
- **Giữ chung**: Post, Reaction, Comment thành một service **Content** lúc đầu: chúng hay đổi cùng nhau, cùng nhóm, bộ đếm reaction gắn với post. Tách tiếp khi có lý do rõ.
- **Dữ liệu**: mỗi service một schema/DB. Feed và Search là read model, dựng lại được từ event.
- **Đội**: Identity + Notification (1 nhóm), Content (1), Feed (1), Search + nền tảng (1), khớp với ranh giới service.
::::

## Ghi nhớ

- [ ] Nói được lợi và hại của microservices, khi nào modular monolith tốt hơn.
- [ ] Kể được các thành phần chính, mở rộng, và cái gì Kubernetes đã lo.
- [ ] Mô tả quy trình từ event storming tới bounded context và service.
- [ ] Giải thích sáu nguyên tắc tách và mẫu chạy song song v1/v2.
- [ ] Nhận ra dấu hiệu distributed monolith.
- [ ] Biết ba cách đọc dữ liệu của service khác và cái giá của từng cách.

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
