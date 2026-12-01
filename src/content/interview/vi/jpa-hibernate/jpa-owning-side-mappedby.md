---
title: "Owning side trong quan hệ JPA là gì? mappedBy dùng để làm gì?"
level: junior
access: free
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
  why: "Hibernate bỏ qua inverse side khi ghi; chỉ `item.order` quyết định khoá ngoại. Dùng helper method set cả hai phía."
---

## Trả lời ngắn

Trong quan hệ 1-n, **khoá ngoại nằm ở bảng phía "n"**; phía giữ khoá ngoại là **owning side** (thường là `@ManyToOne`), và **chỉ thay đổi ở owning side mới được ghi xuống DB**. **`mappedBy`** đánh dấu phía còn lại là **inverse side**.

```mermaid
flowchart TD
  O["Order<br/>@OneToMany mappedBy"] -->|"inverse: bỏ qua khi ghi"| T["bảng order_item<br/>cột order_id"]
  I["OrderItem<br/>@ManyToOne"] -->|"owning: ghi khoá ngoại"| T
  H["helper addItem<br/>set cả hai phía"] --> O
  H --> I
```

**3 ý phải nói:**

1. Khoá ngoại ở **bảng phía "n"**, phía đó là **owning side**; Hibernate **bỏ qua inverse side** khi ghi.
2. **`mappedBy`** đặt ở phía **không có khoá ngoại**; quên `item.setOrder(order)` thì `order_id = null`, nên dùng **helper method** đồng bộ hai phía.
3. **`@OneToMany` một chiều** sinh SQL dở (bảng join thừa hoặc UPDATE thêm); hai chiều với `@ManyToOne` owning là gọn nhất.

## 1. Map hai chiều thế nào?

```java
@Entity class Order {
    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<OrderItem> items = new ArrayList<>();
    public void addItem(OrderItem i) { items.add(i); i.setOrder(this); }   // đồng bộ hai phía
}
@Entity class OrderItem {
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "order_id")
    private Order order;   // owning side
}
```

## 2. Quên set phía owning thì sao?

```java
order.getItems().add(item);   // chỉ sửa inverse side
// thiếu item.setOrder(order) → order_id = null
```

Hibernate **bỏ qua inverse side** khi ghi. Vì vậy luôn viết helper method đồng bộ cả hai phía.

## 3. `@OneToMany` một chiều có gì dở?

| Cách map | SQL sinh ra |
|---|---|
| Không `@JoinColumn`, không `mappedBy` | Bảng join `order_items(order_id, items_id)`, đôi khi xoá hết rồi insert lại |
| Có `@JoinColumn(name = "order_id")` | INSERT rồi thêm UPDATE riêng để gán khoá ngoại |
| Hai chiều, `@ManyToOne` là owning | INSERT có sẵn `order_id`, gọn nhất |

Thường tốt nhất là hai chiều với `@ManyToOne` làm owning, hoặc chỉ một chiều `@ManyToOne`.

## 4. Ba loại quan hệ map thế nào?

| Annotation | Ví dụ | Khoá ngoại ở đâu |
|---|---|---|
| `@OneToOne` | User ↔ UserProfile | Bảng phụ thuộc (`user_profile.user_id UNIQUE`) |
| `@ManyToOne` / `@OneToMany` | Order → OrderItem | Bảng phía "n" (`order_item.order_id`) |
| `@ManyToMany` | Student ↔ Course | Bảng trung gian `student_course` |

Cả ba đều nên đặt `fetch = LAZY`; bảng trung gian có thêm cột (ngày đăng ký, điểm) thì tách thành entity riêng.

## Câu hỏi nối tiếp

- **`@OneToOne` thì khoá ngoại đặt đâu?** Ở bảng phụ thuộc; tốt nhất dùng `@MapsId` để chia sẻ khoá chính.
- **Quan hệ nào cũng cần hai chiều?** Không. Collection lớn (hàng nghìn phần tử) nên bỏ `@OneToMany`, truy vấn bằng repository.
- **`mappedBy` trỏ tới gì?** Tên field ở entity bên kia, không phải tên cột.
- **Bẫy:** "`mappedBy` nằm ở phía có khoá ngoại." Ngược lại: nó nằm ở phía không có khoá ngoại.
