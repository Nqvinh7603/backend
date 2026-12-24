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
    - "Dùng chung DB thì các service vẫn dính nhau qua schema, không deploy độc lập được: distributed monolith."
---

## Trả lời ngắn

**Monolith** deploy một khối. **Microservices** deploy độc lập, dữ liệu riêng, gọi nhau qua mạng. Tách khi **nhiều đội cần deploy độc lập** hoặc **cần scale khác nhau**.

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

## 1. Hai kiểu khác nhau ở đâu?

Monolith như một căn nhà: đi phòng này sang phòng kia vài bước. Microservices như dãy nhà riêng: tự chủ hơn, nhưng sang nhau phải ra đường.

| | Monolith | Microservices |
|---|---|---|
| Deploy | một artifact | mỗi service một pipeline |
| Gọi nhau | method call, nano giây | HTTP, message: mili giây, có thể lỗi |
| Transaction | ACID trong một DB | saga, outbox, dữ liệu trễ |
| Vận hành | đơn giản | tracing, discovery, on-call từng service |

## 2. Dự án mới nên bắt đầu thế nào?

- **Modular monolith**: module tách rõ, không truy cập bảng của nhau.
- Tách module thành service khi có **lý do đo được**: đội chờ nhau deploy, hoặc một phần có tải khác hẳn.

## 3. Distributed monolith là gì?

Tách nhiều service nhưng vẫn **buộc chặt**, trạng thái tệ nhất. Dấu hiệu:

- Một tính năng phải deploy nhiều service cùng lúc, theo thứ tự.
- Service đọc bảng của nhau, hoặc tách theo tầng (một service controller, một service DB).
- Thư viện chung chứa entity nghiệp vụ.

## Câu hỏi nối tiếp

- **Tách monolith đang chạy thế nào?** Strangler fig: chuyển dần từng route qua gateway sang service mới.
- **Tách service mà dùng chung DB để giữ transaction?** Vẫn là distributed monolith: đổi một cột là vỡ bên kia.
- **Bẫy:** "Microservices tự làm hệ thống nhanh hơn." Mỗi lần gọi qua mạng thêm độ trễ và thêm chỗ có thể lỗi.
