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

**Strategy** đóng gói **từng thuật toán thay thế được cho nhau** sau một interface chung, để code gọi **không cần `if/else` theo loại**. Ví dụ backend: phí vận chuyển theo đơn vị (GHN, GHTK), giảm giá theo loại voucher. Trong Spring, **mỗi strategy là một bean**; tiêm **`List<Strategy>`** vào một registry, dựng **`Map` theo key**, rồi chọn theo dữ liệu của request.

## 1. Registry strategy trong Spring viết thế nào?

```java
public interface ShippingFee { Carrier carrier(); Money calculate(Parcel p); }

@Component
class ShippingFeeRegistry {
    private final Map<Carrier, ShippingFee> byCarrier;
    ShippingFeeRegistry(List<ShippingFee> all) {
        this.byCarrier = all.stream()
            .collect(Collectors.toUnmodifiableMap(ShippingFee::carrier, s -> s));   // trùng key: lỗi lúc startup
    }
    ShippingFee get(Carrier c) {
        var s = byCarrier.get(c);
        if (s == null) throw new UnsupportedCarrierException(c);
        return s;
    }
}
```

## 2. Quyết định "dùng strategy nào" nằm ở đâu?

Strategy **không xoá quyết định**, nó **dời quyết định về một chỗ duy nhất**:
- registry/factory ở rìa;
- cấu hình;
- hoặc chính dữ liệu (cột `carrier` của đơn).

Phần còn lại chỉ thấy interface. Đừng để mỗi nơi tự `switch` chọn strategy: đó là phân tán lại.

## 3. Strategy có state trong bean Spring thì sao?

- Bean là **singleton dùng chung giữa mọi thread**.
- Strategy giữ field kiểu `currentOrder` sẽ **race giữa các request**.
- Giữ strategy **stateless**, truyền dữ liệu qua tham số; cần state thì tạo object mới mỗi lần (factory) hoặc dùng prototype scope.

## 4. Khi nào enum có method là đủ?

Khi số strategy **nhỏ, cố định, logic ngắn, không cần dependency** (bean khác):

```java
enum Rounding {
    UP { BigDecimal apply(BigDecimal x) { ... } },
    HALF_EVEN { BigDecimal apply(BigDecimal x) { ... } };
    abstract BigDecimal apply(BigDecimal x);
}
```

Cần tiêm repository/HTTP client, hoặc cho module khác thêm vào, thì dùng bean.

## Tóm tắt

- Strategy = thuật toán thay thế được sau một interface.
- Spring: `List<Strategy>` → `Map` theo key, validate trùng lúc startup.
- Một chỗ chọn duy nhất; không `switch` rải rác.
- Strategy stateless; nhỏ và cố định thì enum là đủ.

## Câu hỏi nối tiếp

- **Strategy khác lambda thế nào?** Gần như một lambda có tên: logic một dòng thì `Function`/`Comparator` đã là strategy.
- **Ví dụ trong JDK?** `Comparator`, `RejectedExecutionHandler` của `ThreadPoolExecutor`.
- **Refactor `if/else` sang strategy thế nào?** Dần dần, giữ characterization test, không đổi nghiệp vụ cùng lúc.
- **Bẫy:** "Có Strategy thì không còn `if`." Vẫn còn một chỗ chọn; mục tiêu là chỉ còn đúng một chỗ đó.
