---
title: "Test pyramid là gì, khi nào nên unit test một method và khi nào nên mock phụ thuộc bên ngoài?"
level: mid
access: free
order: 30
tags: [test-pyramid, unit-test, integration-test]
posts: [unit-test-junit-5-va-mockito]
related: [mock-stub-spy-mockito, testcontainers-vs-h2-integration-tests, test-coverage-vs-test-quality]
---

## Trả lời ngắn

Test pyramid: nhiều unit test (nhanh, rẻ, khoanh lỗi chính xác), ít hơn integration test (kiểm dây nối thật với DB, HTTP, message broker), rất ít end-to-end test (chậm, dễ flaky). Unit test đáng viết cho logic có nhánh, tính toán, quy tắc nghiệp vụ. Method chỉ chuyển dữ liệu từ controller sang repository thì unit test với toàn mock gần như không bắt được bug — integration test có giá trị hơn.

## Giải thích sâu

### Nên và không nên unit test

| Nên unit test | Nên integration test |
|---|---|
| Tính giá, khuyến mãi, phí | Query JPA/SQL, mapping entity |
| State machine đơn hàng | Cấu hình security, serialization JSON |
| Validation phức tạp | Transaction, lock, migration |
| Thuật toán, parser | Gọi HTTP client với timeout/retry thật |

Dấu hiệu unit test vô ích: test "gương" lặp lại đúng code (`when(repo.find).thenReturn(x)` rồi `assertEquals(x, service.get())`), hoặc test toàn `verify` theo đúng thứ tự gọi.

### Có mock RestTemplate hay SDK thanh toán không

Không mock trực tiếp `RestTemplate`/`WebClient` hay SDK của bên thứ ba — API của chúng phức tạp, mock sai cách dùng mà test vẫn pass ("don't mock what you don't own"). Thay vào đó:

- Bọc SDK sau một interface của mình, ví dụ `PaymentGateway`; unit test service bằng cách mock interface đó.
- Test adapter (`StripePaymentGateway`) bằng integration test với WireMock hoặc `MockRestServiceServer`: kiểm request thật, response lỗi, timeout, retry.
- Thêm contract test (Spring Cloud Contract, Pact) nếu là service nội bộ.

### TDD

Viết test fail → code tối thiểu cho pass → refactor. Hiệu quả nhất với logic nghiệp vụ và khi sửa bug. Không bắt buộc cho mọi dòng code.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nhắc biến thể "testing trophy": với backend CRUD, integration test (Testcontainers) thường mang lại nhiều giá trị nhất trên mỗi giờ công.
- Hỏi tiếp: tỉ lệ bao nhiêu là đúng? Không có con số cố định; mục tiêu là feedback nhanh và tin được khi deploy.
- **Hiểu lầm thường gặp:** unit test là test một class với mọi phụ thuộc bị mock. "Unit" là một hành vi; dùng object thật cho phụ thuộc rẻ, chỉ thay thế những gì chậm hoặc không tất định.
