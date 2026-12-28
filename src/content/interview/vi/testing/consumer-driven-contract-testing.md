---
title: "Contract test (Pact, Spring Cloud Contract) giải quyết gì giữa các microservice, và khác integration test ra sao?"
level: senior
access: pro_only
order: 260
subtopic: integration-tests
tier: extended
tags: [contract-testing, pact, spring-cloud-contract, microservices]
posts: [microservices-ranh-gioi-service, ci-cd-pipeline-cho-backend]
related: [wiremock-third-party-api-tests, testcontainers-vs-h2-integration-tests, slow-spring-boot-test-suite, rest-api-versioning-breaking-changes]
quiz:
  question: "Team Order đổi field `total` thành `amount` trong response. Mọi test của Order xanh, nhưng Checkout lỗi trên production. Test nào chặn được từ trước?"
  options:
    - "Thêm unit test cho controller của Order"
    - "Contract test: Checkout ghi lại field nó cần, CI của Order kiểm lại trước khi deploy"
    - "Tăng coverage của Order lên 90%"
    - "Một bộ E2E dựng mọi service, chạy mỗi tuần một lần"
  answer: 1
  why: "Test của Order chỉ kiểm điều Order nghĩ là đúng. Contract test đưa kỳ vọng của Checkout vào CI của Order, nên đổi tên field là đỏ ngay ở PR. E2E hàng tuần phát hiện quá muộn và chậm."
  wrong:
    - "Unit test của Order chỉ kiểm điều Order tự cho là đúng; đổi tên field thì test cũng được sửa theo và vẫn xanh."
    - "Coverage đếm dòng code của Order được chạy, không biết Checkout đang đọc field nào."
    - "Bắt được nhưng muộn tới cả tuần; bản đổi tên có thể đã lên production trước lần chạy kế tiếp."
---

## Trả lời ngắn

Contract test kiểm provider vẫn trả đúng thứ consumer cần mà không dựng cả hệ thống. Consumer ghi kỳ vọng thành contract, CI của provider chạy lại.

```mermaid
sequenceDiagram
  participant C as Checkout (consumer)
  participant B as Pact Broker
  participant O as Order (provider)
  C->>B: đăng contract sau test
  O->>B: lấy contract
  O->>O: chạy contract với code thật
  O->>B: can-i-deploy?
```

**3 ý phải nói:**

1. Bắt thay đổi phá vỡ ngay ở PR của provider.
2. Nhanh và ổn định hơn E2E.
3. Kiểm hình dạng request, response; không kiểm nghiệp vụ.

## 1. Đổi `total` thành `amount` làm hỏng service Checkout

PR của team Order đổi tên field, sửa luôn test, CI xanh và merge. Checkout vẫn đọc `total` nên lỗi trên production.

Với Pact, test của Checkout sinh ra một file contract: gọi request này thì cần `total` kiểu số. CI của Order tải file này từ Pact Broker và gọi vào code thật. Thiếu `total` thì PR đỏ. Trước khi deploy, `can-i-deploy` hỏi Broker bản này đã khớp với consumer đang chạy chưa.

## 2. Chọn Pact hay Spring Cloud Contract

Hệ thống nhiều ngôn ngữ (JavaScript, Go, Java) thì chọn Pact, consumer viết contract ngay trong test của mình. Toàn bộ là Spring thì Spring Cloud Contract gọn hơn: contract viết bằng Groovy hoặc YAML, thường nằm ở repo provider. Từ đó nó sinh test cho provider và stub jar để consumer chạy bằng Stub Runner. Bên này không có sẵn bước tương đương `can-i-deploy`.

## 3. Contract test so với WireMock, integration test và E2E

Stub WireMock do consumer tự viết nên có thể lệch API thật mà không ai hay; contract giữ hai bên khớp nhau. Integration test kiểm một service với DB và broker thật. E2E dựng mọi service, chậm và hay chập chờn, chỉ nên giữ vài luồng chính.

## Câu hỏi nối tiếp

- **Consumer chỉ dùng 3 trong 20 field?** Contract chỉ ghi 3 field đó, nên provider thêm field mới vẫn xanh.
- **Kafka event có contract được không?** Có, Pact có message pact, kiểm nội dung event như kiểm response.
- **Bẫy:** Có contract test rồi bỏ integration test thì Order tính sai tổng tiền vẫn xanh, vì contract chỉ thấy `total` là một số.
