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

Strategy đặt mỗi cách tính sau một interface chung, để code gọi không phải `if/else` theo loại. Trong Spring, mỗi strategy là một bean và một registry chọn bean theo key.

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

## 1. Tách công thức phí ship mỗi hãng thành một class

Gói 3 kg gửi GHN hết 16.000 đồng, gửi Viettel Post (VTP) hết 17.400 đồng. Code đang tính thế này:

```java
if (carrier == GHN)       fee = weight * 2000 + 10_000;
else if (carrier == VTP)  fee = weight * 1800 + 12_000;   // thêm J&T: lại sửa class này
```

Ký hợp đồng với J&T thì thêm một nhánh, rồi test lại cả GHN và VTP vì chúng nằm chung method. Tách mỗi hãng thành một class `@Component` cùng implement `ShippingFee` thì J&T là một file mới, công thức cũ không bị đụng tới.

## 2. Registry gom các bean Strategy theo hãng

Spring inject được cả danh sách bean cùng kiểu, nên registry chỉ việc xếp chúng vào `Map`:

```java
ShippingFeeRegistry(List<ShippingFee> all) {
    byCarrier = all.stream().collect(toUnmodifiableMap(ShippingFee::carrier, s -> s));   // trùng key: lỗi lúc startup
}
ShippingFee get(Carrier c) {
    return Optional.ofNullable(byCarrier.get(c)).orElseThrow(() -> new UnsupportedCarrierException(c));
}
```

Việc chọn hãng vẫn còn, nhưng giờ nằm ở một chỗ. Nơi nào cần phí thì gọi `registry.get(carrier)`, đừng `switch` lại.

## 3. Bean Strategy giữ field `currentOrder` gây race condition

Bean strategy là singleton, mọi request dùng chung. Request A gán `currentOrder`, request B gán đè, rồi A tính phí cho đơn của B. Truyền đơn hàng qua tham số thì hết lỗi này. Field không đổi sau khi tạo, như config, thì vẫn dùng được.

Nếu chỉ có vài công thức ngắn, ít đổi và không cần bean nào khác, một enum có method là đủ, khỏi cần registry.

## Câu hỏi nối tiếp

- **Strategy khác lambda thế nào?** Lambda là cách viết gọn một strategy: `Comparator` truyền vào `sort` chính là strategy.
- **Inject `Map<String, ShippingFee>` theo tên bean được không?** Được, nhưng key là chuỗi, gõ sai tới lúc chạy mới biết. Để strategy tự khai `carrier()` an toàn hơn.
- **Bẫy:** Khoe rằng dùng Strategy là hết `if` thì dễ bị hỏi vặn ai chọn strategy. Vẫn phải có một chỗ chọn, ở đây là registry.
