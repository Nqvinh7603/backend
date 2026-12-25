---
status: hidden
title: "Khi nào chọn gRPC hoặc GraphQL thay vì REST?"
level: senior
access: pro
order: 370
subtopic: protocols
tier: extended
tags: [grpc, graphql, rest, protobuf]
posts: [giao-tiep-dong-bo-rest-grpc-http2, thiet-ke-rest-api-spring-boot, thiet-ke-rest-api-nang-cao]
related: [http2-http3-vs-http1, l4-vs-l7-load-balancer, rest-api-versioning-breaking-changes]
quiz:
  question: "Team chọn GraphQL cho app mobile và web. Rủi ro hiệu năng phía server hay gặp nhất là gì?"
  options:
    - "N+1 truy vấn trong resolver; chống bằng DataLoader và giới hạn chi phí query"
    - "Mỗi field cần một round trip HTTP riêng từ client tới server"
    - "Payload nhị phân Protobuf làm browser khó parse"
    - "Server luôn trả mọi field, kể cả field client không chọn"
  answer: 0
  why: "Resolver lồng nhau dễ gọi DB một lần cho mỗi phần tử (N+1), nên cần gom lô bằng DataLoader. GraphQL cho client chọn field trong một round trip, nên hai lựa chọn kia nói ngược."
  wrong:
    - "Ngược lại: một query GraphQL lấy nhiều field và nhiều tài nguyên trong một round trip."
    - "Protobuf nhị phân là của gRPC. GraphQL thường trả JSON qua HTTP, browser đọc bình thường."
    - "GraphQL chỉ trả đúng field client chọn. Trả thừa field là vấn đề của REST mà GraphQL sinh ra để giải."
---

## Trả lời ngắn

**REST** là mặc định cho API công khai; **gRPC** hợp **gọi nội bộ**; **GraphQL** hợp khi **nhiều loại client** cần dữ liệu khác nhau.

```mermaid
flowchart TD
  Q{"ai gọi API?"} -->|"browser, đối tác"| R["REST + JSON"]
  Q -->|"service nội bộ"| G["gRPC"]
  Q -->|"nhiều client, UI phức tạp"| GQ["GraphQL"]
  R -->|"mobile cần 5 API"| B["BFF gom lại"]
```




**3 ý phải nói:**

1. REST đơn giản, có HTTP cache.
2. gRPC nhỏ, nhanh, kiểu chặt.
3. GraphQL phải chống N+1.

## 1. Ba lựa chọn so với nhau thế nào?

Giống ba kiểu gọi món: thực đơn cố định (REST), gọi thẳng vào bếp bằng mã món (gRPC), tự chọn từng món lên một khay (GraphQL).

| | REST | gRPC | GraphQL |
|---|---|---|---|
| Hợp với | API công khai | Service gọi service | Nhiều client, UI phức tạp |
| Hợp đồng | OpenAPI (tuỳ chọn) | `.proto` bắt buộc | Schema bắt buộc |
| Cache | HTTP cache sẵn | Không | Khó |
| Rủi ro | Thừa/thiếu dữ liệu | Cần LB L7 | N+1, query đắt |

## 2. Thêm field vào Protobuf mà không vỡ client cũ?

```protobuf
message Order {
  int64 id = 1;
  reserved 3;            // field đã xoá: không dùng lại số
  string currency = 4;   // field mới: số mới, client cũ bỏ qua
}
```

## 3. Màn hình mobile phải gọi 5 API thì sao?

- **BFF** (Backend for Frontend): gom 5 lời gọi thành một endpoint cho màn hình đó. Đơn giản, giữ HTTP cache.
- **GraphQL**: khi nhiều màn hình, nhiều client cùng gặp; cần DataLoader và giới hạn độ sâu query.

## Câu hỏi nối tiếp

- **Kiến trúc hay gặp?** REST/GraphQL ở ngoài, gRPC bên trong.
- **Chọn dựa trên gì?** Đội ngũ, công cụ, kỹ năng debug, không chỉ benchmark.
- **Bẫy:** "gRPC luôn nhanh hơn REST nên thay hết." Khi DB chiếm phần lớn độ trễ, khác biệt không đáng kể.
