---
title: "Adapter pattern là gì, khác Facade, Decorator và anti-corruption layer thế nào?"
level: mid
access: pro
order: 430
subtopic: structural-behavioral-patterns
tags: [adapter, structural-pattern, integration]
posts: [adapter-va-factory-pattern, clean-code-loi-boundary-va-refactor]
related: [hexagonal-ports-and-adapters, ddd-bounded-context-integration, factory-method-vs-abstract-factory, proxy-vs-decorator-pattern]
---

## Trả lời ngắn

**Adapter** chuyển interface của một thứ có sẵn (thường là SDK bên thứ ba) sang **interface mà code của mình mong đợi**, như đầu chuyển phích cắm. **Facade** đơn giản hoá một subsystem phức tạp bằng interface gọn hơn; **Decorator** giữ nguyên interface nhưng **thêm hành vi** (retry, log, cache); **anti-corruption layer** (ACL, lớp chống "nhiễm") là adapter ở **cấp mô hình**: dịch cả khái niệm và ngôn ngữ của hệ thống ngoài để không lọt vào domain của mình.

## 1. Bốn thứ khác nhau thế nào?

| Pattern | Interface vào/ra | Mục đích |
|---|---|---|
| Adapter | khác nhau | làm cho tương thích |
| Facade | mới, đơn giản hơn | giấu độ phức tạp của nhiều class |
| Decorator | giống nhau | thêm hành vi, xếp chồng được |
| ACL | dịch mô hình | bảo vệ bounded context |

## 2. Bọc SDK nhà cung cấp thế nào?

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

- **Kiểu dữ liệu của vendor** không lọt ra ngoài adapter.
- **Đổi vendor hoặc nâng SDK**: chỉ sửa một chỗ.
- **Test domain** bằng fake.

## 3. Timeout thì adapter trả gì?

**Không trả "thất bại"**: tiền có thể đã bị trừ.
- Trả trạng thái **UNKNOWN/PENDING**, lưu lại để đối soát (query trạng thái giao dịch, chờ webhook/IPN).
- **Retry với cùng idempotency key**.
- Phân biệt ba loại: **lỗi nghiệp vụ** (thẻ bị từ chối), **lỗi tạm thời** (5xx, retry được), **không rõ kết quả**.

## 4. Learning test là gì?

Trước khi viết adapter, viết vài test **gọi thẳng SDK** (sandbox) để học nó thật sự hành xử ra sao. Khi nâng version SDK, chạy lại bộ test này để phát hiện thay đổi hành vi.

## Tóm tắt

- Adapter: đổi interface cho khớp. Facade: đơn giản hoá. Decorator: thêm hành vi, cùng interface.
- ACL: adapter ở cấp mô hình, giữ domain sạch.
- Vendor type không lọt khỏi adapter; map exception sang lỗi domain.
- Thanh toán timeout = UNKNOWN, không phải thất bại.

## Câu hỏi nối tiếp

- **Ví dụ trong JDK và Spring?** `Arrays.asList` (adapter), `InputStreamReader` (adapter byte sang char), `BufferedInputStream` (decorator); `HandlerAdapter` của Spring MVC cho `DispatcherServlet` gọi mọi kiểu controller theo một cách.
- **Adapter có vi phạm Open/Closed không?** Không. Thêm vendor = thêm adapter mới, code nghiệp vụ không đổi. Vendor đổi API thì phải sửa adapter, nhưng thay đổi **dừng lại ở một class** thay vì lan khắp hệ thống; đó chính là mục tiêu của OCP.
- **Object adapter hay class adapter?** Gần như luôn object adapter (giữ SDK làm field, composition); class adapter (`extends` class của vendor) làm lộ method vendor và chỉ kế thừa được một class.
- **Liên quan hexagonal architecture?** Mọi adapter ra ngoài là hiện thực của một port.
- **Timeout/circuit breaker đặt ở đâu?** Ở decorator bọc quanh adapter.
- **Bẫy:** "Timeout nghĩa là giao dịch thất bại." Với thanh toán, timeout là kết quả chưa biết.
