---
title: "Strategy pattern là gì? Trong Spring bạn chọn strategy theo request thế nào?"
level: junior
access: pro
order: 510
subtopic: behavioral-patterns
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
  wrong:
    - "Một hãng vẫn có nhiều request cùng lúc; hai thread gán `currentOrder` đè lên nhau và tính phí nhầm đơn."
    - "Strategy vẫn có field được, miễn là không đổi sau khi tạo, như config hay dependency. Cái sai là field gán theo từng request."
    - "Spring không kiểm tra state của bean, app khởi động bình thường. Lỗi chỉ lộ khi có request đồng thời."
---

## Trả lời ngắn

**Strategy** gói **từng thuật toán thay thế được** sau một interface chung, để code gọi **không cần `if/else` theo loại** (phí ship GHN, GHTK). Spring: **mỗi strategy một bean**, chọn qua **registry theo key**.

```mermaid
flowchart TD
  L["Spring inject list Strategy"] --> R["Registry: Map theo key<br/>check trùng lúc startup"]
  Q["Request: carrier GHN"] --> R
  R --> G["Strategy GHN"]
  G --> F["Phí vận chuyển"]
```

**3 ý phải nói:**

1. Thêm loại mới là thêm một bean.
2. Chỉ một chỗ chọn strategy.
3. Strategy là singleton nên phải stateless.

## 1. Vì sao `if/else` theo loại là vấn đề?

Giống hộp đựng đầu vít: một tay cầm, thay đầu vít theo loại ốc, không cần mua cả cái tua vít mới.

```java
if (carrier == GHN)       fee = weight * 2000 + 10_000;
else if (carrier == VTP)  fee = weight * 1800 + 12_000;   // thêm J&T: lại sửa class này
```

Mỗi đơn vị mới phải mở class cũ ra sửa; với Strategy chỉ thêm một class `@Component`.

## 2. Registry trong Spring viết thế nào?

```java
ShippingFeeRegistry(List<ShippingFee> all) {
    byCarrier = all.stream().collect(toUnmodifiableMap(ShippingFee::carrier, s -> s));   // trùng key: lỗi lúc startup
}
ShippingFee get(Carrier c) {
    return Optional.ofNullable(byCarrier.get(c)).orElseThrow(() -> new UnsupportedCarrierException(c));
}
```

Strategy không xoá quyết định, nó **dời quyết định về một chỗ**; đừng để mỗi nơi tự `switch` lại.

## 3. Hai bẫy hay gặp?

- **Strategy có state**: bean singleton dùng chung mọi request; field như `currentOrder` sẽ bị ghi đè lẫn nhau. Truyền dữ liệu qua tham số.
- **Làm quá**: vài thuật toán nhỏ, cố định, không cần bean khác thì **enum có method** là đủ.

## Câu hỏi nối tiếp

- **Strategy khác lambda?** Gần như một lambda có tên: `Comparator` truyền vào `sort` là một strategy.
- **Tiêm `Map<String, ShippingFee>` theo tên bean được không?** Được, nhưng gõ sai tên bean không ai báo; để strategy tự khai báo key thì an toàn hơn.
- **Bẫy:** "Có Strategy thì không còn `if`." Vẫn còn một chỗ chọn; mục tiêu là chỉ còn đúng một chỗ.
