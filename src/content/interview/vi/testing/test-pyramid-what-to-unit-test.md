---
title: "Test pyramid là gì, khi nào nên unit test một method và khi nào nên mock phụ thuộc bên ngoài?"
level: junior
access: free
order: 110
subtopic: unit-tests
tags: [test-pyramid, unit-test, integration-test]
posts: [unit-test-junit-5-va-mockito]
related: [mock-stub-spy-mockito, testcontainers-vs-h2-integration-tests, test-coverage-vs-test-quality]
---

## Trả lời ngắn

**Test pyramid** (tháp kiểm thử): **nhiều unit test** (nhanh, rẻ, khoanh lỗi chính xác), **ít hơn integration test** (kiểm dây nối thật với DB, HTTP, message broker), **rất ít end-to-end** (chậm, dễ flaky). Unit test đáng viết cho **logic có nhánh**, tính toán, quy tắc nghiệp vụ. Method chỉ chuyển dữ liệu từ controller sang repository thì unit test toàn mock gần như không bắt được bug: integration test có giá trị hơn.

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

## Tóm tắt

- Nhiều unit, ít integration, rất ít E2E.
- Unit test cho logic có nhánh; dây nối thì integration test.
- Không mock thứ bạn không sở hữu: bọc sau interface.
- Adapter ngoài test bằng WireMock hoặc contract test.

## Câu hỏi nối tiếp

- **"Testing trophy" là gì?** Biến thể đặt integration test ở giữa to nhất; với backend CRUD, integration test (Testcontainers) thường cho nhiều giá trị nhất trên mỗi giờ công.
- **Tỉ lệ bao nhiêu là đúng?** Không có con số cố định; mục tiêu là feedback nhanh và tin được khi deploy.
- **Phụ thuộc rẻ có cần mock?** Không, dùng object thật; chỉ thay thứ chậm hoặc không tất định.
- **Bẫy:** "Unit test là test một class với mọi phụ thuộc bị mock." "Unit" là một hành vi, không phải một class.
