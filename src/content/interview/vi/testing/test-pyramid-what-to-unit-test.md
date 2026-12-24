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
  why: "Mock SDK trực tiếp chỉ kiểm giả định của bạn về nó và vỡ khi SDK đổi. Bọc sau interface thì logic nghiệp vụ mock interface đó, còn adapter được test với HTTP thật qua WireMock hoặc contract test."
  wrong:
    - "Mock class của SDK chỉ kiểm giả định của bạn về nó, và test vỡ hàng loạt mỗi khi SDK đổi API."
    - "Unit test không được chạm mạng: sandbox chậm, lúc chập chờn và không tạo được lỗi theo ý."
    - "Họ test SDK của họ, không test cách code của bạn gọi nó và xử lý lỗi nó trả về."
---

## Trả lời ngắn

**Test pyramid**: nhiều **unit test** (nhanh, rẻ), ít hơn **integration test** (DB, HTTP thật), rất ít **end-to-end** (chậm). Unit test cho **logic có nhánh**.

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

## 1. Cái gì unit test, cái gì integration test?

Giống kiểm tra xe: từng chi tiết kiểm trên bàn (unit), lắp lại rồi chạy thử trong sân (integration).

| Unit test | Integration test |
|---|---|
| Tính giá, khuyến mãi | Query SQL, mapping entity |
| Trạng thái đơn hàng | JSON, cấu hình security |
| Validation phức tạp | Transaction, migration |

Test vô ích: stub trả X rồi kiểm kết quả là X.

## 2. Có mock SDK thanh toán hay `RestTemplate` không?

**Không mock trực tiếp**: API phức tạp, mock sai mà test vẫn xanh.

- Bọc SDK sau interface của mình (`PaymentGateway`), service test bằng mock interface đó.
- Lớp bọc (adapter) test bằng **WireMock**: request thật, lỗi, timeout.
- Service nội bộ: thêm **contract test** (Pact, Spring Cloud Contract).

## 3. TDD dùng ở đâu?

Viết test đỏ, code cho xanh, rồi dọn code. Hợp nhất với **logic nghiệp vụ** và **sửa bug** (viết test tái hiện bug trước).

## Câu hỏi nối tiếp

- **Tỉ lệ bao nhiêu là đúng?** Không có số cố định; cần phản hồi nhanh và tin được khi deploy.
- **Phụ thuộc rẻ có cần mock?** Không; chỉ thay thứ chậm hoặc không ổn định.
- **Bẫy:** "Unit test là test một class với mọi phụ thuộc bị mock." "Unit" là một hành vi, không phải một class.
