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
    - "Schema thành hợp đồng ngầm: đổi cột là hỏng bên kia, mất deploy độc lập"
    - "Không sao nếu chỉ đọc, chỉ ghi chéo mới phá ranh giới service"
    - "Chỉ chậm hơn gọi API, ngoài ra không có rủi ro thiết kế nào"
    - "Chỉ sai khi hai service viết bằng hai ngôn ngữ khác nhau"
  answer: 0
  why: "Đọc chéo cũng biến schema thành hợp đồng ngầm, nên đội đặt hàng không đổi bảng được mà không hỏi ai. Dữ liệu chéo phải đi qua API hoặc bản sao dựng từ event."
  wrong:
    - "Chỉ đọc thôi cũng đã phụ thuộc tên bảng, tên cột. Đội đặt hàng đổi schema là báo cáo lỗi."
    - "Đọc thẳng DB thường còn nhanh hơn gọi API. Cái mất là coupling vào schema, không phải tốc độ."
    - "Ngôn ngữ không liên quan. Hai service cùng viết bằng Java vẫn phụ thuộc nhau qua schema của bảng `orders`."
---

## Trả lời ngắn

Chia service theo nghiệp vụ, mỗi service giữ dữ liệu của mình. Dùng chung DB thì đổi một cột là vỡ bên khác. DB riêng thì mất transaction và join xuyên service.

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

## 1. Tìm ranh giới bằng bounded context

Với đội bán hàng, Product là tên, ảnh, giá. Với đội kho, nó là số lượng và vị trí kệ. Ranh giới thường nằm giữa hai cách hiểu đó. Vùng mỗi từ chỉ có một nghĩa gọi là bounded context.

Để tìm ra chúng, ngồi với người hiểu nghiệp vụ, liệt kê sự kiện (`OrderPlaced`, `PaymentCaptured`) rồi gom nhóm (event storming). Chia ổn thì phần lớn thay đổi chỉ chạm một service, một đội.

## 2. Không đọc thẳng bảng của service khác

Service báo cáo đọc thẳng bảng `orders`. Đội đặt hàng đổi `total` thành `total_amount`, deploy xong thì báo cáo lỗi. Schema đã thành hợp đồng ngầm: sửa bảng phải hỏi mọi đội, hết deploy độc lập.

Ghi chéo còn tệ hơn, vì không ai giữ được luật của dữ liệu. Cần dữ liệu thì gọi API, hoặc giữ bản sao dựng từ event.

## 3. Mất transaction và join khi tách DB

Đặt hàng và thanh toán không còn chung transaction. Thanh toán hỏng thì có bước huỷ đơn: đó là saga, kèm outbox để khỏi mất event.

Cũng hết `JOIN` đơn hàng với khách hàng. Màn hình cần cả hai thì đọc bảng dựng sẵn từ event (read model), hơi trễ.

## Câu hỏi nối tiếp

- **DB riêng có cần máy riêng không?** Không. Schema và user riêng là đủ, miễn không ai đọc chéo.
- **Ranh giới liên quan gì tới đội?** Hệ thống thường phản ánh cấu trúc đội (luật Conway), chia lệch thì các đội phải chờ nhau.
- **Bẫy:** Cứ chia thật nhỏ thì mỗi request tốn hàng chục lời gọi mạng, mà vẫn phải deploy cùng nhau.
