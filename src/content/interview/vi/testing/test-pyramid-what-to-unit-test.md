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
---

## Trả lời ngắn

**Test pyramid**: **nhiều unit test** (nhanh, khoanh lỗi chính xác), **ít hơn integration test** (dây nối thật), **rất ít end-to-end** (chậm, dễ flaky). Unit test đáng viết cho **logic có nhánh**; method chỉ chuyển dữ liệu thì integration test có giá trị hơn.

```mermaid
flowchart TD
  E["E2E: rất ít<br/>chậm, dễ flaky"] --> I["Integration: ít hơn<br/>DB, HTTP thật"]
  I --> U["Unit: nhiều nhất<br/>nhanh, rẻ"]
  X["SDK thanh toán, RestTemplate"] -->|"không mock trực tiếp"| W["Bọc sau interface<br/>WireMock, contract test"]
```

**3 ý phải nói:**

1. **Nhiều unit, ít integration, rất ít E2E**.
2. Unit test cho **logic có nhánh** (tính giá, quy tắc nghiệp vụ); dây nối (query, mapping) thì **integration test**.
3. **Không mock thứ bạn không sở hữu**: bọc sau interface; adapter ngoài test bằng **WireMock** hoặc contract test.

## 1. Cái gì nên unit test, cái gì nên integration test?

| Nên unit test | Nên integration test |
|---|---|
| Tính giá, khuyến mãi, phí | Query JPA/SQL, mapping entity |
| State machine đơn hàng | Cấu hình security, serialization JSON |
| Validation phức tạp | Transaction, lock, migration |
| Thuật toán, parser | HTTP client với timeout/retry thật |

Dấu hiệu unit test vô ích: **test "gương"** (`when(repo.find).thenReturn(x)` rồi `assertEquals(x, service.get())`), hoặc toàn `verify` theo đúng thứ tự gọi.

## 2. Có mock `RestTemplate` hay SDK thanh toán không?

**Không** mock trực tiếp `RestTemplate`/`RestClient`/`WebClient` hay SDK bên thứ ba: API phức tạp, mock sai cách dùng mà test vẫn pass ("đừng mock thứ bạn không sở hữu"). Thay vào đó:

- **Bọc SDK sau interface của mình** (`PaymentGateway`); unit test service bằng cách mock interface đó.
- **Test adapter** (`StripePaymentGateway`) bằng integration test với WireMock hoặc `MockRestServiceServer`: request thật, response lỗi, timeout, retry.
- **Contract test** (Spring Cloud Contract, Pact) nếu là service nội bộ.

## 3. TDD áp dụng ở đâu?

Viết test fail → code tối thiểu cho pass → refactor. Hiệu quả nhất với **logic nghiệp vụ** và khi **sửa bug** (test tái hiện trước). Không bắt buộc cho mọi dòng code.

## Câu hỏi nối tiếp

- **"Testing trophy" là gì?** Biến thể đặt integration test ở giữa to nhất; với backend CRUD, integration test (Testcontainers) thường cho nhiều giá trị nhất trên mỗi giờ công.
- **Tỉ lệ bao nhiêu là đúng?** Không có con số cố định; mục tiêu là feedback nhanh và tin được khi deploy.
- **Phụ thuộc rẻ có cần mock?** Không, dùng object thật; chỉ thay thứ chậm hoặc không tất định.
- **Bẫy:** "Unit test là test một class với mọi phụ thuộc bị mock." "Unit" là một hành vi, không phải một class.
