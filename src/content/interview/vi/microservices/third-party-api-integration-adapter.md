---
title: "Tích hợp API bên thứ ba thế nào để dễ đổi nhà cung cấp và test được trong CI?"
level: mid
access: pro
order: 130
tags: [integration, anti-corruption-layer, testing]
posts: [tich-hop-api-ben-thu-ba, thanh-toan-ipn-muon-va-doi-soat]
related: [webhook-handler-security-ordering, payment-ipn-vs-return-url, circuit-breaker-bulkhead-cascading-failure]
---

## Trả lời ngắn

Bọc nhà cung cấp sau một interface của mình (anti-corruption layer) để mã trạng thái, DTO, đơn vị tiền và cách ký của họ không lan vào code nghiệp vụ; đổi hoặc thêm nhà cung cấp chỉ cần thêm adapter. Test nghiệp vụ dùng fake của interface, test adapter dùng WireMock, và sandbox thật chỉ cho smoke test, không chặn CI. Khi chọn nhà cung cấp, đánh giá theo tiêu chí rõ ràng và ghi vào ADR.

## Giải thích sâu

```java
public interface PaymentGateway {
    CheckoutUrl createCheckout(PaymentAttempt attempt);
    GatewayStatus query(String reference);   // SUCCEEDED, FAILED, PENDING, UNKNOWN
    CallbackResult verifyCallback(Map<String, String> raw);
}
class VnpayGateway implements PaymentGateway { /* ký, đổi đơn vị, map mã */ }
```

Mã lạ ánh xạ thành `UNKNOWN` kèm cảnh báo, không bao giờ bị hiểu nhầm là thành công. Bảng payment attempt độc lập với nhà cung cấp; không lưu dữ liệu thẻ (redirect hoặc field nhúng để thoát phạm vi PCI DSS).

### Test không phụ thuộc sandbox

- Unit test chữ ký bằng bộ tham số và chữ ký mẫu cố định.
- Integration test với Testcontainers (DB thật): tự ký callback bằng khoá test rồi gọi thẳng endpoint; mỗi failure mode một kịch bản BDD (thành công, gửi lại, đồng thời, sai chữ ký, sai số tiền, tới muộn).
- API tạo URL và truy vấn giả lập bằng WireMock, gồm cả timeout và 5xx.
- Contract test cho mỗi adapter; sandbox thật chạy nightly hoặc thủ công.

### Chọn giữa hai nhà cung cấp

Tiêu chí: bảo mật (PCI DSS, cách ký callback), độ tin cậy (SLA, lịch sử sự cố), API truy vấn và file đối soát, thời gian settlement, phí tổng, chất lượng sandbox và hỗ trợ. Ghi ADR kèm ngày lấy số liệu.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Gọi nhà cung cấp trong transaction DB được không?" → không, giữ connection và lock trong lúc chờ mạng.
- Ý Senior: mỗi nhà cung cấp có timeout, bulkhead, circuit breaker và metric riêng.
- Chuẩn bị chạy hai nhà cung cấp song song (routing theo phần trăm) khi chuyển đổi.
- **Hiểu lầm thường gặp:** dùng thẳng SDK và DTO của nhà cung cấp trong service cho nhanh. Đến lúc đổi thì phải sửa khắp codebase.
