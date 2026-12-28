---
title: "Owning side trong quan hệ JPA là gì? mappedBy dùng để làm gì?"
level: junior
access: pro
order: 310
subtopic: relationships
tags: [relationships, mappedby, foreign-key]
posts: [jpa-quan-he-va-persistence-context]
related: [jpa-cascade-remove-vs-orphan-removal, jpa-many-to-many-vs-join-entity, jpa-fetch-type-lazy-vs-eager]
quiz:
  question: "`Order.items` là phía `mappedBy`, `OrderItem.order` là `@ManyToOne`, cột cho phép null. Chỉ gọi `order.getItems().add(item)` rồi lưu (có cascade). `order_id` của item là gì?"
  options:
    - "Đúng id của order, vì Hibernate tự đồng bộ hai phía"
    - "Lỗi vì `mappedBy` cấm thêm phần tử vào collection"
    - "Hibernate chạy thêm một UPDATE để điền `order_id`"
    - "`null`, vì khi ghi Hibernate chỉ đọc phía owning `item.order`"
  answer: 3
  why: "Hibernate bỏ qua inverse side khi ghi; chỉ `item.order` quyết định foreign key. Dùng helper method set cả hai phía."
  wrong:
    - "Hibernate không tự đồng bộ hai phía. Code phải tự gọi `item.setOrder(order)`, thường qua một helper method."
    - "Thêm vào collection `mappedBy` hoàn toàn hợp lệ, không lỗi gì; chỉ là nó không quyết định foreign key."
    - "UPDATE thêm chỉ xuất hiện khi collection là owning side (`@OneToMany` kèm `@JoinColumn`). Phía `mappedBy` bị bỏ qua khi ghi."
---

## Trả lời ngắn

Phía giữ foreign key là owning side, thường là `@ManyToOne`. Khi ghi, Hibernate chỉ đọc phía này. `mappedBy` đánh dấu phía còn lại.

```mermaid
flowchart TD
  O["Order<br/>@OneToMany mappedBy"] -->|"bị bỏ qua khi ghi"| T["bảng order_item<br/>cột order_id"]
  I["OrderItem<br/>@ManyToOne"] -->|"ghi khoá ngoại"| T
```

**3 ý phải nói:**

1. Foreign key ở bảng phía "n", phía đó là owning side.
2. `mappedBy` đặt ở phía không có foreign key.
3. Viết helper method set cả hai phía.

## 1. Chỉ sửa phía `mappedBy` thì `order_id` là null

```java
order.getItems().add(item);   // chỉ sửa phía mappedBy
// thiếu item.setOrder(order) → order_id = null
```

Item được INSERT nhờ cascade, nhưng cột `order_id` trống. Dưới DB chỉ có một cột nối hai bảng, trong khi Java có tới hai chỗ nói về nó: `order.items` và `item.order`. Hibernate phải chọn một chỗ để tin, và nó tin `item.order` vì field đó ứng với cột `order_id`. Cột khai `NOT NULL` thì câu INSERT lỗi luôn, còn dễ phát hiện hơn.

## 2. Viết helper method set cả hai phía

Đừng để người gọi phải nhớ. Cho `Order` một method `addItem` và gọi nó ở mọi nơi:

```java
@Entity class Order {
    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL)
    private List<OrderItem> items = new ArrayList<>();
    public void addItem(OrderItem i) { items.add(i); i.setOrder(this); }   // set cả hai phía
}
```

`i.setOrder(this)` quyết định cột trong DB. `items.add(i)` để code phía sau trong cùng transaction nhìn vào đơn là thấy ngay item mới. Chữ `"order"` trong `mappedBy` là tên field bên `OrderItem`.

## 3. Foreign key nằm ở bảng nào theo từng quan hệ

| Annotation | Ví dụ | Foreign key |
|---|---|---|
| `@OneToOne` | User ↔ Profile | bảng phụ thuộc, có `UNIQUE` |
| `@ManyToOne` / `@OneToMany` | Order → OrderItem | bảng phía "n" |
| `@ManyToMany` | Student ↔ Course | bảng trung gian |

## Câu hỏi nối tiếp

- **`@OneToMany` một chiều có gì dở?** Nó sinh thêm bảng nối, hoặc thêm câu UPDATE nếu dùng `@JoinColumn`. Map hai chiều với `@ManyToOne` làm owning gọn hơn.
- **Có bắt buộc map hai chiều không?** Không. Nhiều khi chỉ cần `@ManyToOne`, lúc cần danh sách item thì query theo `order_id`.
- **Bẫy:** Nhiều người đặt `mappedBy` ở phía có foreign key vì nghe như "được map bởi cột này". Nó phải nằm ở phía không có cột.
