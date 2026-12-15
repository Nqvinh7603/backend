---
title: "Microservices: khi nào nên tách, tìm ranh giới service và tách dần từ monolith"
description: "Lợi và hại của microservices, các thành phần bắt buộc và mở rộng, quy trình tìm ranh giới từ event storming tới bounded context, sáu nguyên tắc tách service, chạy song song bản cũ và mới, và quyền sở hữu dữ liệu."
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
```mermaid
flowchart LR
  E["Event storming"] --> SD["Subdomain"] --> BC["Bounded context"] --> S["Một context = một service"]
  S -.->|"tách theo bảng, theo tầng"| DM["Distributed monolith"]
```

- Microservices mua deploy độc lập và đội tự chủ, trả bằng vận hành, test khó, độ trễ mạng, dữ liệu lệch.
- Ranh giới: event storming → subdomain → bounded context; khởi đầu **một bounded context = một service**.
- Tách service lớn trước, chia nhỏ dần; những gì cần chung transaction để cùng service.
- Mỗi service sở hữu dữ liệu của mình; chạy song song cũ và mới sau gateway (strangler fig).
- Bẫy số 1: tách theo bảng hoặc tầng kỹ thuật ra "distributed monolith": deploy riêng nhưng không đổi được gì một mình.

**Đọc tiếp nếu:** mỗi tính năng của bạn phải sửa năm repo và deploy theo thứ tự.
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

## 1. Vấn đề

Team tách monolith theo bảng: `user-service`, `order-service`, `order-item-service`. Thêm một trường giảm giá phải deploy 4 service theo thứ tự; tạo một đơn qua 6 lần gọi đồng bộ.

## 2. Ý chính

Microservices giải bài toán **tổ chức** (nhiều đội cùng sửa một codebase) hơn là kỹ thuật.

| Lợi | Hại |
| --- | --- |
| Deploy độc lập, mỗi đội sở hữu một service | Vận hành: giám sát, debug xuyên service |
| Scale riêng phần nóng | Độ trễ mạng; chuỗi gọi 99,9% mỗi chặng còn ~99,7% |
| Cô lập lỗi (nếu thiết kế đúng) | Dữ liệu không nhất quán giữa các database |

| Kiến trúc | Dùng khi | Không dùng khi |
| --- | --- | --- |
| **Modular monolith** (module rõ, kiểm bằng ArchUnit) | mặc định; đội nhỏ, sản phẩm mới | nhiều đội giẫm chân nhau mỗi ngày |
| **Microservices** | ≥ 3–4 đội, nhịp scale/deploy khác hẳn, cần cô lập lỗi | chưa có CI/CD, tracing, người vận hành |

### 2.1 Tìm ranh giới thế nào?

Ranh giới đến từ **nghiệp vụ**, không từ bảng hay tầng kỹ thuật. **Event storming**: dân nghiệp vụ và kỹ sư dán sự kiện ("Đơn đã đặt", "Đã thanh toán") lên tường theo thời gian; cụm sự kiện lộ ra **subdomain**. **Bounded context** là ranh giới trong đó một mô hình và bộ từ vựng nhất quán: "Product" trong Catalog (mô tả, ảnh) khác Inventory (số lượng) và Pricing (giá).

### 2.2 Nguyên tắc tách

- **Cohesion cao, coupling thấp**: thứ hay đổi cùng nhau ở cùng service.
- **Lớn trước, nhỏ sau**: gộp hai service đã tách đắt hơn tách một service lớn.
- **Hạn chế transaction phân tán**: đơn và dòng đơn cùng service.
- **Ngoại vi trước** (Mail) để luyện quy trình; hoặc **gốc trước** (User) để mở đường, rủi ro cao hơn.
- **Chạy song song**: module cũ (API v1) và service mới (v2) sau gateway, chuyển dần traffic, quay lui được: **strangler fig**.
- **Mỗi service sở hữu dữ liệu**: service khác đọc qua API hoặc bản sao dựng từ event, không truy vấn thẳng bảng của nhau.

## 3. Áp dụng

Kubernetes có sẵn discovery và load balancing, nên thường không cần Eureka. Phần còn lại là routing chạy song song:

```yaml
# Spring Cloud Gateway: strangler fig cho module User
# Gateway 4.3+ (Spring Cloud 2025.0): prefix là spring.cloud.gateway.server.webflux.routes
spring.cloud.gateway.routes:
  - id: users-v2
    uri: http://user-service            # service mới, nhận dần traffic
    predicates: [Path=/api/v2/users/**]
  - id: users-v1
    uri: http://monolith                # module cũ, vẫn là nơi ghi lúc đầu
    predicates: [Path=/api/v1/users/**]
```

::::deep[Các bước chạy song song v1/v2]
1. Gateway route v1 vào monolith, v2 vào User service.
2. **Đồng bộ dữ liệu**: User service đọc bản sao từ CDC bảng `users`; monolith vẫn là nơi ghi.
3. **Shadow read**: gateway gửi bản sao request đọc sang v2, không trả kết quả cho client, chỉ log chênh lệch tới khi ~0.
4. **Chuyển đọc**: 1% → 10% → 100% sang v2 theo feature flag.
5. **Chuyển ghi**: User service thành nơi ghi, phát `UserUpdated`; monolith nghe event cho tới khi gỡ module cũ.
6. **Gỡ v1** khi log gateway cho thấy không còn ai gọi.

Mỗi bước quay lui được bằng một cờ cấu hình. Gọi đồng bộ dây chuyền cần timeout, circuit breaker, bulkhead ở mỗi lời gọi.
::::

## 4. Làm việc với AI

**Giao cho AI:** gom sự kiện từ ghi chú event storming thành bảng, viết rule ArchUnit, cấu hình gateway và CDC.

**Tự kiểm:**

- [ ] Ranh giới service theo nghiệp vụ, không theo bảng hay tầng.
- [ ] Không service nào đọc thẳng bảng của service khác.
- [ ] Không có thư viện "common" chứa entity dùng chung.
- [ ] Một tính năng thường chỉ chạm một service; deploy không cần thứ tự.

## 5. Bài tập

### Bài 1: Tách monolith mạng xã hội

Monolith có User, Post, Reaction, Comment, Feed, Mail, Search. Đội 25 người, 4 nhóm. Feed và Search tải cao. AI đề xuất "7 module thành 7 service ngay sprint này". Đề xuất thứ tự tách và ranh giới dữ liệu.

::::deep[Lời giải Bài 1]
- **Bước 0:** modular monolith, ArchUnit trong CI; dùng git log xem module nào hay đổi cùng nhau.
- **Bước 1, ngoại vi:** tách **Mail/Notification** (nghe `CommentCreated`, `UserFollowed`) để luyện pipeline, tracing, outbox.
- **Bước 2, gốc:** tách **User** với chạy song song v1/v2; module khác giữ bản sao nhỏ (tên, avatar) qua `UserUpdated`.
- **Bước 3, theo tải:** **Search** (nghe event Post) và **Feed**: nhịp scale khác hẳn, là read model dựng lại được từ event.
- **Giữ chung:** Post, Reaction, Comment thành **Content**: hay đổi cùng nhau, cùng nhóm.
- 7 service ngay là 4 nhóm vận hành 7 hệ thống và hầu như chắc chắn ra distributed monolith.
::::

### Bài 2: Nhận ra distributed monolith

Ba dấu hiệu: một tính năng deploy 4 service theo thứ tự; thư viện `shop-common` chứa `Order`, `User` entity; `report-service` đọc thẳng DB của `order-service`. Sửa từng cái thế nào?

::::deep[Lời giải Bài 2]
- **Deploy theo thứ tự:** các service đó hay đổi cùng nhau, nên gộp lại; hoặc đổi API theo kiểu tương thích ngược (thêm field, giữ field cũ) để deploy độc lập.
- **Entity dùng chung:** mỗi service tự định nghĩa mô hình của mình; chỉ chia sẻ hợp đồng (OpenAPI, schema event).
- **Đọc thẳng DB:** `report-service` nghe event và dựng read model riêng, hoặc gọi API.
::::

## Tóm tắt

- Microservices giải bài toán tổ chức; mặc định là modular monolith.
- Ranh giới theo nghiệp vụ: event storming → bounded context → service.
- Lớn trước, nhỏ sau; thứ cần chung transaction ở cùng service.
- Mỗi service sở hữu dữ liệu; tách dần bằng strangler fig.
- Tách theo bảng hay tầng ra distributed monolith.

Đọc tiếp: [Phần 2: Distributed transaction: 2PC, saga, outbox](/posts/distributed-transaction-saga-2pc-outbox).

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
