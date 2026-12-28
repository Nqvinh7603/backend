---
title: "Entity, value object và aggregate trong DDD là gì? Thiết kế ranh giới aggregate thế nào?"
level: mid
access: pro
order: 810
subtopic: ddd
tags: [ddd, aggregate, value-object]
posts: [ddd-va-cau-truc-package]
related: [ddd-application-vs-domain-service, ddd-bounded-context-integration, domain-model-vs-jpa-entity]
quiz:
  question: "Đặt hàng cần tạo aggregate `Order` và trừ tồn ở aggregate `Inventory`. Theo quy tắc aggregate, nên làm thế nào?"
  options:
    - "Một transaction sửa cả hai để luôn nhất quán tức thời"
    - "Gộp `Inventory` vào `Order` thành một aggregate lớn"
    - "Mỗi transaction sửa một aggregate, cái còn lại cập nhật qua event"
    - "`Order` giữ tham chiếu object tới `Inventory` và sửa thẳng nó"
  answer: 2
  why: "Một transaction sửa một aggregate; giữa các aggregate tham chiếu bằng id và eventual consistency. Sửa cả hai trong một transaction làm ranh giới quá rộng và gây lock contention."
  wrong:
    - "Sửa hai aggregate trong một transaction giữ lock rộng và lâu hơn, dễ tranh chấp. Quy tắc là mỗi transaction một aggregate."
    - "Tồn kho được nhiều đơn dùng chung và có vòng đời riêng, nên không thể nằm trong một `Order`."
    - "Aggregate tham chiếu nhau bằng id. Giữ object rồi sửa thẳng là đi vòng qua root của `Inventory`, bỏ qua quy tắc của nó."
---

## Trả lời ngắn

Entity bằng nhau khi cùng id, value object bằng nhau khi mọi giá trị bằng nhau. Aggregate là cụm object chỉ sửa được qua một object gốc, gọi là root.

```mermaid
flowchart TD
  X["Code bên ngoài"] -->|"chỉ gọi qua root"| R["Order: aggregate root"]
  R --> L["OrderLine: entity"]
  R --> V["Money: value object"]
  R -->|"tham chiếu bằng id"| C["Customer: aggregate khác"]
```

**3 ý phải nói:**

1. Entity so bằng id, value object so bằng giá trị.
2. Mọi thay đổi đi qua aggregate root.
3. Một transaction chỉ sửa một aggregate.

## 1. `Order` so bằng id, `Money` so bằng giá trị

Đơn 1001 đổi địa chỉ giao hàng vẫn là đơn 1001, nên `Order` là entity. Hai object `Money` cùng 100.000 đồng thì dùng cái nào cũng được, nên `Money` là value object. Value object nên immutable: cần số tiền khác thì tạo object mới.

`Order` cùng các `OrderLine` của nó tạo thành một aggregate, với `Order` là root.

## 2. `addLine` trên root giữ quy tắc của đơn hàng

```java
public void addLine(ProductId p, int qty, Money price) {     // trong Order (root)
    if (status != OrderStatus.DRAFT) throw new OrderNotEditableException(id);
    if (lines.size() >= 100) throw new TooManyLinesException(id);
    lines.add(new OrderLine(p, qty, price));
}
```

Đơn đã chốt hoặc đã đủ 100 dòng thì không thêm được nữa. `Order` cũng không được trả `lines` ra dưới dạng list sửa được. Chỉ cần một chỗ gọi `order.getLines().add(...)` là hai câu kiểm tra trên bị bỏ qua.

## 3. Ranh giới aggregate theo quy tắc phải đúng ngay

Tổng tiền phải bằng tổng các dòng ngay lúc lưu, nên `Order` và `OrderLine` ở chung. `Customer` thì không có quy tắc nào như vậy với mọi đơn cũ. Gộp vào thì load chậm và hai đơn của cùng khách tranh lock, nên `Order` chỉ giữ `customerId`.

Tồn kho cũng là aggregate riêng. Đặt hàng xong, `Order` phát event và `Inventory` trừ tồn trong transaction khác. Đổi lại, tồn kho cập nhật trễ một chút và bạn phải có bước xử lý khi hết hàng.

## Câu hỏi nối tiếp

- **Ánh xạ JPA thế nào?** Value object dùng `@Embeddable`; chỉ aggregate root có repository.
- **Hai người cùng sửa một aggregate?** Optimistic locking với `@Version` trên root.
- **Bẫy:** Nhìn ERD rồi gom bảng cha với mọi bảng con thành một aggregate. Foreign key chỉ cho biết dữ liệu liên quan nhau, không cho biết cái gì phải đúng cùng lúc.
