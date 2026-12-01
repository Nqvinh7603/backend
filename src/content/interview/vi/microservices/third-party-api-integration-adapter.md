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
---

## Trả lời ngắn

Bọc nhà cung cấp sau **một interface của mình** (**anti-corruption layer**) để mã trạng thái, DTO, đơn vị tiền và cách ký của họ **không lan vào code nghiệp vụ**; đổi hay thêm nhà cung cấp chỉ cần thêm adapter. Test nghiệp vụ dùng **fake**, test adapter dùng **WireMock**, sandbox thật **không chặn CI**.

```mermaid
flowchart TD
  B["Code nghiệp vụ"] --> I["Interface PaymentGateway"]
  I --> V["VnpayGateway adapter"]
  I --> O["Adapter nhà cung cấp khác"]
  V -->|"mã lạ"| U["UNKNOWN kèm cảnh báo"]
```

**3 ý phải nói:**

1. **Anti-corruption layer**: interface của mình, **mỗi nhà cung cấp một adapter**; mã, DTO, đơn vị tiền của họ **không lan vào nghiệp vụ**.
2. Mã lạ → **`UNKNOWN`** kèm cảnh báo, **không bao giờ** hiểu là thành công; **không lưu dữ liệu thẻ** để thoát phạm vi PCI DSS.
3. Test: **fake** cho nghiệp vụ, **WireMock** cho adapter (cả timeout, 5xx), sandbox **không chặn CI**; chọn nhà cung cấp bằng tiêu chí + **ADR**.

## 1. Interface trông thế nào?

```java
public interface PaymentGateway {
    CheckoutUrl createCheckout(PaymentAttempt attempt);
    GatewayStatus query(String reference);   // SUCCEEDED, FAILED, PENDING, UNKNOWN
    CallbackResult verifyCallback(Map<String, String> raw);
}
class VnpayGateway implements PaymentGateway { /* ký, đổi đơn vị, map mã */ }
```

- Mã lạ → **`UNKNOWN`** kèm cảnh báo, **không bao giờ** hiểu nhầm là thành công.
- Bảng payment attempt **độc lập với nhà cung cấp**.
- **Không lưu dữ liệu thẻ**: redirect hoặc field nhúng để thoát phạm vi PCI DSS.

## 2. Test không phụ thuộc sandbox thế nào?

- **Unit test chữ ký** bằng bộ tham số và chữ ký mẫu cố định.
- **Integration test** với Testcontainers (DB thật): tự ký callback bằng khoá test rồi gọi thẳng endpoint; mỗi failure mode một kịch bản BDD (thành công, gửi lại, đồng thời, sai chữ ký, sai số tiền, tới muộn).
- API tạo URL và truy vấn giả lập bằng **WireMock**, gồm cả timeout và 5xx.
- **Contract test** cho mỗi adapter; sandbox thật chạy nightly hoặc thủ công.

## 3. Chọn giữa hai nhà cung cấp theo gì?

| Tiêu chí | Hỏi gì |
|---|---|
| Bảo mật | PCI DSS, cách ký callback |
| Độ tin cậy | SLA, lịch sử sự cố |
| Vận hành | API truy vấn, file đối soát, thời gian settlement |
| Chi phí | Phí tổng |
| Phát triển | Chất lượng sandbox, hỗ trợ |

Ghi **ADR** kèm ngày lấy số liệu.

## Câu hỏi nối tiếp

- **Gọi nhà cung cấp trong transaction DB được không?** Không: giữ connection và lock trong lúc chờ mạng.
- **Chịu lỗi theo nhà cung cấp?** Mỗi nhà một timeout, bulkhead, circuit breaker và metric riêng.
- **Bẫy:** "Dùng thẳng SDK và DTO của nhà cung cấp cho nhanh." Đến lúc đổi thì phải sửa khắp codebase.

::::deep[Chạy hai nhà cung cấp song song khi chuyển đổi]
Có interface chung thì chuyển nhà cung cấp như một lần deploy canary: **routing theo phần trăm** (ví dụ 5% giao dịch mới đi qua adapter mới), so tỉ lệ thành công, latency, lỗi chữ ký và kết quả đối soát giữa hai bên, rồi tăng dần. Giao dịch đang dở vẫn kết thúc ở nhà cung cấp cũ, vì callback và truy vấn phải đi đúng nơi đã tạo.
::::
