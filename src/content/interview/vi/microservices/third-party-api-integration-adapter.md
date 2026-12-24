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

Bọc nhà cung cấp sau **interface của mình** (anti-corruption layer) để mã, DTO của họ **không lan vào nghiệp vụ**. Mã lạ thì ánh xạ thành **`UNKNOWN`**, không bao giờ coi là thành công.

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

## 1. Interface trông thế nào?

Giống ổ cắm chuyển đổi khi đi nước ngoài: thiết bị của mình giữ nguyên phích, chỉ đổi đầu chuyển cho từng nước.

```java
public interface PaymentGateway {
    CheckoutUrl createCheckout(PaymentAttempt attempt);
    GatewayStatus query(String reference);   // SUCCEEDED, FAILED, PENDING, UNKNOWN
}
class VnpayGateway implements PaymentGateway { /* ký, đổi đơn vị, map mã */ }
```

Mã lạ như `R07`: coi là thành công thì có thể giao hàng không thu tiền; coi là thất bại rồi thu lại thì có thể trừ hai lần. Nên là `UNKNOWN`, chờ hỏi lại hoặc đối soát.

## 2. Test không phụ thuộc sandbox thế nào?

- Code nghiệp vụ test với **fake** của interface.
- Adapter test với **WireMock** giả lập API, gồm cả timeout và lỗi 5xx.
- Callback: tự ký bằng khoá test rồi gọi thẳng endpoint.
- Sandbox thật chạy hằng đêm, **không chặn CI**.

## 3. Còn lưu ý gì?

- **Không lưu dữ liệu thẻ**: redirect hoặc dùng ô nhập của nhà cung cấp, để thoát phạm vi PCI DSS.
- Mỗi nhà cung cấp một timeout, circuit breaker và metric riêng.
- Không gọi nhà cung cấp trong transaction DB: giữ connection và lock khi chờ mạng.

## Câu hỏi nối tiếp

- **Chọn giữa hai nhà cung cấp theo gì?** Bảo mật, SLA, API truy vấn, file đối soát, phí, chất lượng sandbox; ghi lại thành ADR.
- **Trả nguyên mã của họ lên nghiệp vụ được không?** Không: mã của nhà cung cấp sẽ lan khắp codebase.
- **Bẫy:** "Dùng thẳng SDK và DTO của nhà cung cấp cho nhanh." Đến lúc đổi thì phải sửa khắp codebase.
