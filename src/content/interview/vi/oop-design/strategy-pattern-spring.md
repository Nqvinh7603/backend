---
title: "Strategy pattern là gì? Trong Spring bạn chọn strategy theo request thế nào?"
level: junior
access: free
order: 200
tags: [strategy, behavioral-pattern, spring]
posts: [design-pattern-qua-refactor]
related: [open-closed-principle, template-method-vs-strategy, factory-method-vs-abstract-factory]
---

## Trả lời ngắn

Strategy đóng gói từng thuật toán thay thế được cho nhau sau một interface chung, để code gọi không cần `if/else` theo loại. Ví dụ backend: tính phí vận chuyển theo đơn vị (GHN, GHTK), tính giảm giá theo loại voucher. Trong Spring, mỗi strategy là một bean; tiêm `List<Strategy>` vào một registry, dựng `Map` theo key, rồi chọn theo dữ liệu của request.

## Giải thích sâu

```java
public interface ShippingFee { Carrier carrier(); Money calculate(Parcel p); }

@Component
class ShippingFeeRegistry {
    private final Map<Carrier, ShippingFee> byCarrier;
    ShippingFeeRegistry(List<ShippingFee> all) {
        this.byCarrier = all.stream()
            .collect(Collectors.toUnmodifiableMap(ShippingFee::carrier, s -> s)); // trùng key -> lỗi lúc startup
    }
    ShippingFee get(Carrier c) {
        var s = byCarrier.get(c);
        if (s == null) throw new UnsupportedCarrierException(c);
        return s;
    }
}
```

### Quyết định "dùng strategy nào" đi đâu?
Strategy không xoá quyết định, nó **dời** quyết định về một chỗ duy nhất: registry/factory ở rìa, hoặc cấu hình, hoặc chính dữ liệu (cột `carrier` của đơn). Phần còn lại của code chỉ thấy interface. Đừng để mỗi nơi tự `switch` chọn strategy — đó là phân tán lại.

### Strategy có state trong Spring bean
Bean là singleton dùng chung giữa mọi thread. Strategy giữ field kiểu `currentOrder` sẽ race giữa các request. Giữ strategy stateless, truyền dữ liệu qua tham số; nếu cần state, tạo object mới mỗi lần (factory) hoặc dùng prototype scope.

### Khi nào enum có method là đủ
Khi số strategy nhỏ, cố định, logic ngắn và không cần dependency (bean khác):
```java
enum Rounding { UP { BigDecimal apply(BigDecimal x) { ... } }, HALF_EVEN { ... }; abstract BigDecimal apply(BigDecimal x); }
```
Cần tiêm repository/HTTP client hoặc cho module khác thêm vào thì dùng bean.

## Mẹo trả lời / Câu hỏi nối tiếp

- Strategy ≈ một lambda có tên: với logic một dòng, `Function`/`Comparator` là strategy rồi.
- Ví dụ JDK: `Comparator`, `RejectedExecutionHandler` của `ThreadPoolExecutor`.
- Senior: refactor `if/else` dần sang strategy, giữ characterization test, không đổi nghiệp vụ cùng lúc.
- **Hiểu lầm thường gặp:** "Có Strategy thì không còn `if`". Vẫn còn một chỗ chọn; mục tiêu là chỉ còn một chỗ đó.
