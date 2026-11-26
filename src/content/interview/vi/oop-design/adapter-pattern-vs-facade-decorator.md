---
title: "Adapter pattern là gì, khác Facade, Decorator và anti-corruption layer thế nào?"
level: mid
access: pro
order: 190
tags: [adapter, structural-pattern, integration]
posts: [adapter-va-factory-pattern, clean-code-loi-boundary-va-refactor]
related: [hexagonal-ports-and-adapters, ddd-bounded-context-integration, factory-method-vs-abstract-factory]
---

## Trả lời ngắn

Adapter chuyển interface của một thứ có sẵn (thường là SDK bên thứ ba) sang interface mà code của mình mong đợi, như đầu chuyển phích cắm. Facade đơn giản hoá một subsystem phức tạp bằng một interface gọn hơn; Decorator giữ nguyên interface nhưng thêm hành vi (retry, log, cache); anti-corruption layer (ACL) là adapter ở cấp mô hình — dịch cả khái niệm và ngôn ngữ của hệ thống ngoài để không "nhiễm" vào domain của mình.

## Giải thích sâu

| Pattern | Interface vào/ra | Mục đích |
|---|---|---|
| Adapter | Khác nhau | Làm cho tương thích |
| Facade | Mới, đơn giản hơn | Giấu độ phức tạp của nhiều class |
| Decorator | Giống nhau | Thêm hành vi, xếp chồng được |
| ACL | Dịch mô hình | Bảo vệ bounded context |

### Bọc SDK nhà cung cấp
```java
public interface PaymentGateway {                 // ngôn ngữ của domain mình
    ChargeResult charge(OrderId id, Money amount, IdempotencyKey key);
}
class StripeGatewayAdapter implements PaymentGateway {
    public ChargeResult charge(OrderId id, Money amount, IdempotencyKey key) {
        try {
            var pi = stripe.paymentIntents().create(toParams(id, amount), opts(key));
            return ChargeResult.approved(pi.getId());
        } catch (CardException e) { return ChargeResult.declined(e.getDeclineCode()); }
          catch (ApiConnectionException e) { return ChargeResult.unknown(id); }
    }
}
```
Lợi ích: kiểu dữ liệu của vendor không lọt ra ngoài adapter; đổi vendor hoặc nâng version SDK chỉ sửa một chỗ; test domain bằng fake.

### Timeout thì adapter trả gì?
Không trả "thất bại": tiền có thể đã bị trừ. Trả trạng thái **UNKNOWN/PENDING**, lưu lại để đối soát (query trạng thái giao dịch, chờ webhook/IPN), và retry với cùng idempotency key. Phân biệt rõ: lỗi nghiệp vụ (thẻ bị từ chối), lỗi tạm thời (5xx, retry được), và không rõ kết quả.

### Learning test
Trước khi viết adapter, viết vài test gọi thẳng SDK (sandbox) để học cách nó thật sự hành xử. Khi nâng version SDK, chạy lại bộ test này để phát hiện thay đổi hành vi.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ví dụ JDK: `Arrays.asList` (adapter), `InputStreamReader` (adapter byte sang char), `BufferedInputStream` (decorator).
- Trong hexagonal architecture, mọi adapter ra ngoài là hiện thực của một port.
- Senior: ánh xạ exception của vendor sang lỗi domain có ý nghĩa, đặt timeout/circuit breaker ở decorator.
- **Hiểu lầm thường gặp:** "Timeout nghĩa là giao dịch thất bại". Với thanh toán, timeout là kết quả chưa biết.
