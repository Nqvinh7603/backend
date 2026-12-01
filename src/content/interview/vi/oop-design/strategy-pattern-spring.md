---
title: "Strategy pattern là gì? Trong Spring bạn chọn strategy theo request thế nào?"
level: junior
access: free
order: 410
subtopic: structural-behavioral-patterns
tags: [strategy, behavioral-pattern, spring]
posts: [design-pattern-qua-refactor]
related: [open-closed-principle, template-method-vs-strategy, factory-method-vs-abstract-factory]
quiz:
  question: "Strategy `ShippingFeeCalculator` là bean singleton, có field `currentOrder` được gán mỗi lần tính phí. Vấn đề gì?"
  options:
    - "Không sao, mỗi strategy chỉ phục vụ một hãng vận chuyển"
    - "Bean dùng chung giữa các request, nên strategy phải stateless"
    - "Phải đổi sang enum, vì strategy không được có field"
    - "Spring báo lỗi lúc khởi động vì bean có state"
  answer: 1
  why: "Strategy là bean singleton dùng chung cho mọi request, nên field gán theo request bị ghi đè lẫn nhau. Một strategy cho một hãng không có nghĩa một request mỗi lúc."
---

## Trả lời ngắn

**Strategy** đóng gói **từng thuật toán thay thế được** sau một interface chung, để code gọi **không cần `if/else` theo loại** (phí vận chuyển GHN, GHTK; giảm giá theo voucher). Trong Spring, **mỗi strategy là một bean**, chọn qua một **registry theo key**.

```mermaid
flowchart TD
  L["Spring inject list Strategy"] --> R["Registry: Map theo key<br/>check trùng lúc startup"]
  Q["Request: carrier GHN"] --> R
  R --> G["Strategy GHN"]
  G --> F["Phí vận chuyển"]
```

**3 ý phải nói:**

1. Strategy = **thuật toán thay thế được** sau một interface, bỏ `if/else` theo loại.
2. Spring: **`List<Strategy>` → `Map` theo key**, validate trùng lúc startup; **một chỗ chọn duy nhất**, không `switch` rải rác.
3. Strategy là bean singleton nên phải **stateless**; nhỏ và cố định thì **enum có method** là đủ.

## 1. Vì sao `if/else` theo loại là vấn đề?

```java
if (carrier == GHN)        fee = weight * 2000 + 10_000;
else if (carrier == VTP)   fee = weight * 1800 + 12_000;
else if (carrier == GRAB)  fee = weight * 5000 + 5_000;   // thêm J&T: lại sửa class này
```

- Mỗi đơn vị mới phải **mở class cũ ra sửa**, vi phạm Open/Closed.
- Class phình to, test một nhánh phải dựng cả class.
- Với Strategy, thêm đơn vị = **thêm một class `@Component`**, registry tự nhận.

## 2. Registry strategy trong Spring viết thế nào?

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

## 3. Quyết định "dùng strategy nào" nằm ở đâu?

Strategy **không xoá quyết định**, nó **dời quyết định về một chỗ duy nhất**:
- registry/factory ở rìa;
- cấu hình;
- hoặc chính dữ liệu (cột `carrier` của đơn).

Phần còn lại chỉ thấy interface. Đừng để mỗi nơi tự `switch` chọn strategy: đó là phân tán lại.

## 4. Strategy có state trong bean Spring thì sao?

- Bean là **singleton dùng chung giữa mọi thread**.
- Strategy giữ field kiểu `currentOrder` sẽ **race giữa các request**.
- Giữ strategy **stateless**, truyền dữ liệu qua tham số; cần state thì tạo object mới mỗi lần (factory) hoặc dùng prototype scope.

## 5. Khi nào enum có method là đủ?

Khi số strategy **nhỏ, cố định, logic ngắn, không cần dependency** (bean khác):

```java
enum Rounding {
    UP { BigDecimal apply(BigDecimal x) { ... } },
    HALF_EVEN { BigDecimal apply(BigDecimal x) { ... } };
    abstract BigDecimal apply(BigDecimal x);
}
```

Cần tiêm repository/HTTP client, hoặc cho module khác thêm vào, thì dùng bean.

## Câu hỏi nối tiếp

- **Strategy khác lambda thế nào?** Gần như một lambda có tên: logic một dòng thì `Function`/`Comparator` đã là strategy.
- **Ví dụ trong JDK?** `Comparator` truyền vào `list.sort(...)` (thuật toán sắp cố định, tiêu chí so sánh thay được), `RejectedExecutionHandler` của `ThreadPoolExecutor`; mỗi `Predicate` truyền vào `filter` cũng là một strategy.
- **Tiêm `Map<String, ShippingFee>` theo tên bean được không?** Được, Spring tự điền map với key là tên bean. Nhưng key gắn vào tên bean (`@Component("GHN")`), gõ sai không ai báo; để strategy tự khai báo key như trên thì kiểu an toàn hơn và bắt trùng lúc startup.
- **Refactor `if/else` sang strategy thế nào?** Dần dần, giữ characterization test, không đổi nghiệp vụ cùng lúc.
- **Bẫy:** "Có Strategy thì không còn `if`." Vẫn còn một chỗ chọn; mục tiêu là chỉ còn đúng một chỗ đó.
