---
title: "Tích hợp API bên thứ ba thế nào để dễ đổi nhà cung cấp và test được trong CI?"
level: mid
access: pro
order: 510
subtopic: integrations
tags: [integration, anti-corruption-layer, testing]
posts: [tich-hop-api-ben-thu-ba, thanh-toan-ipn-muon-va-doi-soat]
related: [webhook-handler-security-ordering, payment-ipn-vs-return-url, circuit-breaker-bulkhead-cascading-failure]
quiz:
  question: "Nhà cung cấp trả về mã trạng thái lạ `R07` chưa có trong bảng ánh xạ của adapter. Adapter nên làm gì?"
  options:
    - "Ánh xạ thành `UNKNOWN` kèm cảnh báo, không coi là thành công"
    - "Coi là thành công vì nó không nằm trong danh sách mã lỗi"
    - "Trả nguyên `R07` lên tầng nghiệp vụ để nghiệp vụ tự hiểu"
    - "Coi là thất bại và cho khách thanh toán lại ngay"
  answer: 0
  why: "Mã lạ thì không biết kết quả: coi là thành công có thể giao hàng không thu tiền, coi là thất bại rồi thu lại có thể trừ hai lần. Trả mã thô lên làm mã của nhà cung cấp lan vào nghiệp vụ."
  wrong:
    - "Mã lạ là chưa biết kết quả. Coi là thành công có thể giao hàng mà chưa thu được tiền."
    - "Mã của nhà cung cấp lan vào nghiệp vụ, đúng thứ adapter sinh ra để chặn. Đổi nhà cung cấp là phải sửa cả nghiệp vụ."
    - "`R07` có thể là một dạng thành công hoặc đang xử lý. Cho trả lại ngay là có thể trừ tiền hai lần."
---

## Trả lời ngắn

Bọc nhà cung cấp sau interface của mình (anti-corruption layer) để mã và DTO của họ không lọt vào nghiệp vụ. Mã lạ thành `UNKNOWN`, không bao giờ coi là thành công.

```mermaid
flowchart TD
  B["Code nghiệp vụ"] --> I["Interface PaymentGateway"]
  I --> V["VnpayGateway adapter"]
  I --> O["Adapter nhà cung cấp khác"]
  V -->|"mã lạ"| U["UNKNOWN kèm cảnh báo"]
```

**3 ý phải nói:**

1. Mỗi nhà cung cấp một adapter.
2. Mã lạ là `UNKNOWN`.
3. Test bằng fake và WireMock.

## 1. Cô lập mã nhà cung cấp bằng adapter

`if ("00".equals(responseCode))` trong `OrderService` dùng mã của VNPay, thêm cổng là phải sửa. Cho nghiệp vụ chỉ biết interface này:

```java
public interface PaymentGateway {
    CheckoutUrl createCheckout(PaymentAttempt attempt);
    GatewayStatus query(String reference);   // SUCCEEDED, FAILED, PENDING, UNKNOWN
}
class VnpayGateway implements PaymentGateway { /* ký, đổi đơn vị, map mã */ }
```

Đổi cổng chỉ thêm một class, `OrderService` giữ nguyên.

## 2. Ánh xạ mã trạng thái lạ thành `UNKNOWN`

Ví dụ mã `R07` không có trong tài liệu. Coi là thành công thì có thể giao hàng khi chưa thu được tiền. Coi là thất bại rồi cho khách trả lại thì có thể trừ hai lần. Adapter trả `UNKNOWN` và gửi cảnh báo, đơn giữ nguyên, chờ API truy vấn hoặc đối soát.

## 3. Test tích hợp bằng fake và WireMock

Test nghiệp vụ dùng fake của `PaymentGateway`, không cần mạng. Test adapter dùng WireMock giả API của họ, nhớ có ca timeout và 5xx. Callback thì tự ký bằng khoá test rồi gọi endpoint của mình. Sandbox thật chạy hằng đêm, không chặn merge.

## 4. Bảo mật, timeout và transaction khi lên production

- Không lưu dữ liệu thẻ. Dùng trang hoặc ô nhập của nhà cung cấp để giảm phạm vi PCI DSS.
- Timeout, circuit breaker và metric đặt riêng cho từng nhà cung cấp.
- Đừng gọi họ trong transaction DB, vì chờ mạng là giữ luôn connection và lock.

## Câu hỏi nối tiếp

- **Chọn giữa hai nhà cung cấp theo gì?** Bảo mật, SLA, có API truy vấn và file đối soát không, phí, sandbox; ghi lý do vào ADR.
- **Có nên lưu mã gốc của họ không?** Có, trong log hoặc một cột riêng; nghiệp vụ chỉ đọc trạng thái đã đổi.
- **Bẫy:** Dùng thẳng DTO trong SDK của họ thì lúc đổi nhà cung cấp phải sửa khắp codebase.
