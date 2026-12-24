---
title: "Bạn xác định ranh giới microservice thế nào, vì sao mỗi service nên có database riêng, và cách đó sinh ra vấn đề gì?"
level: mid
access: pro
order: 130
subtopic: boundaries
tags: [microservices, ddd, bounded-context, database]
posts: [microservices-ranh-gioi-service]
related: [monolith-vs-microservices-tradeoffs, strangler-fig-monolith-migration, sync-vs-async-service-communication]
quiz:
  question: "Service báo cáo cần dữ liệu đơn hàng nên đọc thẳng bảng `orders` của service đặt hàng. Vấn đề chính là gì?"
  options:
    - "Schema thành hợp đồng ngầm: đổi cột là vỡ bên kia, mất deploy độc lập"
    - "Không sao nếu chỉ đọc, chỉ ghi chéo mới phá ranh giới service"
    - "Chỉ chậm hơn gọi API, ngoài ra không có rủi ro thiết kế nào"
    - "Chỉ sai khi hai service viết bằng hai ngôn ngữ khác nhau"
  answer: 0
  why: "Đọc chéo cũng biến schema thành hợp đồng ngầm, nên đội đặt hàng không đổi bảng được mà không hỏi ai. Dữ liệu chéo phải đi qua API hoặc bản sao dựng từ event."
  wrong:
    - "Chỉ đọc thôi cũng đã phụ thuộc tên bảng, tên cột. Đội đặt hàng đổi schema là báo cáo vỡ."
    - "Đọc thẳng DB thường còn nhanh hơn gọi API. Cái mất là coupling vào schema, không phải tốc độ."
    - "Ngôn ngữ không liên quan. Hai service cùng viết bằng Java vẫn dính nhau qua schema của bảng `orders`."
---

## Trả lời ngắn

Ranh giới service đi theo **nghiệp vụ**, không theo bảng. Mỗi service **giữ dữ liệu riêng**; DB dùng chung biến schema thành **hợp đồng ngầm**.

```mermaid
flowchart TD
  E["Event storming với nghiệp vụ"] --> B["Bounded context"]
  B --> S["Một service, một đội"]
  S --> D["DB riêng của service"]
  D -->|"service khác cần dữ liệu"| A["API hoặc bản sao từ event"]
```

**3 ý phải nói:**

1. Tách theo nghiệp vụ, không theo bảng.
2. Không đọc thẳng bảng của service khác.
3. Cái giá: saga, dữ liệu trễ.

## 1. Tìm ranh giới thế nào?

Giống các phòng ban công ty: kế toán giữ sổ của kế toán, kho giữ sổ của kho.

1. **Event storming**: cùng người hiểu nghiệp vụ liệt kê sự kiện (`OrderPlaced`, `PaymentCaptured`) rồi gom nhóm.
2. Mỗi nhóm là một **bounded context**: trong đó một từ như "Product" chỉ có **một nghĩa**.
3. Ranh giới tốt: một thay đổi nghiệp vụ thường **chỉ chạm một service**, do **một đội** sở hữu.

## 2. Vì sao không dùng chung database?

| Khi dùng chung bảng | Hệ quả |
|---|---|
| Đổi một cột | phải hỏi mọi bên, mất deploy độc lập |
| Ai cũng ghi được | không ai thực sự giữ luật của dữ liệu |

Chỉ đọc chéo cũng vậy: schema đã thành hợp đồng ngầm. Dữ liệu chéo đi qua **API** hoặc **bản sao dựng từ event**.

## 3. DB riêng sinh ra vấn đề gì?

| Vấn đề | Cách xử lý |
|---|---|
| Không còn transaction xuyên service | **saga** + outbox |
| Không join được giữa hai DB | **read model** dựng từ event |

## Câu hỏi nối tiếp

- **DB riêng có phải máy riêng?** Không bắt buộc: schema hoặc user riêng trên cùng cluster cũng được, miễn không ai truy cập chéo.
- **Ranh giới liên quan tới đội thế nào?** Nó phản ánh cấu trúc đội (luật Conway).
- **Bẫy:** "Service càng nhỏ càng tốt." Quá nhỏ thì thành distributed monolith với hàng chục lời gọi mạng mỗi request.
