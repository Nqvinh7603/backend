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
    - "Adapter có nhiệm vụ giấu SDK vendor; để exception của nó lọt lên thì nghiệp vụ phụ thuộc chặt vào vendor."
---

## Trả lời ngắn

Adapter đổi interface của SDK ngoài sang interface code mình cần. Facade giấu nhiều class sau một interface gọn. Decorator giữ nguyên interface, thêm hành vi.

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
3. Thanh toán timeout là UNKNOWN, chưa kết luận thất bại.

## 1. Adapter dịch kết quả và exception của SDK Stripe

Thẻ của khách bị từ chối, SDK ném `CardException`. Code đặt hàng chỉ cần một `ChargeResult` báo bị từ chối, nên adapter dịch ở giữa:

```java
class StripeGatewayAdapter implements PaymentGateway {   // interface của mình
    public ChargeResult charge(OrderId id, Money amount) {
        try { return ChargeResult.approved(stripe.create(toParams(id, amount)).getId()); }
        catch (CardException e) { return ChargeResult.declined(e.getDeclineCode()); }
        catch (ApiConnectionException e) { return ChargeResult.unknown(id); }
    }
}
```

`PaymentGateway` là interface của bạn. Đổi nhà cung cấp hay nâng SDK thì chỉ sửa class này.

## 2. Facade, Decorator và anti-corruption layer khác Adapter ở đâu

Adapter đổi interface có sẵn sang dạng bên gọi cần. Facade đưa ra một interface mới, gọn hơn, che nhiều class phía sau. Decorator giữ nguyên interface, nên thêm retry, log hay cache mà bên gọi không phải sửa.

Anti-corruption layer (ACL) rộng hơn: nó dịch cả mô hình để khái niệm của hệ ngoài không lọt vào domain. Nếu chỉ lệch tên method và kiểu dữ liệu, một adapter là đủ.

## 3. Timeout thanh toán trả UNKNOWN rồi đối soát

Kết nối đứt giữa chừng thì không ai biết cổng đã trừ tiền hay chưa. Báo thất bại lúc này, khách trả lại và có thể mất tiền hai lần.

Adapter trả UNKNOWN, sau đó hệ thống hỏi lại trạng thái giao dịch hoặc chờ webhook. Nếu gửi lại thì dùng đúng idempotency key cũ để cổng nhận ra cùng một giao dịch. Retry và circuit breaker nên đặt ở decorator bọc quanh adapter.

## Câu hỏi nối tiếp

- **Ví dụ trong JDK?** `InputStreamReader` là adapter (byte sang char), `BufferedInputStream` là decorator.
- **Object adapter hay class adapter?** Gần như luôn object adapter: giữ SDK làm field thay vì `extends`.
- **Bẫy:** Để `CardException` lọt lên tầng nghiệp vụ thì có adapter cũng như không: đổi vendor là phải sửa mọi chỗ đang catch nó.
