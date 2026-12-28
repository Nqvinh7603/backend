---
title: "Test pyramid là gì, khi nào nên unit test một method và khi nào nên mock phụ thuộc bên ngoài?"
level: junior
access: free
order: 110
subtopic: unit-tests
tags: [test-pyramid, unit-test, integration-test]
posts: [unit-test-junit-5-va-mockito]
related: [mock-stub-spy-mockito, testcontainers-vs-h2-integration-tests, test-coverage-vs-test-quality]
quiz:
  question: "Service gọi SDK thanh toán của bên thứ ba. Theo nguyên tắc không mock thứ bạn không sở hữu, nên test thế nào?"
  options:
    - "Mock thẳng các class của SDK trong mọi unit test"
    - "Gọi sandbox thật của nhà cung cấp trong mọi unit test"
    - "Bỏ qua, vì bên thứ ba đã tự test SDK của họ"
    - "Bọc SDK sau interface của mình, test adapter bằng WireMock"
  answer: 3
  why: "Mock SDK trực tiếp chỉ kiểm giả định của bạn về nó và hỏng khi SDK đổi. Bọc sau interface thì logic nghiệp vụ mock interface đó, còn adapter được test với HTTP thật qua WireMock hoặc contract test."
  wrong:
    - "Mock class của SDK chỉ kiểm giả định của bạn về nó, và test hỏng hàng loạt mỗi khi SDK đổi API."
    - "Unit test không được chạm mạng: sandbox chậm, lúc chập chờn và không tạo được lỗi theo ý."
    - "Họ test SDK của họ, không test cách code của bạn gọi nó và xử lý lỗi nó trả về."
---

## Trả lời ngắn

Test pyramid chia số lượng test theo tốc độ và chi phí. Unit test logic có nhánh. Chỉ mock phụ thuộc chậm hoặc không ổn định.

```mermaid
flowchart TD
  E["E2E: rất ít<br/>chậm, dễ flaky"] --> I["Integration: ít hơn<br/>DB, HTTP thật"]
  I --> U["Unit: nhiều nhất<br/>nhanh, rẻ"]
  X["SDK thanh toán, RestTemplate"] -->|"không mock trực tiếp"| W["Bọc sau interface<br/>WireMock, contract test"]
```

**3 ý phải nói:**

1. Nhiều unit, ít integration, rất ít E2E.
2. Logic nghiệp vụ: unit test; query, mapping: integration test.
3. Không mock thứ mình không sở hữu: bọc sau interface.

## 1. Chọn unit test hay integration test theo loại lỗi

Hàm tính khuyến mãi có thể sai ở phép so sánh hoặc thứ tự áp mã. Gọi hàm với vài đầu vào là lộ ra, nên unit test là đủ. Trạng thái đơn hàng và validation phức tạp cũng vậy.

Câu SQL sai tên cột thì chỉ database thật mới báo lỗi. Query, mapping, migration và transaction vì thế cần integration test. JSON và security cũng vậy, vì lỗi nằm ở cấu hình framework.

Test mà stub trả về X rồi assert kết quả bằng X thì nên xoá.

## 2. Bọc SDK thanh toán sau interface của mình

Mock thẳng class của SDK hay `RestTemplate` nghĩa là bạn tự đoán chúng trả về gì. Đoán sai thì test vẫn xanh. Nên tạo interface `PaymentGateway` chỉ có những method cần dùng, rồi mock interface đó khi test service.

Class gọi SDK thật (adapter) được test với WireMock, một HTTP server giả lập được cả lỗi lẫn timeout. Service nội bộ thì thêm contract test (Pact, Spring Cloud Contract).

## 3. TDD hợp với logic nghiệp vụ và sửa bug

TDD là viết một test đỏ, viết code cho nó xanh, rồi dọn code. Cách này hợp với công thức tính giá. Khi sửa bug, viết test tái hiện bug trước.

## Câu hỏi nối tiếp

- **Tỉ lệ bao nhiêu là đúng?** Không có số cố định; cần chạy nhanh và đủ tin để deploy.
- **Phụ thuộc rẻ có cần mock?** Không, cứ dùng object thật.
- **Bẫy:** Nhiều người hiểu "unit" là một class nên mock mọi thứ quanh nó. Unit là một hành vi, có thể đi qua vài class.
