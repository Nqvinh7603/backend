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
  wrong:
    - "Tách sớm là trả phí hệ phân tán ngay khi ranh giới nghiệp vụ còn chưa rõ. Monolith chia module tốt thì tách sau không khó."
    - "Tách theo tầng thì mỗi tính năng phải sửa mọi service cùng lúc. Ranh giới phải đi theo nghiệp vụ."
    - "Dùng chung DB thì các service vẫn phụ thuộc nhau qua schema, không deploy độc lập được: distributed monolith."
---

## Trả lời ngắn

Monolith deploy một khối. Microservices deploy riêng, mỗi service giữ dữ liệu của mình và gọi nhau qua mạng. Tách khi nhiều đội cần deploy độc lập hoặc có phần cần scale khác hẳn.

```mermaid
flowchart TD
  S["Dự án mới"] --> M["Modular monolith"]
  M --> Q["Có lý do đo được?"]
  Q -->|"nhiều đội chờ deploy"| T["Tách theo ranh giới đội"]
  Q -->|"một phần tải khác hẳn"| X["Tách phần đó, scale riêng"]
  Q -->|"chưa đo được"| O["Đo, tối ưu trước"]
```

**3 ý phải nói:**

1. Đổi phức tạp code lấy phức tạp phân tán.
2. Bắt đầu bằng modular monolith.
3. Tránh distributed monolith.

## 1. Lời gọi hàm thành lời gọi mạng

Trong monolith, `payment.charge(order)` là lời gọi hàm, tốn cỡ nano giây. Nó ném lỗi thì transaction rollback, đơn hàng coi như chưa có.

Tách thanh toán ra service riêng, dòng đó thành request HTTP: tốn mili giây, và timeout thì không biết tiền đã trừ chưa. Hai DB không chung transaction nên phải thêm saga và outbox. Dò lỗi cần tracing, mỗi service có pipeline và người trực riêng.

Đổi lại, đội thanh toán sửa xong là deploy, khỏi chờ ai.

## 2. Đội nhỏ nên giữ modular monolith

Nhóm năm dev nên giữ modular monolith: một artifact, bên trong chia module rõ, không module nào đọc bảng của module khác. Ranh giới sai thì refactor trong một repo, dễ hơn dời dữ liệu giữa hai service.

Tách khi đo được lý do, chẳng hạn các đội phải chờ nhau deploy, hoặc phần xử lý ảnh ngốn CPU hơn hẳn phần còn lại.

## 3. Dấu hiệu của distributed monolith

Tệ nhất là distributed monolith: chịu phí mạng mà không deploy riêng được. Dấu hiệu:

- Một tính năng phải deploy nhiều service cùng lúc.
- Các service đọc bảng của nhau, hoặc chia theo tầng (một service controller, một service DB).
- Thư viện chung chứa entity nghiệp vụ.

## Câu hỏi nối tiếp

- **Monolith đang chạy thì tách thế nào?** Strangler fig: chuyển dần từng route qua gateway sang service mới.
- **Tách service mà dùng chung DB để giữ transaction?** Vẫn dính nhau: đổi một cột là vỡ bên kia.
- **Bẫy:** Tách ra để hệ thống nhanh lên thì thường lại chậm đi, vì mỗi lời gọi mạng thêm độ trễ và thêm chỗ lỗi.
