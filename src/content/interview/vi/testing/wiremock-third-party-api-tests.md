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

WireMock dựng một server HTTP giả ngay trong test. Client thật gọi tới đó, nên test kiểm được JSON, timeout và cách xử lý lỗi.

```mermaid
flowchart TD
  T["Test"] -->|"stubFor: 200, 503, chậm 3 s"| W["WireMock"]
  C["PaymentClient thật<br/>RestClient + timeout"] -->|"HTTP"| W
  T -->|"verify request đã gửi"| W
```

**3 ý phải nói:**

1. Kiểm phần HTTP của client: timeout, mã lỗi, JSON.
2. Tạo lỗi theo ý: 503, trả lời chậm, đứt kết nối.
3. CI không gọi API thật.

## 1. Test timeout 2 giây với `withFixedDelay(3000)`

Cổng thanh toán nhận yêu cầu rồi ba giây sau mới trả lời, trong khi client chỉ được chờ hai giây. Sandbox thật không chậm đúng lúc mình cần, còn WireMock thì đặt được:

```java
@WireMockTest(httpPort = 8089)
class PaymentClientTest {
    @Test void timesOutAfterTwoSeconds() {
        stubFor(post("/charges").willReturn(okJson("{\"id\":\"c1\"}").withFixedDelay(3000)));
        assertThrows(PaymentTimeoutException.class, () -> client.charge(order));
    }
}
```

`client` là `PaymentClient` thật, có base URL trỏ tới `localhost:8089`. Ai lỡ xoá cấu hình timeout thì client chờ đủ 3 giây, nhận 200, và test đỏ vì không có exception.

## 2. Các ca thành công, 4xx, 5xx và đứt kết nối

Ca thành công cần kiểm cả chiều gửi: `verify(postRequestedFor(...).withRequestBody(...))` cho biết số tiền và mã đơn có nằm đúng trong JSON không.

Với 4xx và 5xx, client phải đổi thành lỗi nghiệp vụ như "thẻ bị từ chối" hay "cổng đang lỗi", để code bên ngoài không phải đọc mã HTTP. Đứt kết nối giữa chừng thì giả bằng `withFault(Fault.CONNECTION_RESET_BY_PEER)`. Timeout nên có exception riêng, vì lúc đó chưa biết tiền đã trừ hay chưa.

## Câu hỏi nối tiếp

- **Trỏ Spring Boot tới WireMock thế nào?** Đặt base URL bằng `@DynamicPropertySource` hoặc property riêng cho test.
- **Stub lệch với API thật thì sao?** Test vẫn xanh dù API đã đổi. Với service nội bộ thì thêm [contract test](https://steelreed.com/interview/testing/consumer-driven-contract-testing/); với bên thứ ba thì chạy định kỳ vài test với sandbox.
- **Bẫy:** Mock `PaymentClient` bằng Mockito là thay luôn phần cần kiểm. Timeout cấu hình sai hay JSON lệch tên field vẫn lọt lên production.
