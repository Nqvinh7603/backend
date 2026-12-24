---
title: "Adapter pattern là gì, khác Facade, Decorator và anti-corruption layer thế nào?"
level: mid
access: pro
order: 420
subtopic: structural-patterns
tags: [adapter, structural-pattern, integration]
posts: [adapter-va-factory-pattern, clean-code-loi-boundary-va-refactor]
related: [hexagonal-ports-and-adapters, ddd-bounded-context-integration, factory-method-vs-abstract-factory, proxy-vs-decorator-pattern]
quiz:
  question: "Adapter gọi API cổng thanh toán và bị timeout. Adapter nên trả kết quả thanh toán nào?"
  options:
    - "FAILED, để client thử thanh toán lại ngay"
    - "UNKNOWN, rồi đối soát trạng thái giao dịch trước khi quyết định"
    - "SUCCESS, vì timeout thường xảy ra sau khi cổng đã trừ tiền"
    - "Ném thẳng exception của SDK vendor lên tầng nghiệp vụ"
  answer: 1
  why: "Timeout không cho biết cổng đã trừ tiền hay chưa, nên là UNKNOWN và cần đối soát. Coi là FAILED rồi thử lại có thể trừ tiền khách hai lần."
  wrong:
    - "Cổng có thể đã trừ tiền rồi; báo FAILED và thử lại ngay dễ trừ tiền khách hai lần."
    - "Timeout cũng xảy ra khi request chưa tới cổng; báo SUCCESS thì có thể giao hàng mà chưa thu tiền."
    - "Adapter có nhiệm vụ giấu SDK vendor; để exception của nó lọt lên thì nghiệp vụ dính chặt vào vendor."
---

## Trả lời ngắn

**Adapter** đổi interface của SDK bên ngoài sang **interface code mình cần**. **Facade** làm gọn nhiều class, **Decorator** giữ interface và **thêm hành vi**.

```mermaid
flowchart TD
  D["Code nghiệp vụ"] -->|"gọi interface của mình"| P["Port của domain"]
  P --> R["Decorator: retry, log"]
  R --> A["Adapter"]
  A -->|"dịch type, exception"| S["SDK nhà cung cấp"]
```

**3 ý phải nói:**

1. Adapter đổi interface, Decorator thêm hành vi.
2. Kiểu dữ liệu của vendor không lọt ra ngoài adapter.
3. Thanh toán timeout là UNKNOWN, không phải thất bại.

## 1. Bốn thứ khác nhau thế nào?

Adapter giống **cục chuyển đổi ổ cắm**: phích cắm vẫn thế, chỉ đổi cho vừa ổ.

| Pattern | Interface vào/ra | Mục đích |
|---|---|---|
| Adapter | khác nhau | làm cho tương thích |
| Facade | mới, gọn hơn | giấu nhiều class phức tạp |
| Decorator | giống nhau | thêm retry, log, cache |
| ACL (anti-corruption layer) | dịch cả mô hình | chặn khái niệm hệ ngoài lọt vào |

## 2. Bọc SDK nhà cung cấp thế nào?

```java
class StripeGatewayAdapter implements PaymentGateway {   // interface của mình
    public ChargeResult charge(OrderId id, Money amount) {
        try { return ChargeResult.approved(stripe.create(toParams(id, amount)).getId()); }
        catch (CardException e) { return ChargeResult.declined(e.getDeclineCode()); }
        catch (ApiConnectionException e) { return ChargeResult.unknown(id); }
    }
}
```

Đổi vendor hay nâng SDK chỉ sửa một class này.

## 3. Timeout thì adapter trả gì?

Không trả "thất bại", vì tiền có thể đã bị trừ.
- Trả **UNKNOWN**, rồi đối soát: hỏi lại trạng thái giao dịch hoặc chờ webhook.
- Thử lại thì dùng **cùng idempotency key** (mã chống làm hai lần).
- Timeout và circuit breaker đặt ở **decorator** bọc quanh adapter.

## Câu hỏi nối tiếp

- **Ví dụ trong JDK?** `InputStreamReader` là adapter (byte sang char), `BufferedInputStream` là decorator.
- **Object adapter hay class adapter?** Gần như luôn object adapter: giữ SDK làm field thay vì `extends`.
- **Bẫy:** "Timeout nghĩa là giao dịch thất bại." Với thanh toán, timeout là chưa biết kết quả.
