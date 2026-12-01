---
title: "Monolith và microservices khác nhau thế nào, khi nào nên tách?"
level: junior
access: free
order: 110
subtopic: boundaries
tags: [microservices, monolith, architecture]
posts: [microservices-ranh-gioi-service]
related: [microservice-boundaries-database-per-service, strangler-fig-monolith-migration, sync-vs-async-service-communication]
quiz:
  question: "Startup 5 dev, một sản phẩm, tải thấp, muốn tách microservices vì nghe hiện đại hơn. Lời khuyên hợp lý nhất?"
  options:
    - "Tách ngay từ đầu, vì để sau mới tách sẽ khó hơn nhiều"
    - "Tách theo tầng kỹ thuật: một service controller, một service DB"
    - "Tách service nhưng dùng chung một DB để giữ transaction"
    - "Giữ modular monolith, tách khi có nhiều đội hoặc cần scale khác nhau"
  answer: 3
  why: "Microservices đổi độ phức tạp trong code lấy độ phức tạp phân tán; lý do tách là tổ chức (nhiều đội cần deploy độc lập) hoặc scale khác nhau. Tách theo tầng hay dùng chung DB chỉ tạo distributed monolith."
---

## Trả lời ngắn

**Monolith** deploy một khối, gọi nhau bằng method call, chung một transaction; **microservices** chia thành service **deploy độc lập**, mỗi service **sở hữu dữ liệu riêng**, gọi nhau qua mạng. Tách khi **nhiều đội cần deploy độc lập** hoặc các phần **cần scale khác nhau**, không phải vì "hiện đại hơn".

```mermaid
flowchart TD
  S["Dự án mới"] --> M["Modular monolith"]
  M --> Q["Có lý do đo được?"]
  Q -->|"nhiều đội chờ deploy"| T["Tách theo ranh giới đội"]
  Q -->|"một phần tải khác hẳn"| X["Tách phần đó, scale riêng"]
  Q -->|"chưa đo được"| O["Đo, tối ưu trước"]
```

**3 ý phải nói:**

1. Microservices đổi **độ phức tạp trong code** lấy **độ phức tạp phân tán**: mạng chậm và lỗi, dữ liệu trễ, debug qua nhiều service.
2. Lý do tách trước hết là **tổ chức** (luật Conway, nhiều đội) rồi mới tới **scale khác nhau**; bắt đầu bằng **modular monolith**.
3. Tránh **distributed monolith**: phải **deploy nhiều service cùng lúc** là dấu hiệu rõ nhất.

## 1. Hai kiểu khác nhau ở đâu?

| Tiêu chí | Monolith | Microservices |
|---|---|---|
| Deploy | Một artifact | Mỗi service một pipeline |
| Gọi nhau | Method call, nano giây | HTTP/gRPC/message, mili giây, có thể lỗi |
| Transaction | ACID trong một DB | Saga, outbox, eventual consistency |
| Scale | Scale cả khối | Scale riêng phần nóng |
| Lỗi | Một bug rò bộ nhớ kéo sập cả app | Lỗi khoanh trong một service (nếu có timeout, breaker) |
| Công nghệ | Một stack | Mỗi service chọn được stack riêng |
| Vận hành | Đơn giản | Discovery, tracing, CI/CD, on-call từng service |

## 2. Đổi cái gì lấy cái gì?

- Đổi **độ phức tạp trong code** lấy **độ phức tạp phân tán**: mạng chậm và lỗi, dữ liệu trễ, debug qua nhiều service.
- Lợi ích thật: **tự chủ của đội** (đổi và deploy không chờ ai) và **cô lập lỗi/scale**.
- Nêu lý do **tổ chức** (luật Conway, số đội) trước lý do kỹ thuật.

## 3. Dự án mới nên bắt đầu thế nào?

- **Modular monolith**: ranh giới module rõ (package riêng, không truy cập bảng của nhau).
- Tách module thành service khi có **lý do đo được**.

## 4. Distributed monolith là gì?

Tách thành nhiều service nhưng vẫn **ràng buộc chặt**, trạng thái tệ nhất. Dấu hiệu:

- Một tính năng phải **deploy nhiều service cùng lúc theo thứ tự**.
- Service **đọc bảng của nhau**; chuỗi gọi đồng bộ dài.
- **Thư viện chung chứa entity**.

Sửa: **gộp** các service luôn đổi cùng nhau, chuyển giao tiếp sang **event**, mỗi service sở hữu dữ liệu, thêm **contract test**.

## 5. Tình huống nào chọn cái nào?

| Tình huống | Chọn |
|---|---|
| Startup, team nhỏ, còn đang thử ý tưởng | Modular monolith |
| Nhiều đội cùng sửa một codebase, chờ nhau deploy | Tách theo ranh giới đội |
| Một phần có tải khác hẳn (ngày sale chỉ order, payment nóng) | Tách phần đó, scale riêng |
| Monolith chậm nhưng chưa đo được nút thắt | Đo và tối ưu trước, chưa tách |

## Câu hỏi nối tiếp

- **Tách monolith đang chạy thế nào?** Strangler fig: chặn từng route qua gateway, chuyển dần sang service mới.
- **Chi phí vận hành cụ thể?** Tracing, centralized logging, service mesh hoặc gateway, mỗi service một on-call.
- **Bẫy:** "Microservices tự động giúp hệ thống nhanh hơn." Mỗi hop mạng thêm độ trễ và điểm lỗi.

::::deep[Tính nhanh cái giá của một hop mạng]
Method call trong process mất vài nano giây; một lời gọi HTTP trong cùng datacenter mất ~0,5–1 ms kèm serialize/deserialize, và có thể timeout. Một request đi qua 5 service tuần tự cộng vài ms trong trường hợp tốt, và availability nhân với nhau: năm service 99,9% còn ~99,5%. Đó là lý do ranh giới tốt giữ luồng chính trong ít service nhất có thể.
::::

::::deep[Cần có gì trước khi tách service đầu tiên]
Tách xong mới lo hạ tầng thì sự cố đầu tiên sẽ rất khó gỡ. Tối thiểu nên có trước:

- **CI/CD riêng từng service** và môi trường tạo được bằng code.
- **Cửa vào chung**: API gateway hoặc Ingress, lo TLS, xác thực, rate limit.
- **Discovery và cấu hình tập trung**: trên Kubernetes là Service + ConfigMap/Secret; ngoài Kubernetes là Eureka/Consul + config server.
- **Observability**: log tập trung có `traceId`, metric, distributed tracing.
- **Message broker** (Kafka, RabbitMQ) nếu có luồng bất đồng bộ, kèm outbox.

Quy mô tham khảo: một đội dưới khoảng 10 người, sản phẩm còn đang tìm hướng, thì modular monolith gần như luôn rẻ hơn.

**Polyglot** (mỗi service một ngôn ngữ) cũng có giá: mỗi stack thêm một bộ thư viện, cách build, cách debug và người trực. Phần lớn đội chọn một stack chính, chỉ ngoại lệ khi có lý do rõ (ví dụ Python cho ML).
::::
