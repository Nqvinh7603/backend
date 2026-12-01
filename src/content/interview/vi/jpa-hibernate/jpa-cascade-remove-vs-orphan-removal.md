---
title: "CascadeType.REMOVE và orphanRemoval khác nhau ra sao?"
level: mid
access: free
order: 320
subtopic: relationships
tags: [cascade, relationships]
posts: [jpa-quan-he-va-persistence-context]
related: [jpa-owning-side-mappedby, jpa-many-to-many-vs-join-entity]
quiz:
  question: "`Order.items` có `CascadeType.ALL` nhưng không có `orphanRemoval`. Gọi `order.getItems().remove(item)` rồi commit. Dòng của `item` trong DB thế nào?"
  options:
    - "Bị xoá, vì `CascadeType.ALL` đã gồm REMOVE"
    - "Bị xoá cùng toàn bộ các item còn lại"
    - "Vẫn còn: tách khỏi cha chỉ bị xoá khi có `orphanRemoval`"
    - "Lỗi constraint vì Hibernate xoá luôn dòng `order`"
  answer: 2
  why: "REMOVE chỉ xoá con khi chính cha bị xoá. Xoá con khi nó bị tách khỏi collection là việc của `orphanRemoval = true`."
---

## Trả lời ngắn

**`CascadeType.REMOVE`** xoá con **khi cha bị xoá**. **`orphanRemoval = true`** xoá con **khi nó bị tách khỏi cha**, dù cha vẫn còn; nó bao gồm cả hành vi của REMOVE.

```mermaid
flowchart TD
  O["Order có items"] -->|"em.remove order"| A["cả hai: xoá items"]
  O -->|"items.remove i"| Q{"orphanRemoval = true?"}
  Q -->|"có"| D["DELETE item"]
  Q -->|"không"| U["chỉ ngắt liên kết"]
```

**3 ý phải nói:**

1. **REMOVE**: xoá con khi xoá cha; **orphanRemoval**: xoá con khi bị **tách khỏi cha**, chỉ hợp khi con thuộc **sở hữu duy nhất** của cha.
2. Có orphanRemoval thì **`clear()` + `addAll()`**, đừng gán collection mới (lỗi "collection was no longer referenced").
3. **Không cascade REMOVE** trên `@ManyToMany` hay từ con lên cha; cascade là hành vi của Hibernate, **không phải ràng buộc DB**.

## 1. Mỗi thao tác cho kết quả gì?

| Thao tác | REMOVE | orphanRemoval |
|---|---|---|
| `em.remove(order)` | Xoá items | Xoá items |
| `order.getItems().remove(i)` | Chỉ ngắt liên kết (hoặc lỗi FK nếu `order_id NOT NULL`) | DELETE item |
| `order.setItems(new ArrayList<>())` | Không xoá | Lỗi "collection was no longer referenced" |

## 2. Vì sao thay collection mới lại lỗi?

Với `orphanRemoval`, Hibernate theo dõi **chính collection cũ**. Gán collection khác là mất dấu. Sửa:

```java
order.getItems().clear();         // không gán list mới
order.getItems().addAll(newItems);
```

## 3. Cascade có bẫy gì?

- **Xoá từng dòng**: cha có 10.000 con là 10.000 câu DELETE, mỗi con còn phải load trước. Dữ liệu lớn thì bulk delete, hoặc `ON DELETE CASCADE` ở DB (kèm `@OnDelete`).
- **Sai hướng**: không bao giờ cascade REMOVE trên `@ManyToMany` hay từ con lên cha (`@ManyToOne`). Xoá một sinh viên có thể xoá luôn môn học dùng chung.
- **`CascadeType.ALL`** chỉ hợp cho **composition**: con sống chết cùng cha (order → order items, aggregate trong DDD).

## Câu hỏi nối tiếp

- **Cascade PERSIST dùng khi nào?** Khi lưu aggregate root kéo theo các con mới.
- **Soft delete thì sao?** `deleted_at` với `@SQLDelete` + `@SQLRestriction` biến DELETE thành UPDATE, đổi hẳn bài toán cascade.
- **Xoá cha có hàng nghìn con nhanh nhất?** Một câu bulk delete con theo `order_id`, rồi xoá cha; hoặc FK `ON DELETE CASCADE`.
- **Bẫy:** "Cascade là ràng buộc ở database." Nó chỉ là hành vi của Hibernate trong bộ nhớ; SQL thuần không kích hoạt nó.
