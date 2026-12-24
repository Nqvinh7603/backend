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
  why: "Một transaction sửa một aggregate; giữa các aggregate tham chiếu bằng id và eventual consistency. Sửa cả hai trong một transaction làm aggregate phình và gây lock contention."
  wrong:
    - "Sửa hai aggregate trong một transaction giữ lock rộng và lâu hơn, dễ tranh chấp. Quy tắc là mỗi transaction một aggregate."
    - "Tồn kho được nhiều đơn dùng chung và có vòng đời riêng, nên không thể nằm trong một `Order`."
    - "Aggregate tham chiếu nhau bằng id. Giữ object rồi sửa thẳng là đi vòng qua root của `Inventory`, bỏ qua quy tắc của nó."
---

## Trả lời ngắn

**Entity** bằng nhau khi **cùng id**; **value object** bằng nhau khi **mọi giá trị bằng nhau**. **Aggregate** là cụm object có **một cửa vào** là root.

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

## 1. Ba khái niệm khác nhau thế nào?

Giống người và tiền: hai người trùng tên vẫn là hai người (entity, có CMND); hai tờ 100 nghìn thì như nhau (value object).

| Khái niệm | Bằng nhau khi | Ví dụ |
|---|---|---|
| Entity | cùng id | `Order`, `Customer` |
| Value object | cùng mọi giá trị, immutable | `Money`, `Address` |
| Aggregate | là một cụm, sửa qua root | `Order` + các `OrderLine` |

## 2. Root giữ quy tắc thế nào?

```java
public void addLine(ProductId p, int qty, Money price) {     // trong Order (root)
    if (status != OrderStatus.DRAFT) throw new OrderNotEditableException(id);
    if (lines.size() >= 100) throw new TooManyLinesException(id);
    lines.add(new OrderLine(p, qty, price));
}
```

Không ai sửa `lines` từ bên ngoài, nên quy tắc luôn đúng.

## 3. Vẽ ranh giới aggregate thế nào?

- **Bao quanh quy tắc phải đúng ngay** (tổng tiền = tổng các dòng), không theo foreign key.
- **Aggregate nhỏ**: `Customer` không chứa mọi `Order`, nếu không sẽ tranh lock và load chậm.
- **Tham chiếu aggregate khác bằng id**; đặt hàng xong phát event để `Inventory` trừ tồn trong transaction riêng.

## Câu hỏi nối tiếp

- **Ánh xạ JPA thế nào?** Value object dùng `@Embeddable`; chỉ aggregate root có repository.
- **Hai người cùng sửa một aggregate?** Optimistic locking với `@Version` trên root.
- **Bẫy:** "Aggregate = bảng cha và các bảng con theo ERD." Ranh giới đến từ quy tắc nghiệp vụ, không từ foreign key.
