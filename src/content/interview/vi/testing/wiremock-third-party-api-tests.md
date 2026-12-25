---
title: "Test code gọi API bên thứ ba bằng WireMock thế nào, kể cả khi API chậm hay lỗi?"
level: mid
access: pro
order: 230
subtopic: integration-tests
tier: extended
tags: [wiremock, integration-test, http-client, timeout]
posts: [tich-hop-api-ben-thu-ba, test-spring-boot-slice-va-testcontainers]
related: [testcontainers-vs-h2-integration-tests, mock-stub-spy-mockito, third-party-api-integration-adapter]
quiz:
  question: "Muốn chắc client gọi cổng thanh toán có timeout 2 giây và trả lỗi rõ khi quá hạn. Test nào chứng minh được?"
  options:
    - "Mock interface `PaymentClient` bằng Mockito, cho nó ném `TimeoutException`"
    - "Gọi sandbox thật của cổng thanh toán trong CI"
    - "Chạy app rồi rút dây mạng bằng tay"
    - "Stub WireMock trả 200 sau `withFixedDelay(3000)`, kiểm client báo timeout"
  answer: 3
  why: "Chỉ một server HTTP thật mới kiểm được cấu hình timeout, serialize và mapping lỗi của client. Mock interface bỏ qua đúng phần đó; sandbox thật thì chậm, không ổn định và không tạo được lỗi theo ý."
  wrong:
    - "Mock thay luôn client, nên cấu hình timeout 2 giây và mapping lỗi của client thật không hề chạy."
    - "Sandbox thật không chậm 3 giây theo yêu cầu, lại làm CI phụ thuộc mạng và dịch vụ bên ngoài."
    - "Làm tay thì không lặp lại được và không chạy trong CI; đứt mạng cũng khác với server trả lời chậm."
---

## Trả lời ngắn

**WireMock** dựng **server HTTP giả** trong test. Client thật gọi tới nó qua mạng, nên test kiểm được **JSON, timeout và xử lý lỗi**.

```mermaid
flowchart TD
  T["Test"] -->|"stubFor: 200, 503, chậm 3 s"| W["WireMock"]
  C["PaymentClient thật<br/>RestClient + timeout"] -->|"HTTP"| W
  T -->|"verify request đã gửi"| W
```

**3 ý phải nói:**

1. Kiểm được phần mạng của client: timeout, mã lỗi, JSON.
2. Tạo lỗi theo ý: 503, chậm, đứt kết nối.
3. Không gọi API thật trong CI.

## 1. Viết thế nào?

Giống diễn tập với diễn viên đóng vai khách hàng: kịch bản do mình viết.

```java
@WireMockTest(httpPort = 8089)
class PaymentClientTest {
    @Test void timesOutAfterTwoSeconds() {
        stubFor(post("/charges").willReturn(okJson("{\"id\":\"c1\"}").withFixedDelay(3000)));
        assertThrows(PaymentTimeoutException.class, () -> client.charge(order));
    }
}
```

## 2. Nên viết những ca nào?

- **Thành công**: kiểm body gửi đi bằng `verify(postRequestedFor(...).withRequestBody(...))`.
- **Lỗi 4xx, 5xx**: client đổi thành lỗi nghiệp vụ, không ném lỗi HTTP thô ra ngoài.
- **Chậm, đứt kết nối**: `withFixedDelay`, `withFault(Fault.CONNECTION_RESET_BY_PEER)`.

## Câu hỏi nối tiếp

- **Trỏ Spring Boot tới WireMock thế nào?** Đặt base URL bằng `@DynamicPropertySource` hoặc property riêng cho test.
- **Stub lệch API thật thì sao?** Thêm contract test, xem [contract test](https://steelreed.com/interview/testing/consumer-driven-contract-testing/).
- **Bẫy:** "Mock `PaymentClient` là đủ." Nó không kiểm timeout, JSON hay mapping lỗi, đúng chỗ hay vỡ nhất.
