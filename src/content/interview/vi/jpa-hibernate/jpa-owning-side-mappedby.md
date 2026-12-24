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

Phía giữ foreign key là **owning side** (thường là `@ManyToOne`); **chỉ phía này được ghi xuống DB**. **`mappedBy`** đánh dấu phía còn lại.

```mermaid
flowchart TD
  O["Order<br/>@OneToMany mappedBy"] -->|"bị bỏ qua khi ghi"| T["bảng order_item<br/>cột order_id"]
  I["OrderItem<br/>@ManyToOne"] -->|"ghi khoá ngoại"| T
```

**3 ý phải nói:**

1. Foreign key ở bảng phía "n", phía đó là owning side.
2. `mappedBy` đặt ở phía không có foreign key.
3. Viết helper method set cả hai phía.

## 1. Map hai chiều thế nào?

Giống phiếu hàng ghi số đơn: chỉ con số trên phiếu (owning) mới là thật; danh sách trong đơn chỉ để tiện xem.

```java
@Entity class Order {
    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL)
    private List<OrderItem> items = new ArrayList<>();
    public void addItem(OrderItem i) { items.add(i); i.setOrder(this); }   // set cả hai phía
}
```

## 2. Quên set phía owning thì sao?

```java
order.getItems().add(item);   // chỉ sửa phía mappedBy
// thiếu item.setOrder(order) → order_id = null
```

Hibernate bỏ qua phía `mappedBy` khi ghi, nên foreign key thành `null`.

## 3. Ba loại quan hệ đặt foreign key ở đâu?

| Annotation | Ví dụ | Foreign key |
|---|---|---|
| `@OneToOne` | User ↔ Profile | bảng phụ thuộc, có `UNIQUE` |
| `@ManyToOne` / `@OneToMany` | Order → OrderItem | bảng phía "n" |
| `@ManyToMany` | Student ↔ Course | bảng trung gian |

## Câu hỏi nối tiếp

- **`@OneToMany` một chiều có gì dở?** Sinh bảng nối thừa hoặc thêm câu UPDATE; hai chiều với `@ManyToOne` làm owning là gọn nhất.
- **`mappedBy` trỏ tới gì?** Tên field ở entity bên kia, không phải tên cột.
- **Bẫy:** "`mappedBy` nằm ở phía có foreign key." Ngược lại: nó nằm ở phía không có.
