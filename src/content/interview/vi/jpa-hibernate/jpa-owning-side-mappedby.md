---
title: "Owning side trong quan hệ JPA là gì? mappedBy dùng để làm gì?"
level: junior
access: free
order: 60
tags: [relationships, mappedby, foreign-key]
posts: [jpa-quan-he-va-persistence-context]
related: [jpa-cascade-remove-vs-orphan-removal, jpa-many-to-many-vs-join-entity, jpa-fetch-type-lazy-vs-eager]
---

## Trả lời ngắn

Trong quan hệ 1-n, khoá ngoại luôn nằm ở bảng phía "n" (bảng `order_item` có `order_id`), vì một dòng chỉ chứa được một giá trị. Phía giữ khoá ngoại là owning side, thường là `@ManyToOne`; chỉ thay đổi ở owning side mới được ghi xuống DB. `mappedBy` đánh dấu phía còn lại là inverse side: "quan hệ này đã được map bởi field kia", nên Hibernate không tạo cột hay bảng trung gian thừa.

## Giải thích sâu

```java
@Entity class Order {
    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<OrderItem> items = new ArrayList<>();
    public void addItem(OrderItem i) { items.add(i); i.setOrder(this); }
}
@Entity class OrderItem {
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "order_id")
    private Order order;   // owning side
}
```

Nếu chỉ `order.getItems().add(item)` mà quên `item.setOrder(order)`, cột `order_id` sẽ null: Hibernate bỏ qua inverse side khi ghi. Vì vậy viết helper method đồng bộ cả hai phía.

`@OneToMany` một chiều không có `@JoinColumn` và không có `mappedBy`: Hibernate coi là quan hệ qua bảng trung gian `order_items(order_id, items_id)`, mỗi lần thêm phần tử là INSERT vào bảng join, đôi khi còn xoá hết rồi insert lại. Thêm `@JoinColumn(name = "order_id")` thì dùng khoá ngoại ở bảng con nhưng vẫn sinh INSERT rồi UPDATE riêng để gán khoá ngoại. Cách tốt nhất thường là hai chiều với `@ManyToOne` làm owning side, hoặc chỉ một chiều `@ManyToOne`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: `@OneToOne` khoá ngoại đặt ở đâu? Ở bảng phụ thuộc; tốt nhất dùng `@MapsId` để chia sẻ khoá chính.
- Ý Senior: không phải quan hệ nào cũng cần hai chiều; collection lớn (hàng nghìn phần tử) nên bỏ `@OneToMany`, truy vấn bằng repository.
- **Hiểu lầm thường gặp:** `mappedBy` nằm ở phía có khoá ngoại. Ngược lại, nó nằm ở phía không có khoá ngoại.
